import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useHomeAccess } from '../context/HomeAccessContext';
import { useLiveData } from '../context/LiveDataContext';
import GlobalSearch from './GlobalSearch';
import NotificationsMenu from './NotificationsMenu';
import Clock from './Clock';
import ThemeToggle from './ThemeToggle';

// Role shown in the header: the user's role in the selected home, else their platform role.
export function useDisplayRole() {
  const { user } = useAuth();
  const { selectedHome } = useHomeAccess();
  const { snapshots } = useLiveData();
  const homeRole = selectedHome ? snapshots[selectedHome.public_id]?.data?.loggedInRole : null;
  return homeRole || user?.platform_role || user?.role || 'user';
}

export default function Header({ onMenuClick, onCollapseClick, collapsed }) {
  const { user } = useAuth();
  const role = useDisplayRole();
  const initial = (user?.name || user?.email || '?').charAt(0).toUpperCase();

  return (
    <header className="mk-header">
      <button type="button" className="mk-icon-btn d-lg-none" onClick={onMenuClick} aria-label="Open menu">
        <i className="bi bi-list" />
      </button>
      <button type="button" className="mk-icon-btn d-none d-lg-inline-flex" onClick={onCollapseClick} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-pressed={collapsed}>
        <i className={`bi ${collapsed ? 'bi-layout-sidebar-inset' : 'bi-layout-sidebar'}`} />
      </button>
      <GlobalSearch />
      <div className="mk-header-spacer" />
      <Clock />
      <ThemeToggle />
      <NotificationsMenu />
      <Link to="/profile" className="mk-header-user" aria-label="Open profile">
        <div className="mk-avatar">{initial}</div>
        <div className="mk-header-user-info">
          <strong>{user?.name || 'User'}</strong>
          <span>{String(role).replace('_', ' ')}</span>
        </div>
      </Link>
    </header>
  );
}
