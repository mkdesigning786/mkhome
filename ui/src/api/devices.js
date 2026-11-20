import { apiPost } from './api';

// Matches /api/v1/home-details/{create,update,delete}.php, which manage DEVICES.
// A device always belongs to a room, so `room_public_id` is required.

export const createDevice = (homePublicId, { name, device_type, room_public_id }) =>
  apiPost('/home-details/create.php', {
    home_public_id: homePublicId,
    room_public_id,
    name,
    device_type,
  });

export const updateDevice = (homePublicId, devicePublicId, { name, device_type, room_public_id }) =>
  apiPost('/home-details/update.php', {
    home_public_id: homePublicId,
    public_id: devicePublicId,
    room_public_id,
    name,
    device_type,
  });

// Assigning a room is an update; the API requires name and type too, so we resend the current ones.
export const assignDeviceRoom = (homePublicId, device, roomPublicId) =>
  updateDevice(homePublicId, device.public_id, {
    name: device.name,
    device_type: device.device_type,
    room_public_id: roomPublicId,
  });

export const deleteDevice = (homePublicId, devicePublicId) =>
  apiPost('/home-details/delete.php', { home_public_id: homePublicId, public_id: devicePublicId });
