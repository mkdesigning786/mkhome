<?php
/**
 * PUT /api/v1/devices/channels/update.php
 * Update a channel
 * 
 * Request body:
 * {
 *   "channel_id": 123,
 *   "channel_name": "Front Light",
 *   "channel_type": "relay",
 *   "gpio_pin": "GPIO17"
 * }
 */

require '../../../app/Config/database.php';
require '../../../app/Helpers/response.php';
require '../../../app/Helpers/cors.php';

cors();

// Accept both PUT and POST for compatibility
if (!in_array($_SERVER['REQUEST_METHOD'], ['PUT', 'POST'])) {
    respondError('Method not allowed', 405);
}

session_start();
if (!isset($_SESSION['user_id'])) {
    respondError('Unauthorized', 401);
}

$data = json_decode(file_get_contents('php://input'), true);

// Validation
$channel_id = $data['channel_id'] ?? null;
$channel_name = $data['channel_name'] ?? null;
$channel_type = $data['channel_type'] ?? null;
$gpio_pin = $data['gpio_pin'] ?? null;

if (!$channel_id || !is_numeric($channel_id)) {
    respondError('Invalid or missing channel_id', 400);
}

try {
    // Fetch channel and verify access
    $stmt = $db->prepare('
        SELECT dc.*, d.id as device_id FROM device_channels dc
        JOIN devices d ON dc.device_id = d.id
        JOIN home_details hd ON d.home_detail_id = hd.id
        JOIN home_members hm ON hd.home_id = hm.home_id
        WHERE dc.id = ? AND hm.user_id = ? AND hm.role IN ("owner", "admin")
    ');
    $stmt->bind_param('ii', $channel_id, $_SESSION['user_id']);
    $stmt->execute();
    $result = $stmt->get_result();
    
    if ($result->num_rows === 0) {
        respondError('Channel not found or access denied', 404);
    }
    
    $channel = $result->fetch_assoc();
    $device_id = $channel['device_id'];
    
    // Build update query dynamically
    $updates = [];
    $params = [];
    $types = '';
    
    if ($channel_name !== null) {
        if (strlen($channel_name) > 100) {
            respondError('Channel name must be max 100 characters', 422, ['channel_name' => 'Max 100 characters']);
        }
        $updates[] = 'channel_name = ?';
        $params[] = $channel_name;
        $types .= 's';
    }
    
    if ($channel_type !== null) {
        if (!in_array($channel_type, ['relay', 'dimmer', 'sensor', 'other'])) {
            respondError('Invalid channel type', 422, ['channel_type' => 'Must be relay, dimmer, sensor, or other']);
        }
        $updates[] = 'channel_type = ?';
        $params[] = $channel_type;
        $types .= 's';
    }
    
    if ($gpio_pin !== null) {
        if (strlen($gpio_pin) > 20) {
            respondError('GPIO pin must be max 20 characters', 422, ['gpio_pin' => 'Max 20 characters']);
        }
        $updates[] = 'gpio_pin = ?';
        $params[] = $gpio_pin;
        $types .= 's';
    }
    
    // If no updates provided, return current channel
    if (empty($updates)) {
        respondSuccess([
            'channel' => [
                'id' => (int) $channel['id'],
                'device_id' => (int) $channel['device_id'],
                'channel_number' => (int) $channel['channel_number'],
                'channel_name' => $channel['channel_name'],
                'channel_type' => $channel['channel_type'],
                'gpio_pin' => $channel['gpio_pin'],
                'state' => $channel['state'],
                'created_at' => $channel['created_at'],
                'updated_at' => $channel['updated_at'],
            ]
        ]);
    }
    
    // Execute update
    $types .= 'i'; // Add channel_id parameter
    $params[] = $channel_id;
    
    $updateQuery = 'UPDATE device_channels SET ' . implode(', ', $updates) . ' WHERE id = ?';
    $stmt = $db->prepare($updateQuery);
    $stmt->bind_param($types, ...$params);
    
    if (!$stmt->execute()) {
        throw new Exception($stmt->error);
    }
    
    // Fetch and return updated channel
    $stmt = $db->prepare('SELECT * FROM device_channels WHERE id = ?');
    $stmt->bind_param('i', $channel_id);
    $stmt->execute();
    $updated = $stmt->get_result()->fetch_assoc();
    
    respondSuccess([
        'channel' => [
            'id' => (int) $updated['id'],
            'device_id' => (int) $updated['device_id'],
            'channel_number' => (int) $updated['channel_number'],
            'channel_name' => $updated['channel_name'],
            'channel_type' => $updated['channel_type'],
            'gpio_pin' => $updated['gpio_pin'],
            'state' => $updated['state'],
            'created_at' => $updated['created_at'],
            'updated_at' => $updated['updated_at'],
        ]
    ]);
    
} catch (Exception $e) {
    respondError('Database error: ' . $e->getMessage(), 500);
}
?>
