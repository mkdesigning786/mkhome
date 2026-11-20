import { apiPost } from './api';

// Matches /api/v1/home-users/*.php. Users are identified by their USER-xxxx `public_id`.

// Owner only. `name` and `password` (min 8 chars) are required only when the email has no account yet.
export const createHomeUser = (homePublicId, { email, name, password, role }) =>
  apiPost('/home-users/create.php', { home_public_id: homePublicId, email, name, password, role });

// Owner only.
export const updateHomeUser = (homePublicId, userPublicId, { role }) =>
  apiPost('/home-users/update.php', { home_public_id: homePublicId, public_id: userPublicId, role });

// Owner can remove anyone except themselves; admin can remove member/viewer.
export const deleteHomeUser = (homePublicId, userPublicId) =>
  apiPost('/home-users/delete.php', { home_public_id: homePublicId, public_id: userPublicId });
