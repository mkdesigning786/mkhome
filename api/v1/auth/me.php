<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';

require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';

$user = requireLogin();

jsonResponse([
    'success' => true,
    'user' => $user
]);