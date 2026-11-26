import { apiGet, apiPost } from './api';

// Matches /api/v1/devices/*.php (user-facing endpoints).

// One call returns summary, devices (with channels), last device response and recent commands.
export async function getDeviceState(homePublicId, options = {}) {
  const data = await apiGet(`/devices/state.php?home_public_id=${encodeURIComponent(homePublicId)}`, options);
  const devices = (data.devices || []).map((d) => ({
    ...d,
    channels: d.channels || [],
    device_state: d.device_state || d.power_state || 'unknown',
  }));
  const s = data.summary || {};
  const online = s.online_devices ?? devices.filter((d) => d.is_online).length;
  return {
    home: data.home || null,
    loggedInRole: data.logged_in_role || null,
    permissions: data.permissions || {},
    summary: {
      totalDevices: s.total_devices ?? devices.length,
      onlineDevices: online,
      offlineDevices: s.offline_devices ?? devices.length - online,
      totalChannels: s.total_channels ?? devices.reduce((n, d) => n + d.channels.length, 0),
    },
    devices,
    recentCommands: (data.recent_commands || []).map((c) => ({
      ...c,
      command_uuid: c.command_uuid || c.public_id,
      action: c.action || c.command,
    })),
  };
}

// action: 'on' | 'off'. The device answers asynchronously; poll getDeviceState for the result.
export const sendDeviceCommand = (homePublicId, devicePublicId, action, channelNumber = 1) =>
  apiPost('/devices/command.php', {
    home_public_id: homePublicId,
    device_public_id: devicePublicId,
    channel_number: channelNumber,
    action,
    command: action,
  });

// Owner/admin only. Returns { device_key } which is shown once.
export const generateDeviceKey = (homePublicId, devicePublicId) =>
  apiPost('/devices/generate-key.php', {
    home_public_id: homePublicId,
    device_public_id: devicePublicId,
  });
