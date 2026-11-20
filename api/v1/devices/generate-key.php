<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';
require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';
require_once __DIR__ . '/../../../app/Helpers/devices.php';

/*
 * POST /devices/generate-key.php
 * { "home_public_id": "HOME-XXXX", "device_public_id": "DEVICE-XXXX" }
 *
 * Creates (or rotates) the secret key the physical device uses for poll.php and respond.php.
 * The plain key is returned ONCE; only its SHA-256 hash is stored. Owner/admin only.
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

if ($homePublicId === '' || $devicePublicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Home and device are required'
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

    if (!in_array(strtolower((string)$access['logged_in_role']), ['owner', 'admin'], true)) {
        jsonResponse([
            'success' => false,
            'message' => 'You do not have permission to manage device keys'
        ], 403);
        exit;
    }

    $key = bin2hex(random_bytes(24)); // 48 hex characters

    $update = $db->prepare(
        "UPDATE devices d
         INNER JOIN rooms r ON r.id = d.room_id
         SET d.device_key_hash = :hash
         WHERE d.public_id = :device_public_id
           AND r.home_id = :home_id"
    );

    $update->execute([
        ':hash' => hash('sha256', $key),
        ':device_public_id' => $devicePublicId,
        ':home_id' => (int)$access['home_id']
    ]);

    if ($update->rowCount() === 0) {
        jsonResponse([
            'success' => false,
            'message' => 'Device not found in this home'
        ], 404);
        exit;
    }

    jsonResponse([
        'success' => true,
        'message' => 'Device key created. Copy it now, it is shown only once.',
        'device_public_id' => $devicePublicId,
        'device_key' => $key
    ]);

} catch (Throwable $e) {

    error_log('Device key API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to create device key'
    ], 500);
}
