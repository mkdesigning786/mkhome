import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import { LiveDataProvider } from '../context/LiveDataContext';

const COLLAPSE_KEY = 'mk:sidebarCollapsed';
const readCollapsed = () => {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
};

// Shared shell for all private pages: sidebar + header + routed content.
export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const { pathname } = useLocation();

  // Close the mobile drawer after navigating, and on Escape.
  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const toggleCollapsed = () =>
    setCollapsed((c) => {
      try {
        window.localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      } catch {
        // ignore: preference just isn't remembered
      }
      return !c;
    });

  return (
    <LiveDataProvider>
      <div className={`mk-shell ${collapsed ? 'collapsed' : ''}`}>
        <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
        <div className="mk-main">
          <Header onMenuClick={() => setMenuOpen(true)} onCollapseClick={toggleCollapsed} collapsed={collapsed} />
          <main className="mk-content">
            <div className="mk-page" key={pathname}>
              <Outlet />
            </div>
          </main>
          <footer className="mk-footer">
            © {new Date().getFullYear()} <strong>MKHomeServes</strong> · Smart Home • Smart Life · Powered by MK Designing
          </footer>
        </div>
      </div>
    </LiveDataProvider>
  );
}
