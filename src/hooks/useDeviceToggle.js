import { useState } from 'react';
import { sendDeviceCommand } from '../api/deviceControl';
import { useToast } from '../context/ToastContext';
import { OPEN_STATUSES, sendKey } from '../utils/format';

/**
 * Power-toggle logic shared by the dashboard and the Device Control page.
 * Sends the command through the existing devices/command.php API, then asks the caller to reload state.
 */
export default function useDeviceToggle({ homePublicId, recentCommands = [], reload }) {
  const toast = useToast();
  const [sending, setSending] = useState({}); // "devicePublicId:channel" -> true while the request is in flight
  const [failed, setFailed] = useState({}); // same key -> last error message

  const openCommands = recentCommands.filter((c) => OPEN_STATUSES.includes(c.status));

  const isChannelPending = (d, ch) =>
    !!sending[sendKey(d.public_id, ch.channel_number)] ||
    openCommands.some((c) => c.device_public_id === d.public_id && Number(c.channel_number) === Number(ch.channel_number)) ||
    (d.pending_commands > 0 && d.channels.length <= 1);

  const toggle = async (device, channel) => {
    const action = channel.state === 'on' ? 'off' : 'on';
    const key = sendKey(device.public_id, channel.channel_number);
    const target = device.channels.length > 1 ? `${device.name} · ${channel.channel_name}` : device.name;
    setSending((s) => ({ ...s, [key]: true }));
    setFailed((f) => {
      const next = { ...f };
      delete next[key];
      return next;
    });
    try {
      await sendDeviceCommand(homePublicId, device.public_id, action, channel.channel_number);
      toast.success(`Sent "${action}" to ${target}`);
      await reload?.();
    } catch (err) {
      setFailed((f) => ({ ...f, [key]: err.message }));
      toast.error(err.message);
    } finally {
      setSending((s) => {
        const next = { ...s };
        delete next[key];
        return next;
      });
    }
  };

  return { sending, failed, toggle, isChannelPending, openCommands };
}
