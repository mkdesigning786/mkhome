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

$input = json_decode(file_get_contents('php://input'), true);

if (!is_array($input)) {
    jsonResponse([
        'success' => false,
        'message' => 'Invalid request data'
    ], 400);
    exit;
}

/*
 * Delete using the public home ID.
 */
$publicId = trim((string)($input['public_id'] ?? ''));

if ($publicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Home ID is required'
    ], 422);
    exit;
}

$db = getDatabase();

try {
    $db->beginTransaction();

    /*
     * Find the home and verify that the logged-in
     * user is the owner.
     */
    $check = $db->prepare(
        "SELECT h.id, h.name
         FROM homes h
         INNER JOIN home_members hm
             ON hm.home_id = h.id
         WHERE h.public_id = :public_id
           AND hm.user_id = :user_id
           AND hm.role = 'owner'
         LIMIT 1"
    );

    $check->execute([
        ':public_id' => $publicId,
        ':user_id' => (int)$user['id']
    ]);

    $home = $check->fetch(PDO::FETCH_ASSOC);

    if (!$home) {
        $db->rollBack();

        jsonResponse([
            'success' => false,
            'message' => 'Home not found or you do not have permission to delete it'
        ], 403);
        exit;
    }

    $homeId = (int)$home['id'];

    /*
     * Remove home membership records first.
     */
    $deleteMembers = $db->prepare(
        "DELETE FROM home_members
         WHERE home_id = :home_id"
    );

    $deleteMembers->execute([
        ':home_id' => $homeId
    ]);

    /*
     * Delete the home.
     *
     * If your database has rooms, devices, or other
     * tables linked to homes, those records must either
     * use ON DELETE CASCADE or be deleted here first.
     */
    $deleteHome = $db->prepare(
        "DELETE FROM homes
         WHERE id = :home_id"
    );

    $deleteHome->execute([
        ':home_id' => $homeId
    ]);

    $db->commit();

    jsonResponse([
        'success' => true,
        'message' => 'Home deleted successfully'
    ]);

} catch (Throwable $e) {

    if ($db->inTransaction()) {
        $db->rollBack();
    }

    error_log('Delete home API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to delete home'
    ], 500);
}