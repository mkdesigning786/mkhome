import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getDeviceState, sendDeviceCommand } from '../api/deviceControl';
import { useToast } from '../context/ToastContext';
import Loading from '../components/Loading';
import ErrorMessage from '../components/ErrorMessage';

const TYPE_ICONS = {
  light: 'bi-lightbulb',
  switch: 'bi-toggle2-on',
  fan: 'bi-fan',
  ac: 'bi-snow',
  sensor: 'bi-thermometer-half',
  relay_board: 'bi-motherboard',
  camera: 'bi-camera-video',
  other: 'bi-cpu',
};

// Poll faster while a command is waiting for the device to answer.
const POLL_IDLE_MS = 5000;
const POLL_PENDING_MS = 1500;

const STATUS_META = {
  success: { icon: 'bi-check-circle-fill', label: 'Success' },
  failed: { icon: 'bi-x-circle-fill', label: 'Failed' },
  timeout: { icon: 'bi-hourglass-bottom', label: 'No response' },
  pending: { icon: 'bi-arrow-repeat', label: 'Waiting' },
};

// Ages arrive from the server in seconds (avoids client/server clock and timezone mismatch).
function formatAge(seconds) {
  if (seconds == null) return 'never';
  const s = Math.max(0, Math.floor(seconds));
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function DeviceControl() {
  const { homePublicId } = useParams();
  const toast = useToast();

  const [state, setState] = useState(null); // { home, loggedInRole, permissions, devices, recentCommands }
  const [fetchedAt, setFetchedAt] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sending, setSending] = useState({}); // devicePublicId -> true while the command request is in flight
  const inflight = useRef(null);

  /** Loads the whole screen (devices, last responses, recent commands) in ONE request. */
  const load = useCallback(
    async ({ force = false } = {}) => {
      if (inflight.current) {
        if (!force) return inflight.current;
        await inflight.current; // make sure the refresh happens after the command was queued
      }
      const run = (async () => {
        try {
          const data = await getDeviceState(homePublicId);
          setState(data);
          setFetchedAt(Date.now());
          setError('');
        } catch (err) {
          setError(err.message); // keep showing the last known state
        } finally {
          setLoading(false);
          inflight.current = null;
        }
      })();
      inflight.current = run;
      return run;
    },
    [homePublicId]
  );

  useEffect(() => {
    load();
  }, [load]);

  const devices = state?.devices || [];
  const hasPending = devices.some((d) => d.pending_commands > 0);
  const loaded = state !== null;

  // Auto-refresh: fast while waiting for a device, slow otherwise, paused in background tabs.
  useEffect(() => {
    if (!loaded) return undefined;
    const tick = () => {
      if (!document.hidden) load();
    };
    const id = setInterval(tick, hasPending ? POLL_PENDING_MS : POLL_IDLE_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [loaded, hasPending, load]);

  // 1s ticker so "12s ago" labels keep counting between refreshes.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const elapsed = Math.floor((now - fetchedAt) / 1000);
  const age = (seconds) => (seconds == null ? null : seconds + elapsed);

  const canControl = !!state?.permissions?.can_control;

  const toggle = async (device) => {
    const command = device.power_state === 'on' ? 'off' : 'on';
    setSending((s) => ({ ...s, [device.public_id]: true }));
    try {
      await sendDeviceCommand(homePublicId, device.public_id, command);
      toast.success(`Sent "${command}" to ${device.name}`);
      await load({ force: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending((s) => {
        const next = { ...s };
        delete next[device.public_id];
        return next;
      });
    }
  };

  if (loading) return <Loading label="Loading devices…" />;
  if (!state) {
    return (
      <div>
        <Link to={`/homes/${homePublicId}`} className="mk-back"><i className="bi bi-arrow-left" /> Home details</Link>
        <ErrorMessage message={error} onRetry={() => load({ force: true })} />
      </div>
    );
  }

  // Group devices by room for the cards.
  const rooms = [];
  devices.forEach((d) => {
    let group = rooms.find((r) => r.id === d.room_public_id);
    if (!group) {
      group = { id: d.room_public_id, name: d.room_name, devices: [] };
      rooms.push(group);
    }
    group.devices.push(d);
  });

  const onlineCount = devices.filter((d) => d.is_online).length;
  const onCount = devices.filter((d) => d.power_state === 'on').length;

  return (
    <div>
      <div className="mk-page-head">
        <div>
          <Link to={`/homes/${homePublicId}`} className="mk-back"><i className="bi bi-arrow-left" /> Home details</Link>
          <h2 className="mb-1">Device control</h2>
          <span className="text-secondary">{state.home?.name}</span>{' '}
          <code>{homePublicId}</code>
        </div>
        <div className="d-flex align-items-center gap-3">
          <span className="mk-updated d-none d-sm-inline">
            <i className={`bi bi-circle-fill ${error ? 'stale' : ''}`} /> Updated {formatAge(elapsed)}
          </span>
          <button className="btn btn-outline-info" onClick={() => load({ force: true })}>
            <i className="bi bi-arrow-clockwise me-2" />Refresh
          </button>
        </div>
      </div>

      <ErrorMessage message={error && `${error} Showing the last known status.`} onRetry={() => load({ force: true })} className="mb-3" />

      {!canControl && (
        <div className="mk-notice mb-3">
          <i className="bi bi-eye" /> You have view-only access. Ask the home owner for member access to control devices.
        </div>
      )}

      <div className="row g-3 mb-4">
        {[
          ['bi-motherboard', devices.length, 'Devices'],
          ['bi-wifi', onlineCount, 'Online'],
          ['bi-power', onCount, 'Switched on'],
        ].map(([icon, n, label]) => (
          <div className="col-4" key={label}>
            <div className="mk-stat"><i className={`bi ${icon}`} /><div><strong>{n}</strong><span>{label}</span></div></div>
          </div>
        ))}
      </div>

      {devices.length === 0 ? (
        <div className="mk-empty">
          <i className="bi bi-motherboard" />
          <p>No devices in this home yet.</p>
          <Link to={`/homes/${homePublicId}`} className="btn btn-outline-info">Add devices</Link>
        </div>
      ) : (
        <div className="row g-4">
          <div className="col-xl-8">
            {rooms.map((room) => (
              <section key={room.id} className="mb-4">
                <h6 className="mk-room-title"><i className="bi bi-door-open" /> {room.name}</h6>
                <div className="row g-3">
                  {room.devices.map((d) => {
                    const on = d.power_state === 'on';
                    const pending = d.pending_commands > 0 || !!sending[d.public_id];
                    const responseAge = age(d.last_response_age_seconds);
                    return (
                      <div className="col-md-6" key={d.public_id}>
                        <div className={`mk-device ${on ? 'on' : ''} ${d.is_online ? '' : 'offline'}`}>
                          <div className="mk-device-head">
                            <div className="mk-device-icon"><i className={`bi ${TYPE_ICONS[d.device_type] || TYPE_ICONS.other}`} /></div>
                            <div className="min-w-0 flex-grow-1">
                              <h6 className="mb-0 text-truncate">{d.name}</h6>
                              <span className="mk-device-type">{String(d.device_type || 'device').replace('_', ' ')}</span>
                            </div>
                            <span className={`mk-conn ${d.is_online ? 'on' : ''}`}>{d.is_online ? 'Online' : 'Offline'}</span>
                          </div>

                          <div className="mk-device-power">
                            <div>
                              <strong>{d.power_state === 'unknown' ? 'Unknown' : on ? 'On' : 'Off'}</strong>
                              <span className="mk-device-sub">
                                {pending ? (<><span className="spinner-border spinner-border-sm me-1" />Waiting for device…</>) : 'Ready'}
                              </span>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={on}
                              aria-label={`Turn ${d.name} ${on ? 'off' : 'on'}`}
                              className={`mk-switch ${on ? 'on' : ''}`}
                              disabled={!canControl || pending}
                              onClick={() => toggle(d)}
                            >
                              <span />
                            </button>
                          </div>

                          <div className="mk-device-response">
                            <i className="bi bi-reply-fill" />
                            {d.last_response_message
                              ? <span className="text-truncate">{d.last_response_message} · {formatAge(responseAge)}</span>
                              : <span className="text-secondary">No response from device yet</span>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          <div className="col-xl-4">
            <div className="mk-panel">
              <h6 className="mk-panel-title">Recent device responses</h6>
              {state.recentCommands.length === 0 ? (
                <p className="text-secondary mb-0">No commands sent yet.</p>
              ) : (
                <ul className="mk-activity">
                  {state.recentCommands.map((c) => {
                    const meta = STATUS_META[c.status] || STATUS_META.pending;
                    return (
                      <li key={c.public_id}>
                        <i className={`bi ${meta.icon} mk-act-${c.status}`} />
                        <div className="min-w-0">
                          <div className="mk-act-title">{c.device_name} → <strong>{c.command}</strong></div>
                          <div className="mk-act-sub">
                            {meta.label}{c.response_message ? ` · ${c.response_message}` : ''}
                          </div>
                          <div className="mk-act-sub">
                            {c.requested_by_name ? `${c.requested_by_name} · ` : ''}{formatAge(age(c.age_seconds))}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
