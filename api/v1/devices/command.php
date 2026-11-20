<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';
require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';
require_once __DIR__ . '/../../../app/Helpers/devices.php';

/*
 * POST /devices/command.php
 * { "home_public_id": "HOME-XXXX", "device_public_id": "DEVICE-XXXX", "command": "on" | "off" }
 *
 * Queues a command. The physical device picks it up through poll.php and answers
 * through respond.php. Owner, admin and member can control; viewers cannot.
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

$homePublicId = trim((string)($input['home_public_id'] ?? ''));
$devicePublicId = trim((string)($input['device_public_id'] ?? ''));
$command = strtolower(trim((string)($input['command'] ?? '')));

if ($homePublicId === '' || $devicePublicId === '' || $command === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Home, device and command are required'
    ], 422);
    exit;
}

if (!in_array($command, ['on', 'off'], true)) {
    jsonResponse([
        'success' => false,
        'message' => 'Command must be "on" or "off"'
    ], 422);
    exit;
}

$db = getDatabase();

try {

    $access = getHomeAccess($db, $homePublicId, (int)$user['id']);

    if (!$access) {
        jsonResponse([
            'success' => false,
            'message' => 'Home not found or access denied'
        ], 403);
        exit;
    }

    $role = strtolower((string)$access['logged_in_role']);

    if (!in_array($role, ['owner', 'admin', 'member'], true)) {
        jsonResponse([
            'success' => false,
            'message' => 'You do not have permission to control devices'
        ], 403);
        exit;
    }

    $homeId = (int)$access['home_id'];

    // The device must belong to this home.
    $deviceStmt = $db->prepare(
        "SELECT d.id
         FROM devices d
         INNER JOIN rooms r ON r.id = d.room_id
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

    expireStaleCommands($db, $homeId);

    // One outstanding command per device keeps the state unambiguous.
    $pendingStmt = $db->prepare(
        "SELECT id
         FROM device_commands
         WHERE device_id = :device_id
           AND status = 'pending'
         LIMIT 1"
    );

    $pendingStmt->execute([':device_id' => (int)$device['id']]);

    if ($pendingStmt->fetch()) {
        jsonResponse([
            'success' => false,
            'message' => 'A command is already waiting for this device'
        ], 409);
        exit;
    }

    $publicId = 'CMD-' . strtoupper(bin2hex(random_bytes(4)));

    $insert = $db->prepare(
        "INSERT INTO device_commands
            (public_id, device_id, requested_by, command, status, created_at)
         VALUES
            (:public_id, :device_id, :requested_by, :command, 'pending', NOW())"
    );

    $insert->execute([
        ':public_id' => $publicId,
        ':device_id' => (int)$device['id'],
        ':requested_by' => (int)$user['id'],
        ':command' => $command
    ]);

    jsonResponse([
        'success' => true,
        'message' => 'Command sent to device',
        'command' => [
            'public_id' => $publicId,
            'command' => $command,
            'status' => 'pending'
        ]
    ], 201);

} catch (Throwable $e) {

    error_log('Device command API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to send command'
    ], 500);
}
