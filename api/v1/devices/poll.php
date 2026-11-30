<?php
declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| MKHomeServes - Dynamic Device Command Polling
| File: api/v1/devices/poll.php
|--------------------------------------------------------------------------
| Supports:
| - Multiple authenticated devices
| - Dynamic device channel counts
| - Independent channel state reporting
| - Command delivery and retry
|--------------------------------------------------------------------------
*/

require_once __DIR__ . '/../../../app/Config/database.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('Pragma: no-cache');

const COMMAND_RETRY_SECONDS = 15;

function pollResponse(int $httpCode, array $data): void
{
    http_response_code($httpCode);
    echo json_encode(
        $data,
        JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE
    );
    exit;
}

function pollAuthenticate(PDO $db, string $publicId, string $deviceKey): array
{
    if ($publicId === '' || $deviceKey === '') {
        pollResponse(422, [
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
        pollResponse(403, [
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
        pollResponse(403, [
            'success' => false,
            'message' => 'Invalid device API key.'
        ]);
    }

    return $device;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    pollResponse(405, [
        'success' => false,
        'message' => 'POST method required.'
    ]);
}

$input = json_decode(file_get_contents('php://input'), true);

if (!is_array($input)) {
    pollResponse(400, [
        'success' => false,
        'message' => 'Invalid JSON request.'
    ]);
}

$publicId = trim((string)($input['device_public_id'] ?? ''));
$deviceKey = trim((string)($input['device_key'] ?? ''));

try {
    $db = getDatabase();

    if (!$db instanceof PDO) {
        throw new RuntimeException('Database connection unavailable.');
    }

    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    $device = pollAuthenticate($db, $publicId, $deviceKey);
    $deviceId = (int)$device['id'];

    $channelStates = $input['channel_states'] ?? [];

    if (!is_array($channelStates)) {
        pollResponse(422, [
            'success' => false,
            'message' => 'channel_states must be an array.'
        ]);
    }

    // Validate and normalize all reported channel states.
    $normalizedStates = [];
    $seenChannels = [];

    foreach ($channelStates as $channel) {
        if (!is_array($channel)) {
            pollResponse(422, [
                'success' => false,
                'message' => 'Invalid channel state item.'
            ]);
        }

        $channelNumber = filter_var(
            $channel['channel_number'] ?? null,
            FILTER_VALIDATE_INT
        );

        $state = strtolower(trim((string)($channel['state'] ?? '')));

        if (
            $channelNumber === false ||
            $channelNumber < 1 ||
            !in_array($state, ['on', 'off', 'unknown'], true)
        ) {
            pollResponse(422, [
                'success' => false,
                'message' => 'Invalid channel number or state.'
            ]);
        }

        if (isset($seenChannels[$channelNumber])) {
            pollResponse(422, [
                'success' => false,
                'message' => 'Duplicate channel number reported.'
            ]);
        }

        $seenChannels[$channelNumber] = true;

        $normalizedStates[] = [
            'channel_number' => $channelNumber,
            'state' => $state
        ];
    }

    $db->beginTransaction();

    // Lock device record and update heartbeat.
    $deviceLock = $db->prepare("
        SELECT id, status
        FROM devices
        WHERE id = :device_id
        FOR UPDATE
    ");

    $deviceLock->execute(['device_id' => $deviceId]);
    $lockedDevice = $deviceLock->fetch(PDO::FETCH_ASSOC);

    if (!$lockedDevice || $lockedDevice['status'] !== 'active') {
        $db->rollBack();

        pollResponse(403, [
            'success' => false,
            'message' => 'Device is not active.'
        ]);
    }

    $db->prepare("
        UPDATE devices
        SET connection_state = 'online',
            last_seen_at = NOW()
        WHERE id = :device_id
    ")->execute(['device_id' => $deviceId]);

    // The configured device_channels rows are authoritative.
    $channelQuery = $db->prepare("
        SELECT channel_number
        FROM device_channels
        WHERE device_id = :device_id
        ORDER BY channel_number
    ");

    $channelQuery->execute(['device_id' => $deviceId]);

    $configuredChannels = array_map(
        'intval',
        $channelQuery->fetchAll(PDO::FETCH_COLUMN)
    );

    $configuredCount = count($configuredChannels);

    // Reject reports for channels that are not configured.
    foreach ($normalizedStates as $reported) {
        if (!in_array(
            $reported['channel_number'],
            $configuredChannels,
            true
        )) {
            $db->rollBack();

            pollResponse(422, [
                'success' => false,
                'message' => 'Reported channel is not configured.',
                'channel_number' => $reported['channel_number']
            ]);
        }
    }

    // Update each reported channel independently.
    $updateChannel = $db->prepare("
        UPDATE device_channels
        SET state = :state
        WHERE device_id = :device_id
          AND channel_number = :channel_number
    ");

    foreach ($normalizedStates as $reported) {
        $updateChannel->execute([
            'state' => $reported['state'],
            'device_id' => $deviceId,
            'channel_number' => $reported['channel_number']
        ]);
    }

    // Record the firmware-reported channel count only when it
    // matches the number of configured channels.
    if (array_key_exists('reported_channel_count', $input)) {
        $reportedCount = filter_var(
            $input['reported_channel_count'],
            FILTER_VALIDATE_INT
        );

        if (
            $reportedCount === false ||
            $reportedCount < 0 ||
            $reportedCount !== $configuredCount
        ) {
            $db->rollBack();

            pollResponse(422, [
                'success' => false,
                'message' => 'Reported channel count does not match configuration.',
                'configured_channel_count' => $configuredCount
            ]);
        }

        $db->prepare("
            UPDATE devices
            SET reported_channel_count = :channel_count
            WHERE id = :device_id
        ")->execute([
            'channel_count' => $reportedCount,
            'device_id' => $deviceId
        ]);
    }

    // Expire commands whose expiry time has passed.
    $db->prepare("
        UPDATE device_commands
        SET status = 'expired'
        WHERE device_id = :device_id
          AND status IN ('pending', 'delivered')
          AND expires_at <= NOW()
    ")->execute(['device_id' => $deviceId]);

    /*
     * Deliver:
     * 1. New pending commands.
     * 2. Previously delivered commands not acknowledged
     *    within the retry interval.
     */
    $commandQuery = $db->prepare("
        SELECT
            id,
            command_uuid,
            channel_number,
            action,
            status
        FROM device_commands
        WHERE device_id = :device_id
          AND expires_at > NOW()
          AND (
                status = 'pending'
                OR (
                    status = 'delivered'
                    AND delivered_at <= DATE_SUB(
                        NOW(),
                        INTERVAL " . COMMAND_RETRY_SECONDS . " SECOND
                    )
                )
          )
        ORDER BY id ASC
        LIMIT 1
        FOR UPDATE
    ");

    $commandQuery->execute(['device_id' => $deviceId]);
    $command = $commandQuery->fetch(PDO::FETCH_ASSOC);

    $responseCommand = null;

    if ($command) {
        $commandChannel = (int)$command['channel_number'];

        // Never deliver a command for an unconfigured channel.
        if (!in_array($commandChannel, $configuredChannels, true)) {
            $db->prepare("
                UPDATE device_commands
                SET status = 'failed',
                    response_message = 'Channel is not configured.',
                    responded_at = NOW()
                WHERE id = :command_id
            ")->execute(['command_id' => $command['id']]);
        } else {
            $db->prepare("
                UPDATE device_commands
                SET status = 'delivered',
                    delivered_at = NOW()
                WHERE id = :command_id
            ")->execute(['command_id' => $command['id']]);

            // Preserve the existing firmware JSON contract.
            $responseCommand = [
                'public_id' => $command['command_uuid'],
                'channel_number' => $commandChannel,
                'command' => $command['action']
            ];
        }
    }

    $db->commit();

    pollResponse(200, [
        'success' => true,
        'message' => 'Device poll successful.',
        'device' => [
            'public_id' => $publicId,
            'channel_count' => $configuredCount
        ],
        'command' => $responseCommand
    ]);

} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }

    error_log('MKHomeServes poll.php: ' . $e->getMessage());

    pollResponse(500, [
        'success' => false,
        'message' => 'Internal server error.'
    ]);
}
