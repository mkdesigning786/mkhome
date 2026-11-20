<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';
require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';

$user = requireLogin();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse([
        'success' => false,
        'message' => 'POST method required'
    ], 405);
    exit;
}

$input = json_decode(
    file_get_contents('php://input'),
    true
);

if (!is_array($input)) {
    jsonResponse([
        'success' => false,
        'message' => 'Invalid request data'
    ], 400);
    exit;
}

$homePublicId = trim(
    (string)($input['home_public_id'] ?? '')
);

$devicePublicId = trim(
    (string)($input['public_id'] ?? '')
);

if (
    $homePublicId === '' ||
    $devicePublicId === ''
) {
    jsonResponse([
        'success' => false,
        'message' => 'Home ID and device ID are required'
    ], 422);
    exit;
}

$db = getDatabase();

try {

    $db->beginTransaction();

    /*
     * Verify Owner/Admin access.
     */
    $accessCheck = $db->prepare(
        "SELECT
            h.id AS home_id,
            hm.role AS logged_in_role
         FROM homes h
         INNER JOIN home_members hm
            ON hm.home_id = h.id
         WHERE h.public_id = :home_public_id
           AND hm.user_id = :user_id
         LIMIT 1"
    );

    $accessCheck->execute([
        ':home_public_id' => $homePublicId,
        ':user_id' => (int)$user['id']
    ]);

    $homeAccess = $accessCheck->fetch(PDO::FETCH_ASSOC);

    if (!$homeAccess) {
        throw new RuntimeException(
            'Home not found or access denied'
        );
    }

    if (
        !in_array(
            strtolower(
                (string)$homeAccess['logged_in_role']
            ),
            ['owner', 'admin'],
            true
        )
    ) {
        throw new RuntimeException(
            'You do not have permission to delete devices'
        );
    }

    /*
     * Delete only if the device belongs to this home.
     */
    $delete = $db->prepare(
        "DELETE d
         FROM devices d
         INNER JOIN rooms r
            ON r.id = d.room_id
         WHERE d.public_id = :device_public_id
           AND r.home_id = :home_id"
    );

    $delete->execute([
        ':device_public_id' => $devicePublicId,
        ':home_id' => (int)$homeAccess['home_id']
    ]);

    if ($delete->rowCount() === 0) {
        throw new RuntimeException(
            'Device not found in this home'
        );
    }

    $db->commit();

    jsonResponse([
        'success' => true,
        'message' => 'Device deleted successfully'
    ]);

} catch (Throwable $e) {

    if ($db->inTransaction()) {
        $db->rollBack();
    }

    error_log(
        'Delete home room device API error: ' .
        $e->getMessage()
    );

    jsonResponse([
        'success' => false,
        'message' =>
            $e instanceof RuntimeException
                ? $e->getMessage()
                : 'Unable to delete device'
    ],
        $e instanceof RuntimeException ? 403 : 500
    );
}