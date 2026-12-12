import { deviceIcon, formatAge, NEVER, stateLabel } from '../utils/format';

/**
 * One smart device with a power switch per channel. Used by the dashboard Quick control section
 * and the Device Control page. All commands go through the existing devices/command.php API.
 */
export default function DeviceCard({ device: d, canControl, isChannelPending, failed = {}, onToggle, responseAge, showRoom = false }) {
  const on = d.device_state === 'on';
  const mixed = d.device_state === 'mixed';
  const single = d.channels.length === 1;
  const neverConnected = NEVER(d);

  return (
    <div className={`mk-device ${on || mixed ? 'on' : ''} ${d.is_online ? '' : 'offline'}`}>
      <div className="mk-device-head">
        <div className="mk-device-icon"><i className={`bi ${deviceIcon(d.device_type)}`} /></div>
        <div className="min-w-0 flex-grow-1">
          <h6 className="mb-0 text-truncate">{d.name}</h6>
          <span className="mk-device-type">
            {showRoom && d.room_name ? `${d.room_name} · ` : ''}
            {String(d.device_type || 'device').replace('_', ' ')}
            {d.firmware_version ? ` · v${d.firmware_version}` : ''}
          </span>
        </div>
        <span className={`mk-conn ${d.is_online ? 'on' : ''}`} title={d.last_seen_at ? `Last seen ${d.last_seen_at}` : 'Never connected'}>
          {d.is_online ? 'Online' : neverConnected ? 'Never connected' : 'Offline'}
        </span>
      </div>

      {d.channels.length === 0 ? (
        <p className="mk-device-sub mb-0">No channels configured</p>
      ) : (
        d.channels.map((ch) => {
          const chOn = ch.state === 'on';
          const pending = isChannelPending(d, ch);
          const key = `${d.public_id}:${ch.channel_number}`;
          const label = single ? d.name : ch.channel_name || `Channel ${ch.channel_number}`;
          return (
            <div className={`mk-device-power ${single ? '' : 'mk-channel'}`} key={ch.channel_number}>
              <div className="min-w-0">
                {single ? (
                  <strong className={chOn ? 'is-on' : ''}>{stateLabel(ch.state)}</strong>
                ) : (
                  <div className="mk-channel-name text-truncate">
                    {label} <span className={`mk-channel-state ${ch.state}`}>{stateLabel(ch.state)}</span>
                  </div>
                )}
                <span className="mk-device-sub">
                  {pending ? (
                    <><span className="spinner-border spinner-border-sm me-1" />Waiting for device…</>
                  ) : (
                    <>CH{ch.channel_number}{ch.gpio_pin ? ` · ${ch.gpio_pin}` : ''}{single && ch.channel_name ? ` · ${ch.channel_name}` : ''}</>
                  )}
                </span>
                {failed[key] && <span className="mk-device-err"><i className="bi bi-exclamation-triangle-fill" /> {failed[key]}</span>}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={chOn}
                aria-label={`Turn ${label} ${chOn ? 'off' : 'on'}`}
                className={`mk-switch ${chOn ? 'on' : ''} ${pending ? 'busy' : ''}`}
                disabled={!canControl || pending}
                onClick={() => onToggle(d, ch)}
              >
                <span />
              </button>
            </div>
          );
        })
      )}

      <div className="mk-device-response">
        <i className="bi bi-reply-fill" />
        {d.last_response_message ? (
          <span className="text-truncate">{d.last_response_message} · {formatAge(responseAge)}</span>
        ) : (
          <span className="text-secondary">No response from device yet</span>
        )}
      </div>
    </div>
  );
}
