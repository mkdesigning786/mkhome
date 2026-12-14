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

$roomPublicId = trim(
    (string)($input['room_public_id'] ?? '')
);

$name = trim(
    (string)($input['name'] ?? '')
);

$deviceType = trim(
    (string)($input['device_type'] ?? '')
);

if (
    $homePublicId === '' ||
    $devicePublicId === '' ||
    $roomPublicId === '' ||
    $name === '' ||
    $deviceType === ''
) {
    jsonResponse([
        'success' => false,
        'message' => 'Home, device, room, name and type are required'
    ], 422);
    exit;
}

$db = getDatabase();

try {

    $db->beginTransaction();

    /*
     * Verify Owner/Admin permission.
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
            'You do not have permission to update devices'
        );
    }

    /*
     * Verify target room.
     */
    $roomCheck = $db->prepare(
        "SELECT id
         FROM rooms
         WHERE public_id = :room_public_id
           AND home_id = :home_id
         LIMIT 1"
    );

    $roomCheck->execute([
        ':room_public_id' => $roomPublicId,
        ':home_id' => (int)$homeAccess['home_id']
    ]);

    $room = $roomCheck->fetch(PDO::FETCH_ASSOC);

    if (!$room) {
        throw new RuntimeException(
            'Room not found in this home'
        );
    }

    /*
     * Update device.
     *
     * The JOIN ensures the device belongs to this home.
     */
    $update = $db->prepare(
        "UPDATE devices d
         INNER JOIN rooms r
            ON r.id = d.room_id
         SET
            d.room_id = :room_id,
            d.name = :name,
            d.device_type = :device_type
         WHERE d.public_id = :device_public_id
           AND r.home_id = :home_id"
    );

    $update->execute([
        ':room_id' => (int)$room['id'],
        ':name' => $name,
        ':device_type' => $deviceType,
        ':device_public_id' => $devicePublicId,
        ':home_id' => (int)$homeAccess['home_id']
    ]);

    if ($update->rowCount() === 0) {
        /*
         * It could mean no changes were made, so verify
         * that the device actually exists.
         */
        $deviceCheck = $db->prepare(
            "SELECT d.id
             FROM devices d
             INNER JOIN rooms r
                ON r.id = d.room_id
             WHERE d.public_id = :device_public_id
               AND r.home_id = :home_id
             LIMIT 1"
        );

        $deviceCheck->execute([
            ':device_public_id' => $devicePublicId,
            ':home_id' =>
                (int)$homeAccess['home_id']
        ]);

        if (!$deviceCheck->fetch()) {
            throw new RuntimeException(
                'Device not found in this home'
            );
        }
    }

    $db->commit();

    jsonResponse([
        'success' => true,
        'message' => 'Device updated successfully'
    ]);

} catch (Throwable $e) {

    if ($db->inTransaction()) {
        $db->rollBack();
    }

    error_log(
        'Update home room device API error: ' .
        $e->getMessage()
    );

    jsonResponse([
        'success' => false,
        'message' =>
            $e instanceof RuntimeException
                ? $e->getMessage()
                : 'Unable to update device'
    ],
        $e instanceof RuntimeException ? 403 : 500
    );
}