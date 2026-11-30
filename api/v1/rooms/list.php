<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';
require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';

$user = requireLogin();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse([
        'success' => false,
        'message' => 'GET method required'
    ], 405);
    exit;
}

$homePublicId = trim((string)($_GET['home_public_id'] ?? ''));

if ($homePublicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'home_public_id parameter is required'
    ], 422);
    exit;
}

$db = getDatabase();

try {

    /*
     * Verify that the logged-in user has access to this home
     */
    $homeCheck = $db->prepare(
        "SELECT h.id AS home_id
         FROM homes h
         INNER JOIN home_members hm
            ON hm.home_id = h.id
         WHERE h.public_id = :home_public_id
           AND hm.user_id = :user_id
         LIMIT 1"
    );

    $homeCheck->execute([
        ':home_public_id' => $homePublicId,
        ':user_id' => (int)$user['id']
    ]);

    $home = $homeCheck->fetch(PDO::FETCH_ASSOC);

    if (!$home) {
        jsonResponse([
            'success' => false,
            'message' => 'Home not found or access denied'
        ], 403);
        exit;
    }

    $homeId = (int)$home['home_id'];

    /*
     * Get all rooms in this home
     */
    $roomsStmt = $db->prepare(
        "SELECT
            r.id,
            r.public_id,
            r.name,
            r.created_at,
            r.updated_at,
            (SELECT COUNT(*) FROM devices WHERE room_id = r.id) AS device_count
         FROM rooms r
         WHERE r.home_id = :home_id and r.status = 'active'
         ORDER BY r.name ASC"
    );

    $roomsStmt->execute([
        ':home_id' => $homeId
    ]);

    $rooms = $roomsStmt->fetchAll(PDO::FETCH_ASSOC);

    jsonResponse([
        'success' => true,
        'home_id' => $homePublicId,
        'rooms' => $rooms,
        'total' => count($rooms)
    ], 200);

} catch (Throwable $e) {
    error_log('List rooms API error: ' . $e->getMessage());
    jsonResponse([
        'success' => false,
        'message' => 'Unable to fetch rooms'
    ], 500);
}
