// Shared formatting + derived-status helpers. Everything here is computed from real API fields.

export const TYPE_ICONS = {
  light: 'bi-lightbulb',
  switch: 'bi-toggle2-on',
  fan: 'bi-fan',
  ac: 'bi-snow',
  sensor: 'bi-thermometer-half',
  relay_board: 'bi-motherboard',
  camera: 'bi-camera-video',
  other: 'bi-cpu',
};

export const deviceIcon = (type) => TYPE_ICONS[type] || TYPE_ICONS.other;

export const stateLabel = (s) => (s === 'on' ? 'On' : s === 'off' ? 'Off' : s === 'mixed' ? 'Mixed' : 'Unknown');
export const sendKey = (deviceId, channel) => `${deviceId}:${channel}`;

// Ages arrive from the server in seconds (avoids client/server clock and timezone mismatch).
export function formatAge(seconds) {
  if (seconds == null) return 'never';
  const s = Math.max(0, Math.floor(seconds));
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

// Room icon picked from the room's own name, so rooms stay fully dynamic.
const ROOM_ICON_RULES = [
  [/bed|master|guest|kids?|nursery/i, 'bi-moon-stars'],
  [/living|hall|lounge|family|drawing/i, 'bi-tv'],
  [/kitchen|dining|pantry/i, 'bi-cup-hot'],
  [/bath|toilet|wash|restroom|wc/i, 'bi-droplet'],
  [/garage|parking|car/i, 'bi-car-front'],
  [/garden|lawn|terrace|balcony|patio|yard|outdoor/i, 'bi-tree'],
  [/office|study|work/i, 'bi-laptop'],
  [/store|utility|laundry/i, 'bi-box-seam'],
  [/gate|entry|porch|door/i, 'bi-door-closed'],
];
export const roomIcon = (name = '') => ROOM_ICON_RULES.find(([re]) => re.test(name))?.[1] || 'bi-door-open';

export const NEVER = (d) => !d.last_seen_at && d.connection_state === 'unknown';

// Device health is derived from real connectivity + command fields.
export function deviceHealth(d) {
  if (NEVER(d)) return { key: 'unpaired', label: 'Not connected yet', tone: 'info' };
  if (!d.is_online) return { key: 'offline', label: 'Offline', tone: 'off' };
  if (d.pending_commands > 0) return { key: 'busy', label: 'Busy', tone: 'warn' };
  if (d.channels && d.channels.length === 0) return { key: 'unconfigured', label: 'No channels', tone: 'warn' };
  return { key: 'healthy', label: 'Healthy', tone: 'on' };
}

// Overall home health from its devices.
export function homeHealth(devices = []) {
  if (devices.length === 0) return { key: 'empty', label: 'No devices', tone: 'info', percent: null };
  const online = devices.filter((d) => d.is_online).length;
  const percent = Math.round((online / devices.length) * 100);
  if (online === devices.length) return { key: 'healthy', label: 'Healthy', tone: 'on', percent };
  if (online === 0) return { key: 'offline', label: 'Offline', tone: 'off', percent };
  return { key: 'degraded', label: 'Degraded', tone: 'warn', percent };
}

export const commandSummary = (c) => {
  const act = String(c.action || c.command || '').toUpperCase();
  const name = c.channel_name && c.channel_name.toLowerCase() !== String(c.device_name).toLowerCase()
    ? `${c.device_name} · ${c.channel_name}`
    : c.device_name;
  switch (c.status) {
    case 'executed':
    case 'success':
      return `${name} switched ${act}`;
    case 'failed':
      return `${name} failed to switch ${act}`;
    case 'expired':
    case 'timeout':
      return `${name} did not respond to ${act}`;
    default:
      return `${name} ${act} requested`;
  }
};

export const OPEN_STATUSES = ['pending', 'delivered'];
