import { apiGet, apiPost } from './api';

// Matches /api/v1/homes/*.php. update and delete are owner-only and identify the home by `public_id`.

// GET /homes/list.php -> { homes: [{ id, public_id, name, address, created_at }] }
export async function listHomes() {
  const data = await apiGet('/homes/list.php');
  return data.homes || [];
}

export const createHome = (payload) => apiPost('/homes/create.php', payload);

export const updateHome = (homePublicId, payload) =>
  apiPost('/homes/update.php', { public_id: homePublicId, ...payload });

export const deleteHome = (homePublicId) =>
  apiPost('/homes/delete.php', { public_id: homePublicId });
