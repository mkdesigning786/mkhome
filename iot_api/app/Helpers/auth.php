<?php
declare(strict_types=1);

function startSecureSession(): void
{
    if (session_status() === PHP_SESSION_NONE) {

        session_name('MK_IOT_SESSION');

        /*
         * PHP 7.2 compatible session cookie.
         *
         * SameSite=None is required for cross-origin
         * React -> API authentication.
         */
        session_set_cookie_params(
            0,
            '/; SameSite=None',
            '',
            true,
            true
        );

        session_start();
    }
}

function requireLogin(): array
{
    startSecureSession();

    if (empty($_SESSION['user'])) {
        jsonResponse([
            'success' => false,
            'message' => 'Authentication required'
        ], 401);
        exit;
    }

    return $_SESSION['user'];
}

function requireSuperAdmin(): array
{
    $user = requireLogin();

    if (($user['platform_role'] ?? '') !== 'super_admin') {
        jsonResponse([
            'success' => false,
            'message' => 'Super Admin access required'
        ], 403);
        exit;
    }

    return $user;
}