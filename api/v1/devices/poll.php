<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/devices.php';

/*
 * DEVICE-FACING (no browser session): called by the physical device every 2-5 seconds.
 *
 * POST /devices/poll.php
 * { "device_public_id": "DEVICE-XXXX", "device_key": "..." }
 *
 * Response: { "success": true, "command": { "public_id": "CMD-XXXX", "command": "on" } }
 *           or "command": null when nothing is waiting.
 *
 * Polling also refreshes the device's "online" heartbeat.
 */
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse([
        'success' => false,
        'message' => 'POST method required'
    ], 405);
    exit;
}

$input = readJsonInput();

$db = getDatabase();

try {

    $device = authenticateDevice(
        $db,
        trim((string)($input['device_public_id'] ?? '')),
        trim((string)($input['device_key'] ?? ''))
    );

    if (!$device) {
        jsonResponse([
            'success' => false,
            'message' => 'Invalid device credentials'
        ], 403);
        exit;
    }

    $deviceId = (int)$device['id'];

    $powerState = strtolower(trim((string)($input['power_state'] ?? '')));

    if (in_array($powerState, ['on', 'off'], true)) {
        $db->prepare(
            "UPDATE devices
             SET last_seen_at = NOW(), power_state = :power_state
             WHERE id = :id"
        )->execute([
            ':power_state' => $powerState,
            ':id' => $deviceId
        ]);
    } else {
        $db->prepare("UPDATE devices SET last_seen_at = NOW() WHERE id = :id")
           ->execute([':id' => $deviceId]);
    }

    $pending = $db->prepare(
        "SELECT id, public_id, command
         FROM device_commands
         WHERE device_id = :device_id
           AND status = 'pending'
           AND created_at >= (NOW() - INTERVAL " . (int)DEVICE_COMMAND_TIMEOUT_SECONDS . " SECOND)
         ORDER BY id ASC
         LIMIT 1"
    );

    $pending->execute([':device_id' => $deviceId]);
    $command = $pending->fetch(PDO::FETCH_ASSOC);

    if (!$command) {
        jsonResponse([
            'success' => true,
            'command' => null
        ]);
        exit;
    }

    $db->prepare(
        "UPDATE device_commands
         SET delivered_at = IFNULL(delivered_at, NOW())
         WHERE id = :id"
    )->execute([':id' => (int)$command['id']]);

    jsonResponse([
        'success' => true,
        'command' => [
            'public_id' => $command['public_id'],
            'command' => $command['command']
        ]
    ]);

} catch (Throwable $e) {

    error_log('Device poll API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to process request'
    ], 500);
}
