import { useState } from 'react';

const KEY = 'mk:theme';
const META = { dark: '#050b18', light: '#eef3fb' };

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META[theme]);
}

// Dark/light switch. Initial value is set by the inline script in index.html (saved choice, else system preference).
export default function ThemeToggle({ className = '' }) {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'dark');
  const next = theme === 'dark' ? 'light' : 'dark';

  const toggle = () => {
    applyTheme(next);
    setTheme(next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // preference simply isn't remembered
    }
  };

  return (
    <button type="button" className={`mk-icon-btn mk-theme-toggle ${className}`} onClick={toggle} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
      <i className={`bi ${theme === 'dark' ? 'bi-sun' : 'bi-moon-stars'}`} />
    </button>
  );
}
