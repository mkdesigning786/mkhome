<?php
declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| MKHomeServes - Dynamic Device Command Response
| File: api/v1/devices/respond.php
|--------------------------------------------------------------------------
| Firmware request:
| {
|   "device_public_id": "DEVICE-XXXX",
|   "device_key": "DEVICE_API_KEY",
|   "command_public_id": "COMMAND_UUID",
|   "status": "success",
|   "message": "Relay switched ON"
| }
|--------------------------------------------------------------------------
*/

require_once __DIR__ . '/../../../app/Config/database.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('Pragma: no-cache');

function respondJson(int $httpCode, array $data): void
{
    http_response_code($httpCode);
    echo json_encode(
        $data,
        JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE
    );
    exit;
}

function respondAuthenticate(
    PDO $db,
    string $publicId,
    string $deviceKey
): array {
    if ($publicId === '' || $deviceKey === '') {
        respondJson(422, [
            'success' => false,
            'message' => 'Device ID and API key are required.'
        ]);
    }

    $stmt = $db->prepare("
        SELECT id, public_id, status, device_key_hash
        FROM devices
        WHERE public_id = :public_id
        LIMIT 1
    ");

    $stmt->execute(['public_id' => $publicId]);
    $device = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$device || $device['status'] !== 'active') {
        respondJson(403, [
            'success' => false,
            'message' => 'Device is not authorized.'
        ]);
    }

    $storedHash = (string)($device['device_key_hash'] ?? '');
    $providedHash = hash('sha256', $deviceKey);

    if (
        $storedHash === '' ||
        !hash_equals($storedHash, $providedHash)
    ) {
        respondJson(403, [
            'success' => false,
            'message' => 'Invalid device API key.'
        ]);
    }

    return $device;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respondJson(405, [
        'success' => false,
        'message' => 'POST method required.'
    ]);
}

$input = json_decode(file_get_contents('php://input'), true);

if (!is_array($input)) {
    respondJson(400, [
        'success' => false,
        'message' => 'Invalid JSON request.'
    ]);
}

$publicId = trim((string)($input['device_public_id'] ?? ''));
$deviceKey = trim((string)($input['device_key'] ?? ''));
$commandUuid = trim((string)($input['command_public_id'] ?? ''));
$resultStatus = strtolower(trim((string)($input['status'] ?? '')));
$message = trim((string)($input['message'] ?? ''));

if ($commandUuid === '') {
    respondJson(422, [
        'success' => false,
        'message' => 'Command ID is required.'
    ]);
}

if (!in_array($resultStatus, ['success', 'failed'], true)) {
    respondJson(422, [
        'success' => false,
        'message' => 'Status must be success or failed.'
    ]);
}

if (strlen($message) > 255) {
    $message = substr($message, 0, 255);
}

try {
    $db = getDatabase();

    if (!$db instanceof PDO) {
        throw new RuntimeException('Database connection unavailable.');
    }

    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    $device = respondAuthenticate($db, $publicId, $deviceKey);
    $deviceId = (int)$device['id'];

    $db->beginTransaction();

    // Lock the command and ensure it belongs to this device.
    $commandQuery = $db->prepare("
        SELECT
            id,
            command_uuid,
            device_id,
            channel_number,
            action,
            status,
            expires_at
        FROM device_commands
        WHERE command_uuid = :command_uuid
          AND device_id = :device_id
        LIMIT 1
        FOR UPDATE
    ");

    $commandQuery->execute([
        'command_uuid' => $commandUuid,
        'device_id' => $deviceId
    ]);

    $command = $commandQuery->fetch(PDO::FETCH_ASSOC);

    if (!$command) {
        $db->rollBack();

        respondJson(404, [
            'success' => false,
            'message' => 'Command not found for this device.'
        ]);
    }

    $commandId = (int)$command['id'];
    $channelNumber = (int)$command['channel_number'];

    // Support safe duplicate acknowledgements.
    $finalStatus = $resultStatus === 'success' ? 'executed' : 'failed';

    if (in_array($command['status'], ['executed', 'failed'], true)) {
        if ($command['status'] === $finalStatus) {
            $db->commit();

            respondJson(200, [
                'success' => true,
                'message' => 'Command response already recorded.',
                'command_public_id' => $commandUuid,
                'status' => $command['status']
            ]);
        }

        $db->rollBack();

        respondJson(409, [
            'success' => false,
            'message' => 'Command already has a different final status.'
        ]);
    }

    if ($command['status'] !== 'delivered') {
        $db->rollBack();

        respondJson(409, [
            'success' => false,
            'message' => 'Command has not been delivered or is no longer active.',
            'command_status' => $command['status']
        ]);
    }

    // Do not accept an acknowledgement for an expired command.
    if (strtotime((string)$command['expires_at']) <= time()) {
        $db->prepare("
            UPDATE device_commands
            SET status = 'expired',
                response_message = 'Command expired before acknowledgement.',
                responded_at = NOW()
            WHERE id = :command_id
        ")->execute(['command_id' => $commandId]);

        $db->commit();

        respondJson(409, [
            'success' => false,
            'message' => 'Command has expired.'
        ]);
    }

    // Ensure the channel still exists for this device.
    $channelQuery = $db->prepare("
        SELECT id
        FROM device_channels
        WHERE device_id = :device_id
          AND channel_number = :channel_number
        LIMIT 1
        FOR UPDATE
    ");

    $channelQuery->execute([
        'device_id' => $deviceId,
        'channel_number' => $channelNumber
    ]);

    $channel = $channelQuery->fetch(PDO::FETCH_ASSOC);

    if (!$channel) {
        $db->rollBack();

        respondJson(409, [
            'success' => false,
            'message' => 'The command channel is not configured.'
        ]);
    }

    // Update command status using the actual database columns.
    $updateCommand = $db->prepare("
        UPDATE device_commands
        SET status = :status,
            response_message = :response_message,
            responded_at = NOW(),
            executed_at = CASE
                WHEN :is_success = 1 THEN NOW()
                ELSE executed_at
            END
        WHERE id = :command_id
    ");

    $updateCommand->execute([
        'status' => $finalStatus,
        'response_message' => $message,
        'is_success' => $resultStatus === 'success' ? 1 : 0,
        'command_id' => $commandId
    ]);

    // Only update channel state after successful execution.
    if ($resultStatus === 'success') {
        $updateChannel = $db->prepare("
            UPDATE device_channels
            SET state = :state
            WHERE device_id = :device_id
              AND channel_number = :channel_number
        ");

        $updateChannel->execute([
            'state' => $command['action'],
            'device_id' => $deviceId,
            'channel_number' => $channelNumber
        ]);
    }

    // Update device response metadata.
    $db->prepare("
        UPDATE devices
        SET last_seen_at = NOW(),
            last_response_at = NOW(),
            last_response_message = :response_message,
            connection_state = 'online'
        WHERE id = :device_id
    ")->execute([
        'response_message' => $message !== ''
            ? $message
            : ($resultStatus === 'success'
                ? 'Command executed successfully.'
                : 'Command execution failed.'),
        'device_id' => $deviceId
    ]);

    $db->commit();

    respondJson(200, [
        'success' => true,
        'message' => 'Command response recorded.',
        'command_public_id' => $commandUuid,
        'channel_number' => $channelNumber,
        'action' => $command['action'],
        'status' => $finalStatus
    ]);

} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }

    error_log('MKHomeServes respond.php: ' . $e->getMessage());

    respondJson(500, [
        'success' => false,
        'message' => 'Internal server error.'
    ]);
}
