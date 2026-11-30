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
    $checkStmt = $db->prepare(
        "SELECT 1 FROM homes WHERE public_id = :public_id LIMIT 1"
    );

    $publicId = '';

    for ($attempt = 0; $attempt < 10; $attempt++) {
        $candidate = 'HOME-' . strtoupper(bin2hex(random_bytes(4)));

        $checkStmt->execute([':public_id' => $candidate]);

        // Not used by any other home - keep it.
        if (!$checkStmt->fetchColumn()) {
            $publicId = $candidate;
            break;
        }
    }

    if ($publicId === '') {
        throw new RuntimeException('Could not generate a unique home ID');
    }

    /*
     * Create the home.
     *
     * created_by is required because homes.created_by
     * has a foreign key to users.id.
     */
    $stmt = $db->prepare(
        "INSERT INTO homes (
            public_id,
            home_code,
            name,
            address,
            created_by,
            created_at
        )
        VALUES (
            :public_id,
            :home_code,
            :name,
            :address,
            :created_by,
            NOW()
        )"
    );

    $stmt->execute([
        ':public_id' => $publicId,
        ':home_code' => $publicId,
        ':name' => $name,
        ':address' => $address !== '' ? $address : null,
        ':created_by' => (int)$user['id']
    ]);

    $homeId = (int)$db->lastInsertId();

    /*
     * Make the logged-in user the owner of this home.
     */
    $memberStmt = $db->prepare(
        "INSERT INTO home_members (
            home_id,
            user_id,
            role,
            created_at
        )
        VALUES (
            :home_id,
            :user_id,
            'owner',
            NOW()
        )"
    );

    $memberStmt->execute([
        ':home_id' => $homeId,
        ':user_id' => (int)$user['id']
    ]);

    /*
     * Save both the home and owner membership.
     */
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

    /*
     * Save the real error in the server error log.
     * Do not expose database errors to users in production.
     */
    error_log('Create home API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to create home'
    ], 500);
}