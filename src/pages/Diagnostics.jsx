import { Link } from 'react-router-dom';
import { useHomeAccess } from '../context/HomeAccessContext';
import { useLiveData } from '../context/LiveDataContext';
import useNow from '../hooks/useNow';
import { deviceHealth, formatAge, homeHealth } from '../utils/format';
import DiagnosticsTable from '../components/DiagnosticsTable';
import EmptyState from '../components/EmptyState';
import ErrorMessage from '../components/ErrorMessage';
import PageHeader from '../components/PageHeader';
import { SkeletonGrid } from '../components/Skeleton';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';

// Device diagnostics for the selected home, straight from the live device state API.
export default function Diagnostics() {
  const { homes, loading, selectedHome, selectHome } = useHomeAccess();
  const { snapshots, loading: liveLoading, refresh } = useLiveData();
  const now = useNow(5000);

  if (loading || (homes.length > 0 && liveLoading && !snapshots[selectedHome?.public_id]?.data)) return <SkeletonGrid count={4} h={112} />;

  if (!selectedHome) {
    return (
      <>
        <PageHeader title="Diagnostics" subtitle="Connectivity and health of your devices." />
        <EmptyState icon="bi-house-add" title="No homes yet" text="Create a home and add devices to see diagnostics."><Link to="/homes" className="btn btn-info">Go to homes</Link></EmptyState>
      </>
    );
  }

  const snap = snapshots[selectedHome.public_id];
  const data = snap?.data;
  const devices = data?.devices || [];
  const elapsed = snap?.at ? Math.floor((now - snap.at) / 1000) : 0;
  const age = (s) => (s == null ? null : s + elapsed);
  const apiOk = !!snap && !snap.error;
  const health = homeHealth(devices);
  const healthy = devices.filter((d) => deviceHealth(d).key === 'healthy').length;

  return (
    <div>
      <PageHeader title="Diagnostics" subtitle={`Connectivity and health of devices in ${selectedHome.name}.`}>
        {homes.length > 1 && (
          <select className="form-select" style={{ minWidth: 200 }} aria-label="Select home" value={selectedHome.public_id} onChange={(e) => selectHome(e.target.value)}>
            {homes.map((h) => <option key={h.public_id} value={h.public_id}>{h.name}</option>)}
          </select>
        )}
        <button type="button" className="btn btn-outline-info" onClick={() => refresh(selectedHome.public_id)}><i className="bi bi-arrow-clockwise me-2" />Refresh</button>
      </PageHeader>

      <ErrorMessage message={snap?.error && `${snap.error}${data ? ' Showing the last known status.' : ''}`} onRetry={() => refresh(selectedHome.public_id)} className="mb-3" />

      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-3"><StatCard tone={apiOk ? 'success' : 'danger'} live={apiOk} icon="bi-hdd-network" value={apiOk ? 'Connected' : 'Unreachable'} label="API connectivity" note={snap?.at ? `Updated ${formatAge(elapsed)}` : 'Not loaded'} /></div>
        <div className="col-6 col-xl-3"><StatCard tone="blue" icon="bi-heart-pulse" value={health.label} label="Home health" note={health.percent == null ? 'No devices' : `${health.percent}% devices online`} /></div>
        <div className="col-6 col-xl-3"><StatCard tone="success" icon="bi-check2-circle" value={`${healthy}/${devices.length}`} label="Healthy devices" /></div>
        <div className="col-6 col-xl-3"><StatCard tone={data?.summary.offlineDevices ? 'danger' : 'purple'} icon="bi-wifi-off" value={data?.summary.offlineDevices ?? 0} label="Offline devices" note={data?.summary.offlineDevices ? 'Needs attention' : 'All clear'} /></div>
      </div>

      <div className="mk-panel">
        <div className="mk-panel-head">
          <h6 className="mk-panel-title"><i className="bi bi-activity" /> Devices</h6>
          <StatusBadge tone={apiOk ? 'on' : 'off'} label={`API ${apiOk ? 'connected' : 'unreachable'}`} />
        </div>
        {devices.length === 0 ? (
          <EmptyState compact icon="bi-motherboard" title="No devices in this home" text="Add devices to a room to see their diagnostics." />
        ) : (
          <DiagnosticsTable devices={devices} age={age} />
        )}
      </div>
    </div>
  );
}
