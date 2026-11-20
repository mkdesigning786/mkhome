<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/devices.php';

/*
 * DEVICE-FACING (no browser session): the device reports the result of a command.
 *
 * POST /devices/respond.php
 * {
 *   "device_public_id": "DEVICE-XXXX",
 *   "device_key": "...",
 *   "command_public_id": "CMD-XXXX",
 *   "status": "success" | "failed",
 *   "message": "Relay switched"      (optional, max 255 chars)
 * }
 *
 * On success the stored power_state becomes the command that was executed.
 */
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse([
        'success' => false,
        'message' => 'POST method required'
    ], 405);
    exit;
}

$input = readJsonInput();

$commandPublicId = trim((string)($input['command_public_id'] ?? ''));
$status = strtolower(trim((string)($input['status'] ?? '')));
$message = trim((string)($input['message'] ?? ''));

if ($commandPublicId === '' || !in_array($status, ['success', 'failed'], true)) {
    jsonResponse([
        'success' => false,
        'message' => 'command_public_id and status (success or failed) are required'
    ], 422);
    exit;
}

if (strlen($message) > 255) {
    $message = substr($message, 0, 255);
}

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

    $db->beginTransaction();

    // A late answer is still accepted if the command had already timed out.
    $find = $db->prepare(
        "SELECT id, command
         FROM device_commands
         WHERE public_id = :public_id
           AND device_id = :device_id
           AND status IN ('pending', 'timeout')
         LIMIT 1"
    );

    $find->execute([
        ':public_id' => $commandPublicId,
        ':device_id' => $deviceId
    ]);

    $command = $find->fetch(PDO::FETCH_ASSOC);

    if (!$command) {
        $db->rollBack();
        jsonResponse([
            'success' => false,
            'message' => 'Command not found or already answered'
        ], 404);
        exit;
    }

    $finalMessage = $message !== ''
        ? $message
        : ($status === 'success' ? 'OK' : 'Command failed');

    $db->prepare(
        "UPDATE device_commands
         SET status = :status,
             response_message = :message,
             responded_at = NOW()
         WHERE id = :id"
    )->execute([
        ':status' => $status,
        ':message' => $finalMessage,
        ':id' => (int)$command['id']
    ]);

    if ($status === 'success') {
        $db->prepare(
            "UPDATE devices
             SET power_state = :state,
                 last_response_at = NOW(),
                 last_response_message = :message,
                 last_seen_at = NOW()
             WHERE id = :id"
        )->execute([
            ':state' => $command['command'],
            ':message' => $finalMessage,
            ':id' => $deviceId
        ]);
    } else {
        $db->prepare(
            "UPDATE devices
             SET last_response_at = NOW(),
                 last_response_message = :message,
                 last_seen_at = NOW()
             WHERE id = :id"
        )->execute([
            ':message' => $finalMessage,
            ':id' => $deviceId
        ]);
    }

    $db->commit();

    jsonResponse([
        'success' => true,
        'message' => 'Response recorded'
    ]);

} catch (Throwable $e) {

    if ($db->inTransaction()) {
        $db->rollBack();
    }

    error_log('Device respond API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to record response'
    ], 500);
}
