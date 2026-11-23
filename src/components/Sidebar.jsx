import { NavLink, useNavigate } from 'react-router-dom';
import Logo from './Logo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const NAV_ITEMS = [
  { to: '/dashboard', icon: 'bi-speedometer2', label: 'Dashboard' },
  { to: '/homes', icon: 'bi-houses', label: 'Homes' },
];

export default function Sidebar({ open, onClose }) {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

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
      <aside className={`mk-sidebar ${open ? 'open' : ''}`}>
        <div className="mk-sidebar-top">
          <Logo />
          <button type="button" className="mk-icon-btn d-lg-none" onClick={onClose} aria-label="Close menu">
            <i className="bi bi-x-lg" />
          </button>
        </div>

        <nav className="mk-nav">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onClose}
              className={({ isActive }) => `mk-nav-link ${isActive ? 'active' : ''}`}
            >
              <i className={`bi ${item.icon}`} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mk-profile">
          <div className="mk-avatar">{initial}</div>
          <div className="mk-profile-info">
            <strong>{user?.name || 'User'}</strong>
            <span>{user?.email}</span>
          </div>
          <button type="button" className="mk-icon-btn" onClick={handleLogout} title="Log out" aria-label="Log out">
            <i className="bi bi-box-arrow-right" />
          </button>
        </div>
      </aside>
    </>
  );
}
