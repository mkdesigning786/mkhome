import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useHomeAccess } from '../context/HomeAccessContext';
import { useLiveData } from '../context/LiveDataContext';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';

// Signed-in account details plus the user's role in each home (from the existing state API).
export default function Profile() {
  const { user, logout } = useAuth();
  const { homes } = useHomeAccess();
  const { snapshots } = useLiveData();
  const toast = useToast();
  const navigate = useNavigate();
  const initial = (user?.name || user?.email || '?').charAt(0).toUpperCase();

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      toast.error('Could not reach the server, signed out locally.');
    }
    navigate('/login', { replace: true });
  };

  return (
    <div>
      <PageHeader title="Profile" subtitle="Your account and access." />
      <div className="row g-3">
        <div className="col-lg-5">
          <div className="mk-panel text-center">
            <div className="mk-avatar mk-avatar-xl mx-auto mb-3">{initial}</div>
            <h4 className="mb-1">{user?.name || 'User'}</h4>
            <p className="text-secondary mb-2">{user?.email}</p>
            {user?.platform_role && <span className="mk-role">{String(user.platform_role).replace('_', ' ')}</span>}
            {user?.public_id && <div className="mt-3"><code>{user.public_id}</code></div>}
            <button type="button" className="btn btn-outline-danger mt-4 w-100" onClick={handleLogout}><i className="bi bi-box-arrow-right me-2" />Log out</button>
          </div>
        </div>
        <div className="col-lg-7">
          <div className="mk-panel">
            <h6 className="mk-panel-title"><i className="bi bi-houses" /> Home access</h6>
            {homes.length === 0 ? (
              <p className="text-secondary mb-0">You don't have access to any homes yet.</p>
            ) : (
              <ul className="mk-list">
                {homes.map((h) => {
                  const role = snapshots[h.public_id]?.data?.loggedInRole || h.role;
                  const control = snapshots[h.public_id]?.data?.permissions?.can_control;
                  return (
                    <li key={h.public_id}>
                      <div className="min-w-0"><strong className="d-block text-truncate">{h.name}</strong><code>{h.public_id}</code></div>
                      <div className="d-flex align-items-center gap-2 ms-auto">
                        {control !== undefined && <StatusBadge tone={control ? 'on' : ''} label={control ? 'Can control' : 'View only'} />}
                        {role && <span className="mk-role">{role}</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
