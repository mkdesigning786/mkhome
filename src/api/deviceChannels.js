// Device Channels API module
// Handles channel CRUD operations

import { apiGet, apiPost } from './api';

/**
 * Fetch all channels for a device
 */
export const listChannels = async (deviceId, signal) => {
  return apiGet(`/devices/channels/list.php?device_id=${deviceId}`, { signal });
};

/**
 * Create a new channel for a device
 */
export const createChannel = async (channelData, signal) => {
  return apiPost('/devices/channels/create.php', channelData, { signal });
};

/**
 * Update a channel
 */
export const updateChannel = async (channelData, signal) => {
  return apiPost('/devices/channels/update.php', channelData, { signal });
};

/**
 * Delete a channel
 */
export const deleteChannel = async (channelId, signal) => {
  return apiPost('/devices/channels/delete.php', { channel_id: channelId }, { signal });
};
