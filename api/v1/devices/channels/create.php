<?php
/**
 * POST /api/v1/devices/channels/create.php
 * Create a new channel for a device
 * 
 * Request body:
 * {
 *   "device_id": 123,
 *   "channel_number": 1,
 *   "channel_name": "Front Light",
 *   "channel_type": "relay",
 *   "gpio_pin": "GPIO17"
 * }
 */

require '../../../app/Config/database.php';
require '../../../app/Helpers/response.php';
require '../../../app/Helpers/cors.php';

cors();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respondError('Method not allowed', 405);
}

session_start();
if (!isset($_SESSION['user_id'])) {
    respondError('Unauthorized', 401);
}

$data = json_decode(file_get_contents('php://input'), true);

// Validation
$device_id = $data['device_id'] ?? null;
$channel_number = $data['channel_number'] ?? null;
$channel_name = $data['channel_name'] ?? null;
$channel_type = $data['channel_type'] ?? 'relay';
$gpio_pin = $data['gpio_pin'] ?? null;

$errors = [];

if (!$device_id || !is_numeric($device_id)) {
    $errors['device_id'] = 'Invalid or missing device_id';
}

if ($channel_number === null || !is_numeric($channel_number) || $channel_number < 1 || $channel_number > 999) {
    $errors['channel_number'] = 'Channel number must be between 1 and 999';
}

if (!$channel_name || strlen($channel_name) > 100) {
    $errors['channel_name'] = 'Channel name is required and must be max 100 characters';
}

if (!in_array($channel_type, ['relay', 'dimmer', 'sensor', 'other'])) {
    $errors['channel_type'] = 'Invalid channel type';
}

if ($gpio_pin && strlen($gpio_pin) > 20) {
    $errors['gpio_pin'] = 'GPIO pin must be max 20 characters';
}

if (!empty($errors)) {
    respondError('Validation failed', 422, $errors);
}

try {
    // Verify user is owner or admin of the home that owns this device
    $stmt = $db->prepare('
        SELECT hm.role FROM devices d
        JOIN home_details hd ON d.home_detail_id = hd.id
        JOIN home_members hm ON hd.home_id = hm.home_id
        WHERE d.id = ? AND hm.user_id = ? AND hm.role IN ("owner", "admin")
    ');
    $stmt->bind_param('ii', $device_id, $_SESSION['user_id']);
    $stmt->execute();
    
    if ($stmt->get_result()->num_rows === 0) {
        respondError('Access denied. Only device owner/admin can add channels', 403);
    }
    
    // Check if channel already exists for this device
    $stmt = $db->prepare('
        SELECT id FROM device_channels
        WHERE device_id = ? AND channel_number = ?
    ');
    $stmt->bind_param('ii', $device_id, $channel_number);
    $stmt->execute();
    
    if ($stmt->get_result()->num_rows > 0) {
        respondError('Channel ' . $channel_number . ' already exists for this device', 400);
    }
    
    // Create channel
    $stmt = $db->prepare('
        INSERT INTO device_channels (device_id, channel_number, channel_name, channel_type, gpio_pin)
        VALUES (?, ?, ?, ?, ?)
    ');
    $stmt->bind_param('iisss', $device_id, $channel_number, $channel_name, $channel_type, $gpio_pin);
    
    if (!$stmt->execute()) {
        throw new Exception($stmt->error);
    }
    
    $channel_id = $db->insert_id;
    
    // Fetch and return the created channel
    $stmt = $db->prepare('SELECT * FROM device_channels WHERE id = ?');
    $stmt->bind_param('i', $channel_id);
    $stmt->execute();
    $channel = $stmt->get_result()->fetch_assoc();
    
    respondSuccess(
        [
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
        ],
        201
    );
    
} catch (Exception $e) {
    respondError('Database error: ' . $e->getMessage(), 500);
}
?>
