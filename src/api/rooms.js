import { apiPost } from './api';

// NOTE: /api/v1/rooms/*.php does not exist in the current PHP API yet.
// These calls follow the same conventions as the other endpoints (public_id based),
// so the UI works as soon as those files are added.

export const createRoom = (homePublicId, { name }) =>
  apiPost('/rooms/create.php', { home_public_id: homePublicId, name });

export const updateRoom = (homePublicId, roomPublicId, { name }) =>
  apiPost('/rooms/update.php', { home_public_id: homePublicId, public_id: roomPublicId, name });

export const deleteRoom = (homePublicId, roomPublicId) =>
  apiPost('/rooms/delete.php', { home_public_id: homePublicId, public_id: roomPublicId });
