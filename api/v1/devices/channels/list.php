<?php
/**
 * GET /api/v1/devices/channels/list.php
 * List all channels for a device
 */

require '../../../app/Config/database.php';
require '../../../app/Helpers/response.php';
require '../../../app/Helpers/cors.php';

cors();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    respondError('Method not allowed', 405);
}

session_start();
if (!isset($_SESSION['user_id'])) {
    respondError('Unauthorized', 401);
}

// Get device_id from query parameter
$device_id = $_GET['device_id'] ?? null;
if (!$device_id || !is_numeric($device_id)) {
    respondError('Invalid or missing device_id', 400);
}

try {
    // Verify user has access to this device via home membership
    $stmt = $db->prepare('
        SELECT dc.* FROM device_channels dc
        JOIN devices d ON dc.device_id = d.id
        JOIN home_details hd ON d.home_detail_id = hd.id
        JOIN home_members hm ON hd.home_id = hm.home_id
        WHERE dc.device_id = ? AND hm.user_id = ?
        ORDER BY dc.channel_number ASC
    ');
    $stmt->bind_param('ii', $device_id, $_SESSION['user_id']);
    $stmt->execute();
    $result = $stmt->get_result();
    
    $channels = [];
    while ($row = $result->fetch_assoc()) {
        $channels[] = [
            'id' => (int) $row['id'],
            'device_id' => (int) $row['device_id'],
            'channel_number' => (int) $row['channel_number'],
            'channel_name' => $row['channel_name'],
            'channel_type' => $row['channel_type'],
            'gpio_pin' => $row['gpio_pin'],
            'state' => $row['state'],
            'created_at' => $row['created_at'],
            'updated_at' => $row['updated_at'],
        ];
    }
    
    respondSuccess(['channels' => $channels]);
    
} catch (Exception $e) {
    respondError('Database error: ' . $e->getMessage(), 500);
}
?>
