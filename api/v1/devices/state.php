<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';
require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';
require_once __DIR__ . '/../../../app/Helpers/devices.php';

/*
 * GET /devices/state.php?home_public_id=HOME-XXXX
 *
 * One call returns everything the Device Control screen needs:
 * devices with live state, the last device response, and recent commands.
 * Any member of the home (including viewers) can read it.
 */
$user = requireLogin();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse([
        'success' => false,
        'message' => 'GET method required'
    ], 405);
    exit;
}

$homePublicId = trim((string)($_GET['home_public_id'] ?? ''));

if ($homePublicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Home ID is required'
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

    $homeId = (int)$access['home_id'];
    $role = strtolower((string)$access['logged_in_role']);

    expireStaleCommands($db, $homeId);

    $online = (int)DEVICE_ONLINE_WINDOW_SECONDS;

    $devicesStmt = $db->prepare(
        "SELECT
            d.public_id,
            d.name,
            d.device_type,
            d.status,
            d.power_state,
            d.last_response_message,
            TIMESTAMPDIFF(SECOND, d.last_response_at, NOW()) AS last_response_age_seconds,
            (d.last_seen_at IS NOT NULL
                AND d.last_seen_at >= (NOW() - INTERVAL {$online} SECOND)) AS is_online,
            (SELECT COUNT(*)
               FROM device_commands c
              WHERE c.device_id = d.id
                AND c.status = 'pending') AS pending_commands,
            r.public_id AS room_public_id,
            r.name AS room_name
         FROM devices d
         INNER JOIN rooms r ON r.id = d.room_id
         WHERE r.home_id = :home_id
         ORDER BY r.name ASC, d.name ASC"
    );

    $devicesStmt->execute([':home_id' => $homeId]);
    $devices = $devicesStmt->fetchAll(PDO::FETCH_ASSOC);

    // Normalise booleans/numbers for JSON.
    foreach ($devices as &$device) {
        $device['is_online'] = (int)$device['is_online'] === 1;
        $device['pending_commands'] = (int)$device['pending_commands'];
        $device['last_response_age_seconds'] =
            $device['last_response_age_seconds'] === null
                ? null
                : (int)$device['last_response_age_seconds'];
    }
    unset($device);

    $recentStmt = $db->prepare(
        "SELECT
            c.public_id,
            c.command,
            c.status,
            c.response_message,
            TIMESTAMPDIFF(SECOND, c.created_at, NOW()) AS age_seconds,
            d.public_id AS device_public_id,
            d.name AS device_name,
            u.name AS requested_by_name
         FROM device_commands c
         INNER JOIN devices d ON d.id = c.device_id
         INNER JOIN rooms r ON r.id = d.room_id
         LEFT JOIN users u ON u.id = c.requested_by
         WHERE r.home_id = :home_id
         ORDER BY c.id DESC
         LIMIT 20"
    );

    $recentStmt->execute([':home_id' => $homeId]);
    $recent = $recentStmt->fetchAll(PDO::FETCH_ASSOC);

    foreach ($recent as &$row) {
        $row['age_seconds'] = (int)$row['age_seconds'];
    }
    unset($row);

    jsonResponse([
        'success' => true,
        'home' => [
            'public_id' => $access['public_id'],
            'name' => $access['name']
        ],
        'logged_in_role' => $role,
        'permissions' => [
            // Viewers are read-only; the command endpoint enforces this again.
            'can_control' => in_array($role, ['owner', 'admin', 'member'], true)
        ],
        'devices' => $devices,
        'recent_commands' => $recent
    ]);

} catch (Throwable $e) {

    error_log('Device state API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to load device status'
    ], 500);
}
