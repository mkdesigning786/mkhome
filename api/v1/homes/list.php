<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';
require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';

$user = requireLogin();

try {
    $db = getDatabase();

    $stmt = $db->prepare(
        "SELECT 
            h.id,
            h.public_id,
            h.name,
            h.address,
            h.created_at,
            hm.role
         FROM homes AS h
         INNER JOIN home_members AS hm
            ON hm.home_id = h.id
         WHERE hm.user_id = :user_id
         ORDER BY h.created_at DESC"
    );

    $stmt->execute([
        ':user_id' => $user['id']
    ]);

    $homes = $stmt->fetchAll(PDO::FETCH_ASSOC);

    jsonResponse([
        'success' => true,
        'homes' => $homes
    ]);

} catch (Throwable $e) {

    error_log('Homes list API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to load homes'
    ], 500);
}