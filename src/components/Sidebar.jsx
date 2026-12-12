import { Link, useLocation, useNavigate } from 'react-router-dom';
import Logo from './Logo';
import { useAuth } from '../context/AuthContext';
import { useHomeAccess } from '../context/HomeAccessContext';
import { useLiveData } from '../context/LiveDataContext';
import { useToast } from '../context/ToastContext';
import { useDisplayRole } from './Header';

export default function Sidebar({ open, onClose }) {
  const { user, logout } = useAuth();
  const { homes, selectedHome, selectHome } = useHomeAccess();
  const { alerts } = useLiveData();
  const role = useDisplayRole();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  const hid = selectedHome?.public_id;
  const tab = new URLSearchParams(search).get('tab');
  const canManageUsers = ['owner', 'admin'].includes(String(role).toLowerCase());
  const urgent = alerts.filter((a) => a.tone !== 'info').length;

  // Existing routes are preserved; Rooms / Devices / Users open the matching tab of Home Details.
  const items = [
    { to: '/dashboard', icon: 'bi-speedometer2', label: 'Dashboard', active: pathname === '/dashboard' },
    { to: '/homes', icon: 'bi-houses', label: 'My Homes', active: pathname === '/homes' },
    hid && { to: `/homes/${hid}?tab=rooms`, icon: 'bi-door-open', label: 'Rooms', active: pathname === `/homes/${hid}` && tab === 'rooms' },
    hid && { to: `/homes/${hid}?tab=devices`, icon: 'bi-motherboard', label: 'Devices', active: pathname === `/homes/${hid}` && tab === 'devices' },
    hid && { to: `/homes/${hid}/control`, icon: 'bi-sliders2-vertical', label: 'Remote Control', active: pathname.endsWith('/control') },
    { to: '/diagnostics', icon: 'bi-activity', label: 'Diagnostics', active: pathname === '/diagnostics' },
    hid && canManageUsers && { to: `/homes/${hid}?tab=users`, icon: 'bi-people', label: 'Users', active: pathname === `/homes/${hid}` && tab === 'users' },
    { to: '/notifications', icon: 'bi-bell', label: 'Notifications', active: pathname === '/notifications', badge: urgent },
    { to: '/profile', icon: 'bi-person-gear', label: 'Profile', active: pathname === '/profile' },
  ].filter(Boolean);

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // Session is cleared locally even if the API call fails.
      toast.error('Could not reach the server, signed out locally.');
    }
    navigate('/login', { replace: true });
  };

  const initial = (user?.name || user?.email || '?').charAt(0).toUpperCase();

  return (
    <>
      {open && <div className="mk-backdrop" onClick={onClose} />}
      <aside className={`mk-sidebar ${open ? 'open' : ''}`} aria-label="Main navigation">
        <div className="mk-sidebar-top">
          <Logo />
          <button type="button" className="mk-icon-btn d-lg-none" onClick={onClose} aria-label="Close menu">
            <i className="bi bi-x-lg" />
          </button>
        </div>

        {homes.length > 1 && (
          <div className="mk-home-switch">
            <label htmlFor="mk-home-select">Active home</label>
            <select id="mk-home-select" className="form-select" value={hid || ''} onChange={(e) => selectHome(e.target.value)}>
              {homes.map((h) => <option key={h.public_id} value={h.public_id}>{h.name}</option>)}
            </select>
          </div>
        )}

        <nav className="mk-nav">
          <div className="mk-nav-label">Menu</div>
          {items.map((item) => (
            <Link key={item.label} to={item.to} onClick={onClose} title={item.label} aria-current={item.active ? 'page' : undefined} className={`mk-nav-link ${item.active ? 'active' : ''}`}>
              <i className={`bi ${item.icon}`} />
              <span>{item.label}</span>
              {item.badge > 0 && <b className="mk-nav-badge">{item.badge > 9 ? '9+' : item.badge}</b>}
            </Link>
          ))}
          <button type="button" className="mk-nav-link logout mt-auto border-0 bg-transparent w-100 text-start" onClick={handleLogout} title="Logout">
            <i className="bi bi-box-arrow-right" />
            <span>Logout</span>
          </button>
        </nav>

        <div className="mk-profile">
          <div className="mk-avatar">{initial}</div>
          <div className="mk-profile-info">
            <strong>{user?.name || 'User'}</strong>
            <span>{user?.email}</span>
            <span className="text-capitalize" style={{ color: 'var(--accent-cyan)' }}>{String(role).replace('_', ' ')}</span>
          </div>
        </div>
        <p className="mk-powered-by">Powered by MK Designing</p>
      </aside>
    </>
  );
}
