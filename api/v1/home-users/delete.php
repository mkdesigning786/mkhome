<?php
declare(strict_types=1);

require_once __DIR__ . '/../../../app/Helpers/cors.php';
require_once __DIR__ . '/../../../app/Config/database.php';
require_once __DIR__ . '/../../../app/Helpers/response.php';
require_once __DIR__ . '/../../../app/Helpers/auth.php';

$user = requireLogin();

/*
 * Only POST requests are allowed.
 */
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse([
        'success' => false,
        'message' => 'POST method required'
    ], 405);
    exit;
}

/*
 * Read JSON request data.
 */
$input = json_decode(
    file_get_contents('php://input'),
    true
);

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
 *     "home_public_id": "HOME-73651E21",
 *     "public_id": "USER-D45BE832"
 * }
 */
$homePublicId = trim(
    (string)($input['home_public_id'] ?? '')
);

$userPublicId = trim(
    (string)($input['public_id'] ?? '')
);


/*
 * Backward compatibility with your old API.
 */
if ($homePublicId === '') {
    $homePublicId = trim(
        (string)($input['home_id'] ?? '')
    );
}

$membershipId = (int)(
    $input['membership_id'] ?? 0
);


if ($homePublicId === '') {
    jsonResponse([
        'success' => false,
        'message' => 'Home ID is required'
    ], 422);
    exit;
}

if (
    $userPublicId === '' &&
    $membershipId <= 0
) {
    jsonResponse([
        'success' => false,
        'message' => 'User access details are required'
    ], 422);
    exit;
}


$db = getDatabase();

try {
    $db->beginTransaction();


    /*
     * Get the logged-in user's role for this home.
     */
$accessCheck = $db->prepare(
    "SELECT
        h.id AS home_id,
        hm.role AS logged_in_role
     FROM homes h
     INNER JOIN home_members hm
        ON hm.home_id = h.id
     WHERE h.public_id = :home_public_id
       AND hm.user_id = :user_id
     LIMIT 1"
);

    $accessCheck->execute([
        ':home_public_id' => $homePublicId,
        ':user_id' => (int)$user['id']
    ]);

    $homeAccess = $accessCheck->fetch(
        PDO::FETCH_ASSOC
    );


    /*
     * User must belong to this home.
     */
    if (!$homeAccess) {
        throw new RuntimeException(
            'Home not found or access denied'
        );
    }


    $currentRole = strtolower(
        (string)$homeAccess['logged_in_role']
    );

    /*
     * Only Owner and Admin can manage users.
     */
    if (
        $currentRole !== 'owner' &&
        $currentRole !== 'admin'
    ) {
        throw new RuntimeException(
            'You do not have permission to remove users'
        );
    }


    /*
     * Find the user membership that will be removed.
     *
     * Supports both:
     * - public_id
     * - membership_id
     */
    if ($userPublicId !== '') {

        $memberCheck = $db->prepare(
            "SELECT
                hm.id AS membership_id,
                hm.role AS target_role,
                hm.user_id,
                u.public_id AS user_public_id,
                u.name,
                u.email
             FROM home_members hm
             INNER JOIN users u
                ON u.id = hm.user_id
             WHERE hm.home_id = :home_id
               AND u.public_id = :user_public_id
             LIMIT 1"
        );

        $memberCheck->execute([
            ':home_id' =>
                (int)$homeAccess['home_id'],
            ':user_public_id' =>
                $userPublicId
        ]);

    } else {

        $memberCheck = $db->prepare(
            "SELECT
                hm.id AS membership_id,
                hm.role AS target_role,
                hm.user_id,
                u.public_id AS user_public_id,
                u.name,
                u.email
             FROM home_members hm
             INNER JOIN users u
                ON u.id = hm.user_id
             WHERE hm.home_id = :home_id
               AND hm.id = :membership_id
             LIMIT 1"
        );

        $memberCheck->execute([
            ':home_id' =>
                (int)$homeAccess['home_id'],
            ':membership_id' =>
                $membershipId
        ]);
    }


    $targetMember = $memberCheck->fetch(
        PDO::FETCH_ASSOC
    );


    if (!$targetMember) {
        throw new RuntimeException(
            'User access record not found'
        );
    }


    $targetRole = strtolower(
        (string)$targetMember['target_role']
    );


    /*
     * Never allow the home owner to be removed.
     */
    if ($targetRole === 'owner') {
        throw new RuntimeException(
            'The home owner cannot be removed'
        );
    }


    /*
     * Admin permissions:
     *
     * Admin can remove only Member and Viewer.
     * Admin cannot remove another Admin.
     */
    if (
        $currentRole === 'admin' &&
        !in_array(
            $targetRole,
            ['member', 'viewer'],
            true
        )
    ) {
        throw new RuntimeException(
            'Admin users can only remove Member or Viewer accounts'
        );
    }


    /*
     * Prevent users from accidentally removing themselves.
     */
    if (
        (int)$targetMember['user_id'] ===
        (int)$user['id']
    ) {
        throw new RuntimeException(
            'You cannot remove your own access'
        );
    }


    /*
     * Remove the user's membership from this home.
     *
     * The users table is NOT deleted.
     * Only access to this home is removed.
     */
    $delete = $db->prepare(
        "DELETE FROM home_members
         WHERE id = :membership_id
           AND home_id = :home_id"
    );

    $delete->execute([
        ':membership_id' =>
            (int)$targetMember['membership_id'],
        ':home_id' =>
            (int)$homeAccess['home_id']
    ]);


    /*
     * Confirm that a record was actually deleted.
     */
    if ($delete->rowCount() === 0) {
        throw new RuntimeException(
            'Unable to remove user access'
        );
    }


    $db->commit();


    jsonResponse([
        'success' => true,
        'message' =>
            'User access removed successfully',
        'removed_user' => [
            'public_id' =>
                $targetMember['user_public_id'],
            'name' =>
                $targetMember['name'],
            'role' =>
                $targetRole
        ]
    ]);


} catch (Throwable $e) {

    if ($db->inTransaction()) {
        $db->rollBack();
    }


    error_log(
        'Delete home user API error: ' .
        $e->getMessage()
    );


    /*
     * Permission and validation errors should not
     * be reported as server errors.
     */
    if ($e instanceof RuntimeException) {
        jsonResponse([
            'success' => false,
            'message' => $e->getMessage()
        ], 403);

        exit;
    }


    jsonResponse([
        'success' => false,
        'message' =>
            'Unable to remove user access'
    ], 500);
}