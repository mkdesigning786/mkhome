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
           AND hm.status = 'active'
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
     * Get the room to delete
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
     * Check if room has devices
     */
    $deviceCheck = $db->prepare(
        "SELECT COUNT(*) as count FROM devices WHERE room_id = :room_id"
    );

    $deviceCheck->execute([
        ':room_id' => $roomId
    ]);

    $result = $deviceCheck->fetch(PDO::FETCH_ASSOC);
    $deviceCount = (int)($result['count'] ?? 0);

    if ($deviceCount > 0) {
        jsonResponse([
            'success' => false,
            'message' => "Cannot delete room with $deviceCount device(s). Remove all devices first."
        ], 409);
        exit;
    }

    /*
     * Delete the room
     */
    $deleteStmt = $db->prepare(
        "UPDATE rooms set status = 'disabled' WHERE id = :id"
    );

    $deleteStmt->execute([
        ':id' => $roomId
    ]);

    jsonResponse([
        'success' => true,
        'message' => 'Room deleted successfully'
    ], 200);

} catch (Throwable $e) {
    error_log('Delete room API error: ' . $e->getMessage());
    jsonResponse([
        'success' => false,
        'message' => 'Unable to delete room'
    ], 500);
}
