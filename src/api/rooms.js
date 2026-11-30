import { apiGet, apiPost } from './api';

export const listRooms = (homePublicId, signal) =>
  apiGet(`/rooms/list.php?home_public_id=${encodeURIComponent(homePublicId)}`, signal);

export const createRoom = (homePublicId, { name }) =>
  apiPost('/rooms/create.php', { home_public_id: homePublicId, name });

export const updateRoom = (homePublicId, roomPublicId, { name }) =>
  apiPost('/rooms/update.php', { home_public_id: homePublicId, public_id: roomPublicId, name });

export const deleteRoom = (homePublicId, roomPublicId) =>
  apiPost('/rooms/delete.php', { home_public_id: homePublicId, public_id: roomPublicId });
