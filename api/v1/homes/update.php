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

$publicId = trim((string)($input['public_id'] ?? ''));
$name = trim((string)($input['name'] ?? ''));
$address = trim((string)($input['address'] ?? ''));

if ($publicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Home ID is required'
    ], 422);
    exit;
}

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
    /*
     * Check that the logged-in user owns this home.
     */
    $check = $db->prepare(
        "SELECT h.id
         FROM homes h
         INNER JOIN home_members hm
            ON hm.home_id = h.id
         WHERE h.public_id = :public_id
           AND hm.user_id = :user_id
           AND hm.role = 'owner'
         LIMIT 1"
    );

    $check->execute([
        ':public_id' => $publicId,
        ':user_id' => (int)$user['id']
    ]);

    $home = $check->fetch(PDO::FETCH_ASSOC);

    if (!$home) {
        jsonResponse([
            'success' => false,
            'message' => 'Home not found or you do not have permission to edit it'
        ], 403);
        exit;
    }

    /*
     * Update the home.
     */
    $update = $db->prepare(
        "UPDATE homes
         SET name = :name,
             address = :address
         WHERE id = :id"
    );

    $update->execute([
        ':name' => $name,
        ':address' => $address !== '' ? $address : null,
        ':id' => (int)$home['id']
    ]);

    jsonResponse([
        'success' => true,
        'message' => 'Home updated successfully'
    ]);

} catch (Throwable $e) {

    error_log('Update home API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to update home'
    ], 500);
}