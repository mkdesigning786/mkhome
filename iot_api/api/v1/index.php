<?php
declare(strict_types=1);

require_once __DIR__ . '/../../app/Config/database.php';
require_once __DIR__ . '/../../app/Helpers/response.php';

try {
    $db = getDatabase();

    $result = $db->query("SELECT COUNT(*) AS total FROM users");
    $row = $result->fetch();

    jsonResponse([
        'success' => true,
        'message' => 'MK Designing IoT API is connected successfully',
        'database' => 'connected',
        'users_table_found' => true,
        'user_count' => (int) $row['total']
    ]);

} catch (Throwable $e) {
    // Do not expose database errors in a production API.
    jsonResponse([
        'success' => false,
        'message' => 'Database connection failed'
    ], 500);
}