import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getHomeDetails } from '../api/homeDetails';
import { useAuth } from '../context/AuthContext';
import { useHomeAccess } from '../context/HomeAccessContext';
import { useLiveData } from '../context/LiveDataContext';
import useDeviceToggle from '../hooks/useDeviceToggle';
import useNow from '../hooks/useNow';
import { formatAge, homeHealth } from '../utils/format';
import ActivityList from '../components/ActivityList';
import DeviceCard from '../components/DeviceCard';
import DiagnosticsTable from '../components/DiagnosticsTable';
import EmptyState from '../components/EmptyState';
import ErrorMessage from '../components/ErrorMessage';
import HomeVisual from '../components/HomeVisual';
import LiveInsights from '../components/LiveInsights';
import RoomCard from '../components/RoomCard';
import { SkeletonGrid } from '../components/Skeleton';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';

const QUICK_LIMIT = 6;

export default function Dashboard() {
  const { user } = useAuth();
  const { homes, loading, error, reloadHomes, selectedHome, selectHome } = useHomeAccess();
  const { snapshots, loading: liveLoading, refresh } = useLiveData();
  const now = useNow(5000);

  const hid = selectedHome?.public_id;
  const snap = hid ? snapshots[hid] : null;
  const data = snap?.data || null;
  const devices = data?.devices || [];
  const recentCommands = data?.recentCommands || [];

  // Rooms (including empty ones) come from the existing home-details API for the selected home.
  const [detail, setDetail] = useState(null);
  useEffect(() => {
    if (!hid) {
      setDetail(null);
      return undefined;
    }
    let active = true;
    setDetail(null);
    getHomeDetails(hid)
      .then((d) => active && setDetail(d))
      .catch(() => active && setDetail(null)); // rooms fall back to those derived from devices
    return () => {
      active = false;
    };
  }, [hid]);

  const { toggle, isChannelPending, failed } = useDeviceToggle({
    homePublicId: hid,
    recentCommands,
    reload: () => refresh(hid),
  });

  // Totals across every home that has loaded.
  const totals = useMemo(() => {
    const t = { devices: 0, online: 0, offline: 0, unavailable: 0 };
    homes.forEach((h) => {
      const s = snapshots[h.public_id]?.data?.summary;
      if (!s) {
        t.unavailable += 1;
        return;
      }
      t.devices += s.totalDevices;
      t.online += s.onlineDevices;
      t.offline += s.offlineDevices;
    });
    return t;
  }, [homes, snapshots]);

  const rooms = useMemo(() => {
    const map = new Map();
    (detail?.rooms || []).forEach((r) => map.set(r.public_id, { id: r.public_id, name: r.name, total: 0, online: 0 }));
    devices.forEach((d) => {
      if (!d.room_public_id) return;
      if (!map.has(d.room_public_id)) map.set(d.room_public_id, { id: d.room_public_id, name: d.room_name, total: 0, online: 0 });
      const room = map.get(d.room_public_id);
      room.total += 1;
      if (d.is_online) room.online += 1;
    });
    return [...map.values()];
  }, [detail, devices]);

  if (loading) return <SkeletonGrid count={4} h={112} />;

  const elapsed = snap?.at ? Math.floor((now - snap.at) / 1000) : 0;
  const age = (s) => (s == null ? null : s + elapsed);
  const apiOk = !!snap && !snap.error;
  const health = homeHealth(devices);
  const canControl = !!data?.permissions?.can_control;
  const channelCount = data?.summary.totalChannels ?? 0;
  const hasHomes = homes.length > 0;
  const firstLoad = hasHomes && liveLoading && !data;
  const onlinePct = totals.devices ? Math.round((totals.online / totals.devices) * 100) : null;

  return (
    <div>
      <div className="mk-hero">
        <div className="min-w-0">
          <span className="mk-eyebrow"><i className="bi bi-stars" /> MKHomeServes</span>
          <h2>Welcome Back{user?.name ? `, ${user.name}` : ''}</h2>
          <p>Your Smart Home is just a tap away.</p>
        </div>
        <div className="mk-page-head-actions">
          <span className={`mk-sync ${apiOk || !hasHomes ? '' : 'bad'}`}>
            <i className="bi bi-circle-fill" /> {!hasHomes ? 'No homes' : apiOk ? `Live · updated ${formatAge(elapsed)}` : 'Connection issue'}
          </span>
          <button type="button" className="btn btn-outline-info" onClick={() => refresh()}>
            <i className="bi bi-arrow-clockwise me-2" />Refresh
          </button>
          <Link to="/homes" className="btn btn-info"><i className="bi bi-houses me-2" />Manage homes</Link>
        </div>
      </div>

      <ErrorMessage message={error} onRetry={reloadHomes} className="mb-3" />

      {!hasHomes && !error ? (
        <EmptyState icon="bi-house-add" title="No homes yet" text="Create your first home to start adding rooms and smart devices.">
          <Link to="/homes" className="btn btn-info">Create your first home</Link>
        </EmptyState>
      ) : (
        <>
          {/* ---- Statistics ---- */}
          {firstLoad ? (
            <SkeletonGrid count={4} h={112} />
          ) : (
            <div className="row g-3">
              <div className="col-6 col-xl-3"><StatCard icon="bi-houses" value={homes.length} label="Total Homes" note={`${homes.length === 1 ? '1 home' : `${homes.length} homes`} linked`} /></div>
              <div className="col-6 col-xl-3"><StatCard tone="blue" icon="bi-motherboard" value={totals.devices} label="Total Devices" note={totals.unavailable ? `${totals.unavailable} home(s) unavailable` : 'Across all homes'} /></div>
              <div className="col-6 col-xl-3"><StatCard tone="success" live icon="bi-wifi" value={totals.online} label="Online Devices" note={onlinePct == null ? 'No devices yet' : `${onlinePct}% connected`} /></div>
              <div className="col-6 col-xl-3"><StatCard tone={totals.offline ? 'danger' : 'purple'} icon="bi-wifi-off" value={totals.offline} label="Offline Devices" note={totals.offline ? 'Needs attention' : 'All clear'} /></div>
            </div>
          )}

          {/* ---- Home overview ---- */}
          {selectedHome && (
            <section className="mk-panel mk-overview mt-4" aria-label="Home overview">
              <div className="mk-overview-main">
                <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                  <span className="mk-eyebrow"><i className="bi bi-house-heart" /> Home overview</span>
                  {data?.loggedInRole && <span className="mk-role">{data.loggedInRole}</span>}
                </div>
                <h3 className="mk-overview-name">{selectedHome.name}</h3>
                <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                  <code>{selectedHome.public_id}</code>
                  <StatusBadge tone={health.key === 'healthy' ? 'on' : health.key === 'offline' ? 'off' : health.key === 'degraded' ? 'warn' : 'info'} label={health.key === 'empty' ? 'No devices' : data?.summary.onlineDevices ? 'Online' : 'Offline'} />
                  {selectedHome.address && <span className="text-secondary small"><i className="bi bi-geo-alt me-1" />{selectedHome.address}</span>}
                </div>

                {firstLoad ? (
                  <div className="mk-skeleton" style={{ height: 76 }} />
                ) : (
                  <dl className="mk-facts">
                    <div><dt>Total devices</dt><dd>{data?.summary.totalDevices ?? '—'}</dd></div>
                    <div><dt>Total channels</dt><dd>{data ? channelCount : '—'}</dd></div>
                    <div><dt>Online</dt><dd>{data ? `${data.summary.onlineDevices}/${data.summary.totalDevices}` : '—'}</dd></div>
                    <div><dt>Home health</dt><dd><StatusBadge tone={health.tone} label={health.percent == null ? health.label : `${health.label} · ${health.percent}%`} /></dd></div>
                  </dl>
                )}

                <div className="d-flex flex-wrap align-items-end gap-2 mt-3">
                  <Link to={`/homes/${selectedHome.public_id}`} className="btn btn-info"><i className="bi bi-eye me-2" />View details</Link>
                  <Link to={`/homes/${selectedHome.public_id}/control`} className="btn btn-outline-info"><i className="bi bi-sliders2-vertical me-2" />Remote control</Link>
                  {homes.length > 1 && (
                    <div className="mk-select-inline ms-sm-auto">
                      <label htmlFor="dash-home" className="form-label mb-1">Switch home</label>
                      <select id="dash-home" className="form-select" value={selectedHome.public_id} onChange={(e) => selectHome(e.target.value)}>
                        {homes.map((h) => <option key={h.public_id} value={h.public_id}>{h.name}</option>)}
                      </select>
                    </div>
                  )}
                </div>
              </div>
              <div className="mk-overview-art"><HomeVisual ratio={devices.length ? devices.filter((d) => d.is_online).length / devices.length : 0} /></div>
            </section>
          )}

          <ErrorMessage message={snap?.error && `${snap.error}${data ? ' Showing the last known status.' : ''}`} onRetry={() => refresh(hid)} className="mt-3" />

          {/* ---- Rooms ---- */}
          <div className="mk-section-title">
            <h5><i className="bi bi-door-open" /> Rooms</h5>
            {selectedHome && <Link to={`/homes/${selectedHome.public_id}?tab=rooms`} className="small">Manage rooms</Link>}
          </div>
          {firstLoad ? (
            <SkeletonGrid count={4} h={150} cols="col-6 col-xl-3" />
          ) : rooms.length === 0 ? (
            <EmptyState compact icon="bi-door-closed" title="No rooms yet" text="Rooms you add to this home will show up here with live device counts.">
              {selectedHome && <Link to={`/homes/${selectedHome.public_id}?tab=rooms`} className="btn btn-outline-info btn-sm">Add a room</Link>}
            </EmptyState>
          ) : (
            <div className="row g-3">
              {rooms.map((r) => (
                <div className="col-6 col-xl-3" key={r.id}>
                  <RoomCard room={r} to={`/homes/${selectedHome.public_id}/control?room=${encodeURIComponent(r.id)}`} />
                </div>
              ))}
            </div>
          )}

          {/* ---- Quick control ---- */}
          <div className="mk-section-title">
            <h5><i className="bi bi-lightning-charge" /> Quick control</h5>
            {devices.length > QUICK_LIMIT && selectedHome && <Link to={`/homes/${selectedHome.public_id}/control`} className="small">View all {devices.length} devices</Link>}
          </div>
          {data && !canControl && (
            <div className="mk-notice mb-3"><i className="bi bi-eye" /> You have view-only access to this home.</div>
          )}
          {firstLoad ? (
            <SkeletonGrid count={3} h={190} cols="col-md-6 col-xl-4" />
          ) : devices.length === 0 ? (
            <EmptyState compact icon="bi-motherboard" title="No devices in this home" text="Add a device to a room to control it from here.">
              {selectedHome && <Link to={`/homes/${selectedHome.public_id}?tab=devices`} className="btn btn-outline-info btn-sm">Add devices</Link>}
            </EmptyState>
          ) : (
            <div className="row g-3 mk-cards">
              {devices.slice(0, QUICK_LIMIT).map((d) => (
                <div className="col-md-6 col-xl-4" key={d.public_id}>
                  <DeviceCard device={d} showRoom canControl={canControl} isChannelPending={isChannelPending} failed={failed} onToggle={toggle} responseAge={age(d.last_response_age_seconds)} />
                </div>
              ))}
            </div>
          )}

          {/* ---- Insights + activity ---- */}
          <div className="row g-3 mt-1">
            <div className="col-xl-7">
              <div className="mk-section-title"><h5><i className="bi bi-graph-up-arrow" /> Live insights</h5></div>
              <div className="mk-panel h-100-sub">
                {firstLoad ? <div className="mk-skeleton" style={{ height: 220 }} /> : <LiveInsights devices={devices} commands={recentCommands} />}
              </div>
            </div>
            <div className="col-xl-5">
              <div className="mk-section-title"><h5><i className="bi bi-clock-history" /> Recent activity</h5>{selectedHome && <Link to={`/homes/${selectedHome.public_id}/control`} className="small">All</Link>}</div>
              <div className="mk-panel h-100-sub">
                {firstLoad ? <div className="mk-skeleton" style={{ height: 220 }} /> : <ActivityList commands={recentCommands} age={age} limit={8} />}
              </div>
            </div>
          </div>

          {/* ---- Diagnostics ---- */}
          <div className="mk-section-title">
            <h5><i className="bi bi-activity" /> Device diagnostics</h5>
            <div className="d-flex align-items-center gap-3">
              <span className={`mk-status ${apiOk ? 'on' : 'off'}`}>API {apiOk ? 'connected' : 'unreachable'}</span>
              <Link to="/diagnostics" className="small">Full diagnostics</Link>
            </div>
          </div>
          <div className="mk-panel">
            {firstLoad ? (
              <div className="mk-skeleton" style={{ height: 160 }} />
            ) : devices.length === 0 ? (
              <EmptyState compact icon="bi-activity" title="Nothing to diagnose" text="Diagnostics appear once devices are added to this home." />
            ) : (
              <DiagnosticsTable devices={devices} limit={5} age={age} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
