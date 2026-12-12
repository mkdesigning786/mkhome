import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getDeviceState } from '../api/deviceControl';
import useDeviceToggle from '../hooks/useDeviceToggle';
import { formatAge } from '../utils/format';
import ActivityList from '../components/ActivityList';
import DeviceCard from '../components/DeviceCard';
import EmptyState from '../components/EmptyState';
import ErrorMessage from '../components/ErrorMessage';
import PageHeader from '../components/PageHeader';
import { SkeletonGrid } from '../components/Skeleton';
import StatCard from '../components/StatCard';

// Poll faster while a command is waiting for the device to answer.
const POLL_IDLE_MS = 5000;
const POLL_PENDING_MS = 1500;

export default function DeviceControl() {
  const { homePublicId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const roomFilter = searchParams.get('room') || '';

  const [state, setState] = useState(null); // { home, loggedInRole, permissions, summary, devices, recentCommands }
  const [fetchedAt, setFetchedAt] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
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
  const recentCommands = state?.recentCommands || [];
  const { toggle, isChannelPending, failed, openCommands } = useDeviceToggle({
    homePublicId,
    recentCommands,
    reload: () => load({ force: true }),
  });
  const hasPending = devices.some((d) => d.pending_commands > 0) || openCommands.length > 0;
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

  if (loading) return <SkeletonGrid count={4} h={112} />;
  if (!state) {
    return (
      <div>
        <Link to={`/homes/${homePublicId}`} className="mk-back"><i className="bi bi-arrow-left" /> Home details</Link>
        <ErrorMessage message={error} onRetry={() => load({ force: true })} />
      </div>
    );
  }

  // Group devices by room for the cards (optionally narrowed to one room via ?room=ROOM-xxxx).
  const visibleDevices = roomFilter ? devices.filter((d) => d.room_public_id === roomFilter) : devices;
  const rooms = [];
  visibleDevices.forEach((d) => {
    let group = rooms.find((r) => r.id === d.room_public_id);
    if (!group) {
      group = { id: d.room_public_id, name: d.room_name, devices: [] };
      rooms.push(group);
    }
    group.devices.push(d);
  });
  const filterName = roomFilter ? devices.find((d) => d.room_public_id === roomFilter)?.room_name || roomFilter : '';

  const { summary } = state;
  const channelsOn = devices.reduce((n, d) => n + d.channels.filter((ch) => ch.state === 'on').length, 0);

  return (
    <div>
      <PageHeader
        title="Remote Control"
        back={{ to: `/homes/${homePublicId}`, label: 'Home details' }}
        meta={
          <div className="mt-1">
            <span className="text-secondary">{state.home?.name}</span>{' '}
            <code>{state.home?.public_id || homePublicId}</code>
            {state.loggedInRole && <span className="mk-role-badge ms-2">{state.loggedInRole}</span>}
          </div>
        }
      >
        <span className="mk-sync d-none d-sm-inline-flex">
          <i className={`bi bi-circle-fill ${error ? 'stale' : ''}`} /> Updated {formatAge(elapsed)}
        </span>
        <button className="btn btn-outline-info" onClick={() => load({ force: true })}>
          <i className="bi bi-arrow-clockwise me-2" />Refresh
        </button>
      </PageHeader>

      <ErrorMessage message={error && `${error} Showing the last known status.`} onRetry={() => load({ force: true })} className="mb-3" />

      {!canControl && (
        <div className="mk-notice mb-3">
          <i className="bi bi-eye" /> You have view-only access. Ask the home owner for member access to control devices.
        </div>
      )}

      <div className="row g-3 mb-4">
        <div className="col-6 col-md-3"><StatCard tone="blue" icon="bi-motherboard" value={summary.totalDevices} label="Devices" /></div>
        <div className="col-6 col-md-3"><StatCard tone="success" live icon="bi-wifi" value={summary.onlineDevices} label="Online" /></div>
        <div className="col-6 col-md-3"><StatCard tone={summary.offlineDevices ? 'danger' : 'purple'} icon="bi-wifi-off" value={summary.offlineDevices} label="Offline" /></div>
        <div className="col-6 col-md-3"><StatCard icon="bi-power" value={`${channelsOn}/${summary.totalChannels}`} label="Channels on" /></div>
      </div>

      {roomFilter && (
        <div className="mk-filter-chip mb-3">
          <i className="bi bi-door-open" /> Showing room: <strong>{filterName}</strong>
          <button type="button" onClick={() => setSearchParams({})} aria-label="Clear room filter"><i className="bi bi-x-lg" /></button>
        </div>
      )}

      {devices.length === 0 ? (
        <EmptyState icon="bi-motherboard" title="No devices in this home yet" text="Add a device to a room to control it here.">
          <Link to={`/homes/${homePublicId}?tab=devices`} className="btn btn-outline-info">Add devices</Link>
        </EmptyState>
      ) : (
        <div className="row g-4">
          <div className="col-xl-8">
            {rooms.length === 0 && (
              <EmptyState compact icon="bi-door-closed" title="No devices in this room" text="This room has no devices yet.">
                <button type="button" className="btn btn-outline-info btn-sm" onClick={() => setSearchParams({})}>Show all rooms</button>
              </EmptyState>
            )}
            {rooms.map((room) => (
              <section key={room.id} className="mb-4">
                <h6 className="mk-room-title"><i className="bi bi-door-open" /> {room.name}</h6>
                <div className="row g-3 mk-cards">
                  {room.devices.map((d) => (
                    <div className="col-md-6" key={d.public_id}>
                      <DeviceCard
                        device={d}
                        canControl={canControl}
                        isChannelPending={isChannelPending}
                        failed={failed}
                        onToggle={toggle}
                        responseAge={age(d.last_response_age_seconds)}
                      />
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <div className="col-xl-4">
            <div className="mk-panel">
              <h6 className="mk-panel-title"><i className="bi bi-clock-history" /> Recent device responses</h6>
              <ActivityList commands={recentCommands} age={age} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
