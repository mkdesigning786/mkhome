# Deployment build

This branch contains the compiled UI at the repository root, plus the PHP API and application helpers from `main`.

The source repository's `app/Config/database.php` is intentionally omitted because it contains server-specific database credentials. Keep the configured copy on the server when deploying. Runtime error logs and the archived `rooms.zip` are also omitted.

The UI build was generated from `main` at commit `57dd7445f9c5dde5f37efa0d07b35248d7de048c`. To refresh this branch after source changes, rebuild with `npm run build` and replace the root UI files with the contents of `ui-dist/`, then sync the API and app code from `main` while preserving the server database configuration.


Build verification: `npm run build` passed with Vite 5.4.21. The generated HTML, JavaScript, and CSS artifacts are committed at the branch root.
