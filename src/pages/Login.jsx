import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ThemeToggle from '../components/ThemeToggle';
import Logo from '../components/Logo';
import ErrorMessage from '../components/ErrorMessage';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(email.trim(), password);
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to sign in.');
      setBusy(false);
    }
  };

  return (
    <div className="mk-login-wrap">
      <ThemeToggle className="mk-login-theme" />
      <div className="mk-login-grid">
        <aside className="mk-login-hero">
          <Logo size={52} />
          <div>
            <h2>Smart Home <br />• Smart Life</h2>
            <p>One secure control center for every home, room and device you manage.</p>
          </div>
          <ul className="mk-login-points">
            <li><i className="bi bi-lightning-charge" /> Real-time device control</li>
            <li><i className="bi bi-shield-check" /> Role-based access for every home</li>
            <li><i className="bi bi-activity" /> Live diagnostics and activity</li>
          </ul>
        </aside>
      <form className="mk-login-card" onSubmit={handleSubmit}>
        <div className="mb-4">
          <div className="mk-login-mobile-logo mb-4"><Logo size={48} /></div>
          <h1 className="mk-login-title">Welcome Back</h1>
          <p className="text-secondary mb-0">Your Smart Home is just a tap away.</p>
        </div>

        <ErrorMessage message={error} className="mb-3" />

        <div className="mb-3">
          <label htmlFor="email" className="form-label">Email</label>
          <div className="input-group">
            <span className="input-group-text"><i className="bi bi-envelope" /></span>
            <input
              id="email"
              type="email"
              className="form-control"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
          </div>
        </div>

        <div className="mb-4">
          <label htmlFor="password" className="form-label">Password</label>
          <div className="input-group">
            <span className="input-group-text"><i className="bi bi-lock" /></span>
            <input
              id="password"
              type="password"
              className="form-control"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
            />
          </div>
        </div>

        <button type="submit" className="btn btn-info w-100 py-2" disabled={busy}>
          {busy && <span className="spinner-border spinner-border-sm me-2" />}
          Sign in
        </button>
        <p className="text-center mk-powered mt-4 mb-0">MKHomeServes · Powered by MK Designing</p>
      </form>
      </div>
    </div>
  );
}
