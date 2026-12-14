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
$roomPublicId = trim((string)($input['public_id'] ?? ''));
$roomName = trim((string)($input['name'] ?? ''));

if ($homePublicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'home_public_id is required'
    ], 422);
    exit;
}

if ($roomPublicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Room public_id is required'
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
     * Get the room to update
     */
    $roomCheck = $db->prepare(
        "SELECT id FROM rooms WHERE home_id = :home_id AND public_id = :public_id LIMIT 1"
    );

    $roomCheck->execute([
        ':home_id' => $homeId,
        ':public_id' => $roomPublicId
    ]);

    $room = $roomCheck->fetch(PDO::FETCH_ASSOC);

    if (!$room) {
        jsonResponse([
            'success' => false,
            'message' => 'Room not found'
        ], 404);
        exit;
    }

    $roomId = (int)$room['id'];

    /*
     * Check if the new name is already used by another room in this home
     */
    $existingRoom = $db->prepare(
        "SELECT id FROM rooms WHERE home_id = :home_id AND id != :room_id AND LOWER(name) = LOWER(:name) LIMIT 1"
    );

    $existingRoom->execute([
        ':home_id' => $homeId,
        ':room_id' => $roomId,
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
     * Update the room
     */
    $updateStmt = $db->prepare(
        "UPDATE rooms SET name = :name, updated_at = NOW() WHERE id = :id"
    );

    $updateStmt->execute([
        ':name' => $roomName,
        ':id' => $roomId
    ]);

    jsonResponse([
        'success' => true,
        'message' => 'Room updated successfully',
        'room' => [
            'id' => $roomId,
            'public_id' => $roomPublicId,
            'name' => $roomName,
            'updated_at' => date('Y-m-d H:i:s')
        ]
    ], 200);

} catch (Throwable $e) {
    error_log('Update room API error: ' . $e->getMessage());
    jsonResponse([
        'success' => false,
        'message' => 'Unable to update room'
    ], 500);
}
