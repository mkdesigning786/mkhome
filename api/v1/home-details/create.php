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

$homePublicId = trim((string)($input['home_public_id'] ?? ''));
$roomPublicId = trim((string)($input['room_public_id'] ?? ''));
$name         = trim((string)($input['name'] ?? ''));
$deviceType   = trim((string)($input['device_type'] ?? ''));

if (
    $homePublicId === '' ||
    $roomPublicId === '' ||
    $name === '' ||
    $deviceType === ''
) {
    jsonResponse([
        'success' => false,
        'message' => 'Home, room, device name and device type are required'
    ], 422);
    exit;
}

$db = getDatabase();

try {

    $db->beginTransaction();

    /*
     * Verify access and role.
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
        ':user_id'        => (int)$user['id']
    ]);

    $homeAccess = $accessCheck->fetch(PDO::FETCH_ASSOC);

    if (!$homeAccess) {
        throw new RuntimeException('Home not found or access denied');
    }

    $role = strtolower((string)$homeAccess['logged_in_role']);

    if (!in_array($role, ['owner', 'admin'], true)) {
        throw new RuntimeException('You do not have permission to create devices');
    }

    /*
     * Verify the room belongs to this home.
     * FOR UPDATE locks the room row until commit, so two simultaneous
     * requests for the same room are processed one after another and
     * can never receive the same channel number.
     */
    $roomCheck = $db->prepare(
        "SELECT id
         FROM rooms
         WHERE public_id = :room_public_id
           AND home_id = :home_id
         LIMIT 1
         FOR UPDATE"
    );

    $roomCheck->execute([
        ':room_public_id' => $roomPublicId,
        ':home_id'        => (int)$homeAccess['home_id']
    ]);

    $room = $roomCheck->fetch(PDO::FETCH_ASSOC);

    if (!$room) {
        throw new RuntimeException('Room not found in this home');
    }

    $roomId = (int)$room['id'];

    /*
     * Next channel number for this room.
     * Existing room with channels 1..N => N + 1.
     * Room with no channels yet        => 1.
     */
    $channelQuery = $db->prepare(
        "SELECT COALESCE(MAX(dc.channel_number), 0) + 1
         FROM device_channels dc
         INNER JOIN devices d
            ON d.id = dc.device_id
         WHERE d.room_id = :room_id"
    );

    $channelQuery->execute([
        ':room_id' => $roomId
    ]);

    $channelNumber = (int)$channelQuery->fetchColumn();

    /*
     * Generate public device ID.
     */
    $publicId = 'DEVICE-' . strtoupper(bin2hex(random_bytes(4)));

    /*
     * Create device.
     */
    $createDevice = $db->prepare(
        "INSERT INTO devices
            (
                public_id,
                room_id,
                name,
                device_type,
                status,
                created_at
            )
         VALUES
            (
                :public_id,
                :room_id,
                :name,
                :device_type,
                'active',
                NOW()
            )"
    );

    $createDevice->execute([
        ':public_id'   => $publicId,
        ':room_id'     => $roomId,
        ':name'        => $name,
        ':device_type' => $deviceType
    ]);

    $deviceId = (int)$db->lastInsertId();

    /*
     * Create device channel.
     */
    $createChannel = $db->prepare(
        "INSERT INTO device_channels
            (
                device_id,
                channel_number,
                channel_name,
                channel_type,
                gpio_pin,
                state,
                created_at
            )
         VALUES
            (
                :device_id,
                :channel_number,
                :channel_name,
                :channel_type,
                :gpio_pin,
                :state,
                NOW()
            )"
    );

    $createChannel->execute([
        ':device_id'      => $deviceId,
        ':channel_number' => $channelNumber,
        ':channel_name'   => $name,
        ':channel_type'   => 'relay',
        ':gpio_pin'       => 'D' . $channelNumber,
        ':state'          => 'off'
    ]);

    $db->commit();

    jsonResponse([
        'success' => true,
        'message' => 'Device created successfully',
        'device'  => [
            'id'             => $deviceId,
            'public_id'      => $publicId,
            'room_public_id' => $roomPublicId,
            'name'           => $name,
            'device_type'    => $deviceType,
            'status'         => 'active',
            'channel_number' => $channelNumber,
            'gpio_pin'       => 'D' . $channelNumber
        ]
    ], 201);

} catch (Throwable $e) {

    if ($db->inTransaction()) {
        $db->rollBack();
    }

    error_log(
        'Create home room device API error: ' .
        $e->getMessage()
    );

    $statusCode = $e instanceof RuntimeException ? 403 : 500;

    jsonResponse([
        'success' => false,
        'message' => $e instanceof RuntimeException
            ? $e->getMessage()
            : 'Unable to create device'
    ], $statusCode);
}
