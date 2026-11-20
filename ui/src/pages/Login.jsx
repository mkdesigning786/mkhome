import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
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
      <form className="mk-login-card" onSubmit={handleSubmit}>
        <div className="text-center mb-4">
          <Logo size={56} />
          <h1 className="mk-login-title">Welcome back</h1>
          <p className="text-secondary mb-0">Sign in to manage your smart homes</p>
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
        <p className="text-center text-secondary small mt-4 mb-0">© MK Designing · iot.mkdesigning.in</p>
      </form>
    </div>
  );
}
