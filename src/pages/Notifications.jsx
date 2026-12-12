import { Link } from 'react-router-dom';
import { useLiveData } from '../context/LiveDataContext';
import { formatAge } from '../utils/format';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Skeleton from '../components/Skeleton';

// Alerts derived from real device connectivity and command results. The backend has no stored notification feed.
export default function Notifications() {
  const { alerts, loading, refresh } = useLiveData();

  return (
    <div>
      <PageHeader title="Notifications" subtitle="Offline devices and failed commands across your homes.">
        <button type="button" className="btn btn-outline-info" onClick={() => refresh()}><i className="bi bi-arrow-clockwise me-2" />Refresh</button>
      </PageHeader>
      <div className="mk-panel p-0 overflow-hidden">
        {loading && alerts.length === 0 ? (
          <div className="p-3"><Skeleton h={64} /></div>
        ) : alerts.length === 0 ? (
          <EmptyState icon="bi-check2-circle" title="All clear" text="No offline devices or failed commands right now." />
        ) : (
          alerts.map((a) => (
            <Link key={a.id} to={a.to} className={`mk-alert ${a.tone}`}>
              <i className={`bi ${a.icon}`} />
              <div className="min-w-0 flex-grow-1">
                <strong>{a.title}</strong>
                <small>{a.text}{a.ageSeconds != null ? ` · ${formatAge(a.ageSeconds)}` : ''}</small>
              </div>
              <i className="bi bi-chevron-right ms-auto align-self-center text-secondary" style={{ background: 'none', width: 'auto' }} />
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
