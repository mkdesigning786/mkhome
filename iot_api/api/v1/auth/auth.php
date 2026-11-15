function startSecureSession(): void
{
    if (session_status() === PHP_SESSION_NONE) {

        session_name('MK_IOT_SESSION');

        session_set_cookie_params([
            'lifetime' => 0,
            'path' => '/',
            'secure' => true,
            'httponly' => true,
            'samesite' => 'None'
        ]);

        session_start();
    }
}