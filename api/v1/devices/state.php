<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';
require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';
require_once __DIR__ . '/../../../app/Helpers/devices.php';

/*
|--------------------------------------------------------------------------
| MKHomeServes - Device State API
|--------------------------------------------------------------------------
|
| GET /api/v1/devices/state.php?home_public_id=HOME-XXXX
|
| Returns:
|   - Home information
|   - User role and permissions
|   - Devices
|   - Dynamic device channels / relay states
|   - Online/offline status
|   - Pending command counts
|   - Recent command history
|
| Database:
|   devices
|   rooms
|   device_channels
|   device_commands
|   users
|
|--------------------------------------------------------------------------
*/

$user = requireLogin();

/*
|--------------------------------------------------------------------------
| Request Method
|--------------------------------------------------------------------------
*/

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse([
        'success' => false,
        'message' => 'GET method required'
    ], 405);
    exit;
}

/*
|--------------------------------------------------------------------------
| Validate Home ID
|--------------------------------------------------------------------------
*/

$homePublicId = trim(
    (string)($_GET['home_public_id'] ?? '')
);

if ($homePublicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Home ID is required'
    ], 422);
    exit;
}

/*
|--------------------------------------------------------------------------
| Database
|--------------------------------------------------------------------------
*/

$db = getDatabase();

