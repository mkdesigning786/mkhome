<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';

require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';

startSecureSession();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse([
        'success' => false,
        'message' => 'POST method required'
    ], 405);
}

$input = json_decode(file_get_contents('php://input'), true);

if (!is_array($input)) {
    jsonResponse([
        'success' => false,
        'message' => 'Invalid request data'
    ], 400);
}

$email = trim((string) ($input['email'] ?? ''));
$password = (string) ($input['password'] ?? '');

if ($email === '' || $password === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Email and password are required'
    ], 422);
}

$db = getDatabase();

$stmt = $db->prepare(
    "SELECT id, public_id, name, email, password_hash,
            platform_role, status
     FROM users
     WHERE email = :email
     LIMIT 1"
);

$stmt->execute([':email' => $email]);
$user = $stmt->fetch();

if (
    !$user ||
    $user['status'] !== 'active' ||
    !password_verify($password, $user['password_hash'])
) {
    jsonResponse([
        'success' => false,
        'message' => 'Invalid email or password'
    ], 401);
}

session_regenerate_id(true);

$_SESSION['user'] = [
    'id' => (int) $user['id'],
    'public_id' => $user['public_id'],
    'name' => $user['name'],
    'email' => $user['email'],
    'platform_role' => $user['platform_role']
];

$update = $db->prepare(
    "UPDATE users SET last_login_at = NOW() WHERE id = :id"
);

$update->execute([':id' => $user['id']]);

jsonResponse([
    'success' => true,
    'message' => 'Login successful',
    'user' => [
        'name' => $user['name'],
        'email' => $user['email'],
        'role' => $user['platform_role']
    ]
]);