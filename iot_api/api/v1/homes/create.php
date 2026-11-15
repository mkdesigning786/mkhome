<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';
require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';

$user = requireLogin();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse([
        'success' => false,
        'message' => 'POST method required'
    ], 405);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);

if (!is_array($input)) {
    jsonResponse([
        'success' => false,
        'message' => 'Invalid request data'
    ], 400);
    exit;
}

$name = trim((string)($input['name'] ?? ''));
$address = trim((string)($input['address'] ?? ''));

if ($name === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Home name is required'
    ], 422);
    exit;
}

if (strlen($name) > 100) {
    jsonResponse([
        'success' => false,
        'message' => 'Home name is too long'
    ], 422);
    exit;
}

$db = getDatabase();

try {
    $db->beginTransaction();

    /*
     * Generate a unique public ID.
     * Example: HOME-A1B2C3D4
     */
    $publicId = 'HOME-' . strtoupper(bin2hex(random_bytes(4)));

    $stmt = $db->prepare(
        "INSERT INTO homes (public_id, name, address, created_at)
         VALUES (:public_id, :name, :address, NOW())"
    );

    $stmt->execute([
        ':public_id' => $publicId,
        ':name' => $name,
        ':address' => $address !== '' ? $address : null
    ]);

    $homeId = (int)$db->lastInsertId();

    /*
     * Make the current user the owner of this home.
     */
    $memberStmt = $db->prepare(
        "INSERT INTO home_members
            (home_id, user_id, role, created_at)
         VALUES
            (:home_id, :user_id, 'owner', NOW())"
    );

    $memberStmt->execute([
        ':home_id' => $homeId,
        ':user_id' => $user['id']
    ]);

    $db->commit();

    jsonResponse([
        'success' => true,
        'message' => 'Home created successfully',
        'home' => [
            'id' => $homeId,
            'public_id' => $publicId,
            'name' => $name,
            'address' => $address
        ]
    ], 201);

} catch (Throwable $e) {

    if ($db->inTransaction()) {
        $db->rollBack();
    }

    error_log('Create home API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to create home'
    ], 500);
}