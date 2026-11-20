import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useHomeAccess } from '../context/HomeAccessContext';
import Loading from '../components/Loading';
import ErrorMessage from '../components/ErrorMessage';

export default function Dashboard() {
  const { user } = useAuth();
  const { homes, loading, error, reloadHomes: load } = useHomeAccess();

  if (loading) return <Loading label="Loading dashboard…" />;

  return (
    <div>
      <div className="mk-page-head">
        <div>
          <h2>Hello, {user?.name || 'there'} 👋</h2>
          <p className="text-secondary mb-0">Your MK Designing smart home control center.</p>
        </div>
        <Link to="/homes" className="btn btn-info">
          <i className="bi bi-houses me-2" />
          Manage homes
        </Link>
      </div>

      <ErrorMessage message={error} onRetry={load} className="mb-3" />

      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="mk-stat">
            <i className="bi bi-houses" />
            <div><strong>{homes.length}</strong><span>Homes</span></div>
          </div>
        </div>
      </div>

      <h5 className="mb-3">Your homes</h5>
      {homes.length === 0 && !error ? (
        <div className="mk-empty">
          <i className="bi bi-house-add" />
          <p>You don't have any homes yet.</p>
          <Link to="/homes" className="btn btn-outline-info">Create your first home</Link>
        </div>
      ) : (
        <div className="row g-3">
          {homes.map((h) => (
            <div className="col-md-6 col-xl-4" key={h.public_id}>
              <Link to={`/homes/${h.public_id}`} className="mk-home-card mk-home-link">
                <div className="mk-home-icon"><i className="bi bi-house-heart" /></div>
                <div>
                  <h6 className="mb-1">{h.name}</h6>
                  <code>{h.public_id}</code>
                </div>
                <i className="bi bi-chevron-right ms-auto" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
