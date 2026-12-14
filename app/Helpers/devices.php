<?php
declare(strict_types=1);

/*
 * Shared helpers for the device control endpoints (PHP 7.2 compatible).
 */

// A command with no device response after this many seconds is marked "timeout".
const DEVICE_COMMAND_TIMEOUT_SECONDS = 30;

// A device counts as online if it polled the API within this many seconds.
const DEVICE_ONLINE_WINDOW_SECONDS = 60;

/**
 * Reads the JSON request body or stops with a 400.
 */
function readJsonInput(): array
{
    $input = json_decode(file_get_contents('php://input'), true);

    if (!is_array($input)) {
        jsonResponse([
            'success' => false,
            'message' => 'Invalid request data'
        ], 400);
        exit;
    }

    return $input;
}

/**
 * Returns the logged-in user's membership of a home, or null.
 * Keys: home_id, public_id, name, logged_in_role
 */
function getHomeAccess(PDO $db, string $homePublicId, int $userId): ?array
{
    $stmt = $db->prepare(
        "SELECT
            h.id AS home_id,
            h.public_id,
            h.name,
            hm.role AS logged_in_role
         FROM homes h
         INNER JOIN home_members hm
            ON hm.home_id = h.id
         WHERE h.public_id = :home_public_id
           AND hm.user_id = :user_id
         LIMIT 1"
    );

    $stmt->execute([
        ':home_public_id' => $homePublicId,
        ':user_id' => $userId
    ]);

    $row = $stmt->fetch(PDO::FETCH_ASSOC);

    return $row ? $row : null;
}

/**
 * Marks commands that never got a device response as "timeout".
 */
function expireStaleCommands(PDO $db, int $homeId): void
{
    $seconds = (int)DEVICE_COMMAND_TIMEOUT_SECONDS;

    $stmt = $db->prepare(
        "UPDATE device_commands c
         INNER JOIN devices d ON d.id = c.device_id
         INNER JOIN rooms r ON r.id = d.room_id
         SET c.status = 'expired',
             c.response_message = 'Device did not respond'
         WHERE r.home_id = :home_id
           AND c.status = 'pending'
           AND c.created_at < (NOW() - INTERVAL {$seconds} SECOND)"
    );

    $stmt->execute([':home_id' => $homeId]);
}

/**
 * Authenticates a physical device by its public ID and secret key.
 * Returns the device row (id, public_id) or null.
 */
function authenticateDevice(PDO $db, string $devicePublicId, string $deviceKey): ?array
{
    if ($devicePublicId === '' || $deviceKey === '') {
        return null;
    }

    $stmt = $db->prepare(
        "SELECT id, public_id, device_key_hash
         FROM devices
         WHERE public_id = :public_id
         LIMIT 1"
    );

    $stmt->execute([':public_id' => $devicePublicId]);
    $device = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$device || empty($device['device_key_hash'])) {
        return null;
    }

    // Constant-time comparison of the stored SHA-256 hash.
    if (!hash_equals((string)$device['device_key_hash'], hash('sha256', $deviceKey))) {
        return null;
    }

    return $device;
}
