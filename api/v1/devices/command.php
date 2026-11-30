<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';
require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';
require_once __DIR__ . '/../../../app/Helpers/devices.php';

/*
 * MKHomeServes V3.1
 * POST /api/v1/devices/command.php
 *
 * Authenticated user command API.
 * Channel is automatically resolved from device_channels.
 */

$user = requireLogin();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse([
        'success' => false,
        'message' => 'POST method required'
    ], 405);
    exit;
}

$input = readJsonInput();

$homePublicId   = trim((string)($input['home_public_id'] ?? ''));
$devicePublicId = trim((string)($input['device_public_id'] ?? ''));
$command        = strtolower(trim((string)($input['command'] ?? '')));

if (
    $homePublicId === '' ||
    $devicePublicId === '' ||
    $command === ''
) {
    jsonResponse([
        'success' => false,
        'message' => 'Home, device and command are required'
    ], 422);
    exit;
}

if (!in_array($command, ['on', 'off'], true)) {
    jsonResponse([
        'success' => false,
        'message' => 'Command must be on or off'
    ], 422);
    exit;
}

$db = getDatabase();

try {

    // --------------------------------------------------
    // 1. VERIFY HOME ACCESS
    // --------------------------------------------------

    $access = getHomeAccess(
        $db,
        $homePublicId,
        (int)$user['id']
    );

    if (!$access) {
        jsonResponse([
            'success' => false,
            'message' => 'Home not found or access denied'
        ], 403);
        exit;
    }

    $role = strtolower(
        (string)$access['logged_in_role']
    );

    if (!in_array($role, ['owner', 'admin', 'member'], true)) {
        jsonResponse([
            'success' => false,
            'message' => 'You do not have permission to control devices'
        ], 403);
        exit;
    }

    $homeId = (int)$access['home_id'];

    // --------------------------------------------------
    // 2. FIND DEVICE AND ITS CONFIGURED CHANNEL
    // --------------------------------------------------

    $deviceStmt = $db->prepare(
        "SELECT
            d.id AS device_id,
            d.public_id AS device_public_id,
            d.name AS device_name,
            dc.channel_number,
            dc.channel_name,
            dc.channel_type,
            dc.gpio_pin
         FROM devices d
         INNER JOIN rooms r
            ON r.id = d.room_id
         LEFT JOIN device_channels dc
            ON dc.device_id = d.id
         WHERE d.public_id = :device_public_id
           AND r.home_id = :home_id
         LIMIT 1"
    );

    $deviceStmt->execute([
        ':device_public_id' => $devicePublicId,
        ':home_id' => $homeId
    ]);

    $device = $deviceStmt->fetch(PDO::FETCH_ASSOC);

    if (!$device) {
        jsonResponse([
            'success' => false,
            'message' => 'Device not found in this home'
        ], 404);
        exit;
    }

    // --------------------------------------------------
    // 3. VALIDATE CHANNEL CONFIGURATION
    // --------------------------------------------------

    if (
        $device['channel_number'] === null ||
        (int)$device['channel_number'] <= 0
    ) {
        jsonResponse([
            'success' => false,
            'message' => 'Channel is not configured',
            'device_public_id' => $devicePublicId
        ], 422);
        exit;
    }

    $deviceId = (int)$device['device_id'];

    // IMPORTANT: Read the channel from database.
    $channelNumber = (int)$device['channel_number'];

    // --------------------------------------------------
    // 4. EXPIRE OLD COMMANDS
    // --------------------------------------------------

    expireStaleCommands($db, $homeId);

    // --------------------------------------------------
    // 5. PREVENT DUPLICATE PENDING COMMANDS
    // --------------------------------------------------

    $pendingStmt = $db->prepare(
        "SELECT id
         FROM device_commands
         WHERE device_id = :device_id
           AND status = 'pending'
         LIMIT 1"
    );

    $pendingStmt->execute([
        ':device_id' => $deviceId
    ]);

    if ($pendingStmt->fetch(PDO::FETCH_ASSOC)) {
        jsonResponse([
            'success' => false,
            'message' => 'A command is already waiting for this device'
        ], 409);
        exit;
    }

    // --------------------------------------------------
    // 6. GENERATE COMMAND UUID
    // --------------------------------------------------

    $commandUuid = sprintf(
        '%04x%04x-%04x-%04x-%04x-%04x%04x%04x',
        random_int(0, 0xffff),
        random_int(0, 0xffff),
        random_int(0, 0xffff),
        random_int(0, 0x0fff) | 0x4000,
        random_int(0, 0x3fff) | 0x8000,
        random_int(0, 0xffff),
        random_int(0, 0xffff),
        random_int(0, 0xffff)
    );

    $publicId = 'CMD-' . strtoupper(
        bin2hex(random_bytes(4))
    );

    $newStatus = 'pending';

    // --------------------------------------------------
    // 7. INSERT COMMAND WITH CORRECT CHANNEL
    // --------------------------------------------------

    $insert = $db->prepare("
        INSERT INTO device_commands (
            public_id,
            device_id,
            channel_number,
            action,
            command,
            status,
            requested_by,
            command_uuid,
            created_at,
            expires_at
        ) VALUES (
            :public_id,
            :device_id,
            :channel_number,
            :action,
            :command,
            :status,
            :requested_by,
            :command_uuid,
            NOW(),
            DATE_ADD(NOW(), INTERVAL 5 MINUTE)
        )
    ");

    $insert->execute([
        ':public_id'      => $publicId,
        ':device_id'      => $deviceId,
        ':channel_number' => $channelNumber,
        ':action'         => $command,
        ':command'        => $command,
        ':status'         => $newStatus,
        ':requested_by'   => (int)$user['id'],
        ':command_uuid'   => $commandUuid
    ]);

    // --------------------------------------------------
    // 8. RESPONSE
    // --------------------------------------------------

    jsonResponse([
        'success' => true,
        'message' => 'Command queued successfully',
        'command' => [
            'public_id' => $publicId,
            'device_public_id' => $devicePublicId,
            'device_name' => $device['device_name'],
            'channel_number' => $channelNumber,
            'channel_name' => $device['channel_name'],
            'command' => $command,
            'status' => $newStatus
        ]
    ], 201);

} catch (Throwable $e) {

    error_log(
        'MKHomeServes command API error: ' .
        $e->getMessage()
    );

    jsonResponse([
        'success' => false,
        'message' => 'Unable to send command'
    ], 500);
}