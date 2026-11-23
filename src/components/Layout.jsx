import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';

// Shared shell for all private pages: sidebar + header + routed content.
export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="mk-shell">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="mk-main">
        <Header onMenuClick={() => setMenuOpen(true)} />
        <main className="mk-content">
          <Outlet />
        </main>
        <footer className="mk-footer">© {new Date().getFullYear()} MK Designing · IoT Smart Home</footer>
      </div>
    </div>
  );
}
