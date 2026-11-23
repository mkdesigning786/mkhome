import { apiGet } from './api';

/**
 * The ONE list request for the Home Details screen.
 * Returns { home, logged_in_role, permissions, members, rooms, devices }.
 */
export async function getHomeDetails(homePublicId, options = {}) {
  const data = await apiGet(
    `/home-details/list.php?home_public_id=${encodeURIComponent(homePublicId)}`,
    options
  );
  return {
    home: data.home || null,
    logged_in_role: data.logged_in_role || null,
    permissions: data.permissions || {},
    members: data.members || [],
    rooms: data.rooms || [],
    devices: data.devices || [],
  };
}
