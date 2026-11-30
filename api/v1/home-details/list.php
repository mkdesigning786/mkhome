<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';
require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';

$user = requireLogin();

/*
 * Only GET requests are allowed.
 */
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse([
        'success' => false,
        'message' => 'GET method required'
    ], 405);
    exit;
}

/*
 * Get Home Public ID.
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

$db = getDatabase();

try {

    /*
     * Verify that the logged-in user has access
     * to this home and get home details.
     */
    $homeCheck = $db->prepare(
        "SELECT
            h.id AS home_id,
            h.public_id,
            h.name,
            h.address,
            h.created_at,
            hm.role AS logged_in_role
         FROM homes h
         INNER JOIN home_members hm
            ON hm.home_id = h.id
         WHERE h.public_id = :home_public_id
           AND hm.user_id = :user_id
         LIMIT 1"
    );

    $homeCheck->execute([
        ':home_public_id' => $homePublicId,
        ':user_id' => (int)$user['id']
    ]);

    $home = $homeCheck->fetch(PDO::FETCH_ASSOC);

    if (!$home) {
        jsonResponse([
            'success' => false,
            'message' => 'Home not found or access denied'
        ], 403);
        exit;
    }

    $homeId = (int)$home['home_id'];

    /*
     * Get all members of this home.
     */
    $membersStmt = $db->prepare(
        "SELECT
            hm.id AS membership_id,
            hm.role,
            hm.created_at AS access_created_at,
            u.id AS user_id,
            u.public_id AS user_public_id,
            u.name,
            u.email,
            u.status
         FROM home_members hm
         INNER JOIN users u
            ON u.id = hm.user_id
         WHERE hm.home_id = :home_id
         ORDER BY
            CASE hm.role
                WHEN 'owner' THEN 1
                WHEN 'admin' THEN 2
                WHEN 'member' THEN 3
                WHEN 'viewer' THEN 4
                ELSE 5
            END,
            u.name ASC"
    );

    $membersStmt->execute([
        ':home_id' => $homeId
    ]);

    $members = $membersStmt->fetchAll(
        PDO::FETCH_ASSOC
    );


    /*
     * Get all rooms in this home.
     */
    $roomsStmt = $db->prepare(
        "SELECT
            r.id,
            r.public_id,
            r.name,
            r.created_at
         FROM rooms r
         WHERE r.home_id = :home_id and status = 'active'
         ORDER BY r.name ASC"
    );

    $roomsStmt->execute([
        ':home_id' => $homeId
    ]);

    $rooms = $roomsStmt->fetchAll(
        PDO::FETCH_ASSOC
    );


    /*
     * Get all devices in this home.
     */
    $devicesStmt = $db->prepare(
        "SELECT
            d.id,
            d.public_id,
            d.name,
            d.device_type,
            d.status,
            d.room_id,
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
     * Final response.
     *
     * All data required by the Home Details screen
     * is returned from this ONE API call.
     */
    jsonResponse([
        'success' => true,

        'home' => [
            'id' => $homeId,
            'public_id' => $home['public_id'],
            'name' => $home['name'],
            'address' => $home['address'],
            'created_at' => $home['created_at']
        ],

        'logged_in_role' => $home['logged_in_role'],

        'permissions' => [
            'can_manage' => in_array(
                strtolower((string)$home['logged_in_role']),
                ['owner', 'admin'],
                true
            ),

            'can_create' => in_array(
                strtolower((string)$home['logged_in_role']),
                ['owner', 'admin'],
                true
            ),

            'can_update' => in_array(
                strtolower((string)$home['logged_in_role']),
                ['owner', 'admin'],
                true
            ),

            'can_delete' => in_array(
                strtolower((string)$home['logged_in_role']),
                ['owner', 'admin'],
                true
            )
        ],

        'members' => $members,

        'rooms' => $rooms,

        'devices' => $devices,

        /*
         * Empty for now.
         * Add relay data here when your relay table/API
         * structure is finalized.
         */
        'relays' => []
    ]);

} catch (Throwable $e) {

    error_log(
        'Home details list API error: ' .
        $e->getMessage()
    );

    jsonResponse([
        'success' => false,
        'message' => 'Unable to load home details'
    ], 500);
}