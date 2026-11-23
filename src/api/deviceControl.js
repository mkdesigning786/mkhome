import { apiGet, apiPost } from './api';

// Matches /api/v1/devices/*.php (user-facing endpoints).

// One call returns devices with live state, the last device response and recent commands.
export async function getDeviceState(homePublicId, options = {}) {
  const data = await apiGet(`/devices/state.php?home_public_id=${encodeURIComponent(homePublicId)}`, options);
  return {
    home: data.home || null,
    loggedInRole: data.logged_in_role || null,
    permissions: data.permissions || {},
    devices: data.devices || [],
    recentCommands: data.recent_commands || [],
  };
}

// command: 'on' | 'off'. The device answers asynchronously; poll getDeviceState for the result.
export const sendDeviceCommand = (homePublicId, devicePublicId, command) =>
  apiPost('/devices/command.php', {
    home_public_id: homePublicId,
    device_public_id: devicePublicId,
    command,
  });

// Owner/admin only. Returns { device_key } which is shown once.
export const generateDeviceKey = (homePublicId, devicePublicId) =>
  apiPost('/devices/generate-key.php', {
    home_public_id: homePublicId,
    device_public_id: devicePublicId,
  });
