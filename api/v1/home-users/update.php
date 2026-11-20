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

/*
 * Expected payload:
 *
 * {
 *   "home_public_id": "HOME-73651E21",
 *   "public_id": "USER-D45BE832",
 *   "role": "member"
 * }
 */

$homePublicId = trim((string)($input['home_public_id'] ?? ''));
$userPublicId = trim((string)($input['public_id'] ?? ''));
$role = trim((string)($input['role'] ?? ''));

$allowedRoles = ['home_admin', 'member', 'viewer'];

if ($homePublicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Home public ID is required'
    ], 422);
    exit;
}

if ($userPublicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'User public ID is required'
    ], 422);
    exit;
}

if (!in_array($role, $allowedRoles, true)) {
    jsonResponse([
        'success' => false,
        'message' => 'Invalid role. Allowed roles: home_admin, member, viewer'
    ], 422);
    exit;
}

$db = getDatabase();

try {
    /*
     * Get the home and verify that the logged-in user
     * is the owner of this home.
     */
    $homeCheck = $db->prepare(
        "SELECT h.id
         FROM homes h
         INNER JOIN home_members hm
             ON hm.home_id = h.id
         WHERE h.public_id = :home_public_id
           AND hm.user_id = :logged_in_user_id
           AND hm.role = 'owner'
         LIMIT 1"
    );

    $homeCheck->execute([
        ':home_public_id' => $homePublicId,
        ':logged_in_user_id' => (int)$user['id']
    ]);

    $home = $homeCheck->fetch(PDO::FETCH_ASSOC);

    if (!$home) {
        jsonResponse([
            'success' => false,
            'message' => 'Home not found or you do not have permission to manage users'
        ], 403);
        exit;
    }

    /*
     * Find the target user and their membership.
     */
    $memberCheck = $db->prepare(
        "SELECT
            hm.home_id,
            hm.user_id,
            hm.role
         FROM home_members hm
         INNER JOIN users u
             ON u.id = hm.user_id
         WHERE hm.home_id = :home_id
           AND u.public_id = :user_public_id 
           AND hm.role != 'owner'
         LIMIT 1"
    );

    $memberCheck->execute([
        ':home_id' => (int)$home['id'],
        ':user_public_id' => $userPublicId
    ]);

    $member = $memberCheck->fetch(PDO::FETCH_ASSOC);

    if (!$member) {
        jsonResponse([
            'success' => false,
            'message' => 'User does not have access to this home'
        ], 404);
        exit;
    }

    /*
     * Protect the owner account.
     * The home owner role cannot be changed here.
     */
    if ($member['role'] === 'owner') {
        jsonResponse([
            'success' => false,
            'message' => 'Owner access cannot be changed'
        ], 403);
        exit;
    }

    /*
     * Update the user's role for this specific home.
     */
    $update = $db->prepare(
        "UPDATE home_members
         SET role = :role
         WHERE home_id = :home_id
           AND user_id = :user_id"
    );

    $update->execute([
        ':role' => $role,
        ':home_id' => (int)$home['id'],
        ':user_id' => (int)$member['user_id']
    ]);

    jsonResponse([
        'success' => true,
        'message' => 'User access updated successfully',
        'member' => [
            'public_id' => $userPublicId,
            'role' => $role
        ]
    ]);

} catch (Throwable $e) {

    error_log('Update home user API error: ' . $e->getMessage());

    jsonResponse([
        'success' => false,
        'message' => 'Unable to update user access'
    ], 500);
}
