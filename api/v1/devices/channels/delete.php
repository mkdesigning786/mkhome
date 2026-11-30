<?php
/**
 * DELETE /api/v1/devices/channels/delete.php
 * Delete a channel
 * 
 * Request body:
 * {
 *   "channel_id": 123
 * }
 */

require '../../../app/Config/database.php';
require '../../../app/Helpers/response.php';
require '../../../app/Helpers/cors.php';

cors();

if ($_SERVER['REQUEST_METHOD'] !== 'DELETE' && $_SERVER['REQUEST_METHOD'] !== 'POST') {
    respondError('Method not allowed', 405);
}

session_start();
if (!isset($_SESSION['user_id'])) {
    respondError('Unauthorized', 401);
}

$data = json_decode(file_get_contents('php://input'), true);

$channel_id = $data['channel_id'] ?? null;

if (!$channel_id || !is_numeric($channel_id)) {
    respondError('Invalid or missing channel_id', 400);
}

try {
    // Verify user has permission to delete
    $stmt = $db->prepare('
        SELECT dc.id FROM device_channels dc
        JOIN devices d ON dc.device_id = d.id
        JOIN home_details hd ON d.home_detail_id = hd.id
        JOIN home_members hm ON hd.home_id = hm.home_id
        WHERE dc.id = ? AND hm.user_id = ? AND hm.role IN ("owner", "admin")
    ');
    $stmt->bind_param('ii', $channel_id, $_SESSION['user_id']);
    $stmt->execute();
    
    if ($stmt->get_result()->num_rows === 0) {
        respondError('Channel not found or access denied', 404);
    }
    
    // Delete the channel
    $stmt = $db->prepare('DELETE FROM device_channels WHERE id = ?');
    $stmt->bind_param('i', $channel_id);
    
    if (!$stmt->execute()) {
        throw new Exception($stmt->error);
    }
    
    respondSuccess(['message' => 'Channel deleted successfully']);
    
} catch (Exception $e) {
    respondError('Database error: ' . $e->getMessage(), 500);
}
?>
