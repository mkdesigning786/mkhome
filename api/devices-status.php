<?php
declare(strict_types=1);

require_once __DIR__ . '/../app/Helpers/cors.php';
require_once __DIR__ . '/../app/Config/database.php';
require_once __DIR__ . '/../app/Helpers/response.php';
require_once __DIR__ . '/../app/Helpers/auth.php';
require_once __DIR__ . '/../app/Helpers/devices.php';

$user = requireLogin();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse([
        'success' => false,
        'message' => 'GET method required'
    ], 405);
}

$homePublicId = trim((string)($_GET['home_public_id'] ?? ''));

if ($homePublicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Home ID is required'
    ], 422);
}

try {
    $db = getDatabase();
    $access = getHomeAccess($db, $homePublicId, (int)$user['id']);

    if (!$access) {
        jsonResponse([
            'success' => false,
            'message' => 'Home not found or access denied'
        ], 403);
    }

    expireStaleCommands($db, (int)$access['home_id']);
    $onlineWindow = (int)DEVICE_ONLINE_WINDOW_SECONDS;

$stmt = $db->prepare(
    "SELECT
        d.public_id,
        d.name,
        d.device_type,
        d.status,
        d.power_state,
        d.last_response_message,

        d.last_seen_at,

        TIMESTAMPDIFF(
            SECOND,
            d.last_seen_at,
            NOW()
        ) AS last_seen_age_seconds,

        TIMESTAMPDIFF(
            SECOND,
            d.last_response_at,
            NOW()
        ) AS last_response_age_seconds,

        (
            d.last_seen_at IS NOT NULL
            AND d.last_seen_at >=
                (NOW() - INTERVAL {$onlineWindow} SECOND)
        ) AS is_online,

        (
            SELECT COUNT(*)
            FROM device_commands c
            WHERE c.device_id = d.id
              AND c.status = 'pending'
        ) AS pending_commands,

        r.public_id AS room_public_id,
        r.name AS room_name

    FROM devices d

    INNER JOIN rooms r
        ON r.id = d.room_id

    WHERE r.home_id = :home_id

    ORDER BY r.name ASC, d.name ASC"
);

$stmt->execute([
    ':home_id' => (int)$access['home_id']
]);

$devices = $stmt->fetchAll(PDO::FETCH_ASSOC);

foreach ($devices as &$device) {

    $device['is_online'] =
        (int)$device['is_online'] === 1;

    $device['pending_commands'] =
        (int)$device['pending_commands'];

    $device['last_seen_age_seconds'] =
        $device['last_seen_age_seconds'] === null
            ? null
            : (int)$device['last_seen_age_seconds'];

    $device['last_response_age_seconds'] =
        $device['last_response_age_seconds'] === null
            ? null
            : (int)$device['last_response_age_seconds'];
}

unset($device);

    jsonResponse([
        'success' => true,
        'home' => [
            'public_id' => $access['public_id'],
            'name' => $access['name']
        ],
        'devices' => $devices
    ]);
} catch (Throwable $e) {
    error_log('Devices status API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to load device status'
    ], 500);
}