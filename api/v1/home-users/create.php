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

$homePublicId = trim((string)($input['home_public_id'] ?? ''));
$name = trim((string)($input['name'] ?? ''));
$email = strtolower(trim((string)($input['email'] ?? '')));
$password = (string)($input['password'] ?? '');
$role = trim((string)($input['role'] ?? 'member'));

$allowedRoles = ['admin', 'member', 'viewer'];

if ($homePublicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Home ID is required'
    ], 422);
    exit;
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonResponse([
        'success' => false,
        'message' => 'A valid email address is required'
    ], 422);
    exit;
}

if (!in_array($role, $allowedRoles, true)) {
    jsonResponse([
        'success' => false,
        'message' => 'Invalid access role'
    ], 422);
    exit;
}

$db = getDatabase();

try {
    $db->beginTransaction();

    /*
     * Only the home owner can add users.
     */
    $homeCheck = $db->prepare(
        "SELECT h.id
         FROM homes h
         INNER JOIN home_members hm ON hm.home_id = h.id
         WHERE h.public_id = :public_id
           AND hm.user_id = :user_id
           AND hm.role = 'owner'
         LIMIT 1"
    );

    $homeCheck->execute([
        ':public_id' => $homePublicId,
        ':user_id' => (int)$user['id']
    ]);

    $home = $homeCheck->fetch(PDO::FETCH_ASSOC);

    if (!$home) {
        throw new RuntimeException(
            'Home not found or you do not have permission to manage users'
        );
    }

    /*
     * Check whether the user already has a platform account.
     */
    $findUser = $db->prepare(
        "SELECT id, name, email
         FROM users
         WHERE email = :email
         LIMIT 1"
    );

    $findUser->execute([
        ':email' => $email
    ]);

    $existingUser = $findUser->fetch(PDO::FETCH_ASSOC);

    if ($existingUser) {
        $targetUserId = (int)$existingUser['id'];
    } else {

        if ($name === '') {
            throw new RuntimeException(
                'Name is required when creating a new user'
            );
        }

        if (strlen($password) < 8) {
            throw new RuntimeException(
                'Password must contain at least 8 characters for a new user'
            );
        }

        $userPublicId = 'USER-' . strtoupper(bin2hex(random_bytes(4)));

        $createUser = $db->prepare(
            "INSERT INTO users (
                public_id,
                name,
                email,
                password_hash,
                platform_role,
                status,
                created_at
            )
            VALUES (
                :public_id,
                :name,
                :email,
                :password_hash,
                'user',
                'active',
                NOW()
            )"
        );

        $createUser->execute([
            ':public_id' => $userPublicId,
            ':name' => $name,
            ':email' => $email,
            ':password_hash' => password_hash(
                $password,
                PASSWORD_DEFAULT
            )
        ]);

        $targetUserId = (int)$db->lastInsertId();
    }

    /*
     * Check whether this user already has access.
     */
    $existingMember = $db->prepare(
        "SELECT id
         FROM home_members
         WHERE home_id = :home_id
           AND user_id = :user_id
         LIMIT 1"
    );

    $existingMember->execute([
        ':home_id' => (int)$home['id'],
        ':user_id' => $targetUserId
    ]);

    if ($existingMember->fetch()) {
        throw new RuntimeException(
            'This user already has access to the home'
        );
    }

    $addMember = $db->prepare(
        "INSERT INTO home_members (
            home_id,
            user_id,
            role,
            created_at
        )
        VALUES (
            :home_id,
            :user_id,
            :role,
            NOW()
        )"
    );

    $addMember->execute([
        ':home_id' => (int)$home['id'],
        ':user_id' => $targetUserId,
        ':role' => $role
    ]);

    $db->commit();

    jsonResponse([
        'success' => true,
        'message' => 'User access added successfully'
    ], 201);

} catch (Throwable $e) {

    if ($db->inTransaction()) {
        $db->rollBack();
    }

    error_log('Add home user API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => $e instanceof RuntimeException
            ? $e->getMessage()
            : 'Unable to add user access'
    ], 500);
}