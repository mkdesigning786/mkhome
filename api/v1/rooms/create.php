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

$homePublicId = trim((string)($input['home_public_id'] ?? ''));
$roomName = trim((string)($input['name'] ?? ''));

if ($homePublicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'home_public_id is required'
    ], 422);
    exit;
}

if ($roomName === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Room name is required'
    ], 422);
    exit;
}

if (strlen($roomName) > 100) {
    jsonResponse([
        'success' => false,
        'message' => 'Room name is too long (max 100 characters)'
    ], 422);
    exit;
}

$db = getDatabase();

try {

    /*
     * Verify that the logged-in user is owner/admin of this home
     */
    $homeCheck = $db->prepare(
        "SELECT h.id AS home_id
         FROM homes h
         INNER JOIN home_members hm
            ON hm.home_id = h.id
         WHERE h.public_id = :home_public_id
           AND hm.user_id = :user_id
           AND hm.role IN ('owner', 'home_admin')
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
            'message' => 'Home not found or insufficient permissions'
        ], 403);
        exit;
    }

    $homeId = (int)$home['home_id'];

    /*
     * Check if room name already exists in this home
     */
    $existingRoom = $db->prepare(
        "SELECT id FROM rooms WHERE home_id = :home_id AND LOWER(name) = LOWER(:name) LIMIT 1"
    );

    $existingRoom->execute([
        ':home_id' => $homeId,
        ':name' => $roomName
    ]);

    if ($existingRoom->fetch(PDO::FETCH_ASSOC)) {
        jsonResponse([
            'success' => false,
            'message' => 'Room with this name already exists in this home'
        ], 409);
        exit;
    }

    /*
     * Generate unique public ID for room
     */
    $publicId = 'ROOM-' . strtoupper(bin2hex(random_bytes(4)));

    /*
     * Create the room
     */
    $createStmt = $db->prepare(
        "INSERT INTO rooms (
            home_id,
            public_id,
            name,
            created_at,
            updated_at
        )
        VALUES (
            :home_id,
            :public_id,
            :name,
            NOW(),
            NOW()
        )"
    );

    $createStmt->execute([
        ':home_id' => $homeId,
        ':public_id' => $publicId,
        ':name' => $roomName
    ]);

    $roomId = (int)$db->lastInsertId();

    jsonResponse([
        'success' => true,
        'message' => 'Room created successfully',
        'room' => [
            'id' => $roomId,
            'public_id' => $publicId,
            'name' => $roomName,
            'device_count' => 0,
            'created_at' => date('Y-m-d H:i:s'),
            'updated_at' => date('Y-m-d H:i:s')
        ]
    ], 201);

} catch (Throwable $e) {
    error_log('Create room API error: ' . $e->getMessage());
    jsonResponse([
        'success' => false,
        'message' => 'Unable to create room'
    ], 500);
}
