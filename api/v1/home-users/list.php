<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';
require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';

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
    /*
     * Verify that the logged-in user belongs to this home.
     */
    $homeCheck = $db->prepare(
        "SELECT h.id
         FROM homes h
         INNER JOIN home_members hm ON hm.home_id = h.id
         WHERE h.public_id = :public_id
           AND hm.user_id = :user_id
         LIMIT 1"
    );

    $homeCheck->execute([
        ':public_id' => $homePublicId,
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

    $stmt = $db->prepare(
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
         INNER JOIN users u ON u.id = hm.user_id
         WHERE hm.home_id = :home_id
         ORDER BY
            CASE hm.role
                WHEN 'owner' THEN 1
                WHEN 'admin' THEN 2
                WHEN 'member' THEN 3
                ELSE 4
            END,
            u.name ASC"
    );

    $stmt->execute([
        ':home_id' => (int)$home['id']
    ]);

    $members = $stmt->fetchAll(PDO::FETCH_ASSOC);

    jsonResponse([
        'success' => true,
        'members' => $members
    ]);

} catch (Throwable $e) {
    error_log('Home users list API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to load home users'
    ], 500);
}