try {

    /*
    |--------------------------------------------------------------------------
    | Verify Home Access
    |--------------------------------------------------------------------------
    */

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

    $homeId = (int)$access['home_id'];

    $role = strtolower(
        (string)$access['logged_in_role']
    );

    /*
    |--------------------------------------------------------------------------
    | Expire Old Commands
    |--------------------------------------------------------------------------
    */

    expireStaleCommands($db, $homeId);

    /*
    |--------------------------------------------------------------------------
    | Online Window
    |--------------------------------------------------------------------------
    */

    $onlineWindow = (int)DEVICE_ONLINE_WINDOW_SECONDS;

    /*
    |--------------------------------------------------------------------------
    | Get Devices
    |--------------------------------------------------------------------------
    |
    | power_state removed.
    | Device state is obtained from device_channels.
    |
    */

    $devicesStmt = $db->prepare(
        "SELECT
            d.id,
            d.public_id,
            d.name,
            d.device_type,
            d.device_code,
            d.hardware_model,
            d.hardware_profile,
            d.firmware_version,
            d.reported_channel_count,
            d.status,
            d.connection_state,
            d.config_version,
            d.last_seen_at,
            d.last_response_at,
            d.last_response_message,

            TIMESTAMPDIFF(
                SECOND,
                d.last_response_at,
                NOW()
            ) AS last_response_age_seconds,

            CASE
                WHEN d.last_seen_at IS NOT NULL
                 AND d.last_seen_at >=
                    (NOW() - INTERVAL {$onlineWindow} SECOND)
                THEN 1
                ELSE 0
            END AS is_online,

            (
                SELECT COUNT(*)
                FROM device_commands c
                WHERE c.device_id = d.id
                  AND c.status = 'pending'
            ) AS pending_commands,

            (
                SELECT COUNT(*)
                FROM device_channels ch
                WHERE ch.device_id = d.id
            ) AS configured_channel_count,

            r.public_id AS room_public_id,
            r.name AS room_name

        FROM devices d

        INNER JOIN rooms r
            ON r.id = d.room_id

        WHERE r.home_id = :home_id

        ORDER BY
            r.name ASC,
            d.name ASC"
    );

    $devicesStmt->execute([
        ':home_id' => $homeId
    ]);

    $devices = $devicesStmt->fetchAll(
        PDO::FETCH_ASSOC
    );

    /*
    |--------------------------------------------------------------------------
    | Normalize Device Data
    |--------------------------------------------------------------------------
    */

    foreach ($devices as &$device) {

        $device['id'] = (int)$device['id'];

        $device['reported_channel_count'] =
            (int)$device['reported_channel_count'];

        $device['configured_channel_count'] =
            (int)$device['configured_channel_count'];

        $device['config_version'] =
            (int)$device['config_version'];

        $device['is_online'] =
            (int)$device['is_online'] === 1;

        $device['pending_commands'] =
            (int)$device['pending_commands'];

        $device['last_response_age_seconds'] =
            $device['last_response_age_seconds'] === null
                ? null
                : (int)$device['last_response_age_seconds'];

        /*
         * Temporary channel array.
         * Filled below.
         */
        $device['channels'] = [];

    }

    unset($device);

    /*
    |--------------------------------------------------------------------------
    | Get All Device Channels
    |--------------------------------------------------------------------------
    |
    | Dynamic channel support.
    | Devices may have 1, 2, 4, 8, or more channels.
    |
    */

    $channelsStmt = $db->prepare(
        "SELECT
            ch.device_id,
            ch.channel_number,
            ch.channel_name,
            ch.channel_type,
            ch.gpio_pin,
            ch.state,
            ch.updated_at

        FROM device_channels ch

        INNER JOIN devices d
            ON d.id = ch.device_id

        INNER JOIN rooms r
            ON r.id = d.room_id

        WHERE r.home_id = :home_id

        ORDER BY
            ch.device_id ASC,
            ch.channel_number ASC"
    );

    $channelsStmt->execute([
        ':home_id' => $homeId
    ]);

    $channels = $channelsStmt->fetchAll(
        PDO::FETCH_ASSOC
    );

    /*
    |--------------------------------------------------------------------------
    | Map Channels To Devices
    |--------------------------------------------------------------------------
    */

    $deviceIndex = [];

    foreach ($devices as $index => $device) {

        $deviceIndex[$device['id']] = $index;

    }

    foreach ($channels as $channel) {

        $deviceId = (int)$channel['device_id'];

        if (!isset($deviceIndex[$deviceId])) {
            continue;
        }

        $index = $deviceIndex[$deviceId];

        $devices[$index]['channels'][] = [
            'channel_number' => (int)$channel['channel_number'],

            'channel_name' => $channel['channel_name'],

            'channel_type' => $channel['channel_type'],

            'gpio_pin' => $channel['gpio_pin'],

            'state' => $channel['state'],

            'updated_at' => $channel['updated_at']
        ];

    }

    /*
    |--------------------------------------------------------------------------
    | Calculate Device Summary State
    |--------------------------------------------------------------------------
    |
    | Single channel:
    |   ON  -> device_state = on
    |   OFF -> device_state = off
    |
    | Multiple channels:
    |   All ON  -> on
    |   All OFF -> off
    |   Mixed   -> mixed
    |   Unknown -> unknown
    |
    |--------------------------------------------------------------------------
    */

    foreach ($devices as &$device) {

        $channelStates = [];

        foreach ($device['channels'] as $channel) {

            $channelStates[] = $channel['state'];

        }

        if (count($channelStates) === 0) {

            $device['device_state'] = 'unknown';

        } elseif (in_array(
            'unknown',
            $channelStates,
            true
        )) {

            $device['device_state'] = 'unknown';

        } elseif (
            count(array_unique($channelStates)) === 1
        ) {

            $device['device_state'] =
                $channelStates[0];

        } else {

            $device['device_state'] = 'mixed';

        }

    }

    unset($device);

    /*
    |--------------------------------------------------------------------------
    | Recent Commands
    |--------------------------------------------------------------------------
    |
    | Actual schema:
    |   command_uuid
    |   channel_number
    |   action
    |   status
    |   response_message
    |
    |--------------------------------------------------------------------------
    */

    $recentStmt = $db->prepare(
        "SELECT

            c.command_uuid,

            c.channel_number,

            c.action,

            c.status,

            c.response_message,

            c.requested_by,

            c.created_at,

            c.delivered_at,

            c.executed_at,

            c.responded_at,

            c.expires_at,

            TIMESTAMPDIFF(
                SECOND,
                c.created_at,
                NOW()
            ) AS age_seconds,

            d.public_id AS device_public_id,

            d.name AS device_name,

            ch.channel_name,

            u.name AS requested_by_name

        FROM device_commands c

        INNER JOIN devices d
            ON d.id = c.device_id

        INNER JOIN rooms r
            ON r.id = d.room_id

        LEFT JOIN device_channels ch
            ON ch.device_id = c.device_id
           AND ch.channel_number = c.channel_number

        LEFT JOIN users u
            ON u.id = c.requested_by

        WHERE r.home_id = :home_id

        ORDER BY c.id DESC

        LIMIT 20"
    );

    $recentStmt->execute([
        ':home_id' => $homeId
    ]);

    $recentCommands = $recentStmt->fetchAll(
        PDO::FETCH_ASSOC
    );

    /*
    |--------------------------------------------------------------------------
    | Normalize Command Data
    |--------------------------------------------------------------------------
    */

    foreach ($recentCommands as &$command) {

        $command['channel_number'] =
            (int)$command['channel_number'];

        $command['age_seconds'] =
            (int)$command['age_seconds'];

    }

    unset($command);

    /*
    |--------------------------------------------------------------------------
    | Permissions
    |--------------------------------------------------------------------------
    */

    $canControl = in_array(
        $role,
        [
            'owner',
            'admin',
            'member'
        ],
        true
    );

    /*
    |--------------------------------------------------------------------------
    | Response
    |--------------------------------------------------------------------------
    */

    jsonResponse([

        'success' => true,

        'home' => [
            'public_id' => $access['public_id'],
            'name' => $access['name']
        ],

        'logged_in_role' => $role,

        'permissions' => [
            'can_control' => $canControl,
            'can_view' => true
        ],

        'summary' => [

    'total_devices' => count($devices),

    'online_devices' => count(array_filter(
        $devices,
        function ($device) {
            return $device['is_online'] === true;
        }
    )),

    'offline_devices' => count(array_filter(
        $devices,
        function ($device) {
            return $device['is_online'] === false;
        }
    )),

    'total_channels' => count($channels)

],
        'devices' => $devices,

        'recent_commands' => $recentCommands

    ]);

} catch (Throwable $e) {

    error_log(
        'MKHomeServes Device State API Error: '
        . $e->getMessage()
    );

    jsonResponse([
        'success' => false,
        'message' => 'Unable to load device status'
    ], 500);

}
