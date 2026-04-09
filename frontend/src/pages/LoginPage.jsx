import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { login } from '../lib/api.js';
import { useAuth } from '../state/auth.jsx';
import '../styles/auth.css';

function normalizeEmail(v) {
  return String(v || '').trim().toLowerCase();
}

export default function LoginPage() {
  const navigate = useNavigate();
  const { token, setToken } = useAuth();

  const [email, setEmail] = useState('student1@vitap.edu.in');
  const [password, setPassword] = useState('Student@12345');
  const [roleHint, setRoleHint] = useState('student');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isLoggedIn = useMemo(() => Boolean(token), [token]);

  React.useEffect(() => {
    if (isLoggedIn) navigate('/dashboard', { replace: true });
  }, [isLoggedIn, navigate]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await login(normalizeEmail(email), password);
      const accessToken = res?.data?.accessToken;
      const user = res?.data?.user;
      if (!accessToken) throw new Error('Login response missing accessToken');
      setToken(accessToken, user || null);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const setPreset = (presetRole) => {
    setRoleHint(presetRole);
    if (presetRole === 'student') {
      setEmail('student1@vitap.edu.in');
      setPassword('Student@12345');
    } else if (presetRole === 'driver') {
      setEmail('driver1@vitap.edu.in');
      setPassword('Driver@12345');
    } else {
      setEmail('transport@vitap.edu.in');
      setPassword('Transport@12345');
    }
  };

  return (
    <div className="auth">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-brand__badge">VIT-AP</div>
          <div className="auth-brand__title">Bus Tracking System</div>
          <div className="auth-brand__subtitle">Login to view routes and track buses live</div>
        </div>

        <form onSubmit={onSubmit} className="form">
          <div className="role-preset">
            <button
              type="button"
              className={`btn btn--ghost ${roleHint === 'student' ? 'is-selected' : ''}`}
              onClick={() => setPreset('student')}
            >
              Student
            </button>
            <button
              type="button"
              className={`btn btn--ghost ${roleHint === 'driver' ? 'is-selected' : ''}`}
              onClick={() => setPreset('driver')}
            >
              Driver
            </button>
            <button
              type="button"
              className={`btn btn--ghost ${roleHint === 'transport' ? 'is-selected' : ''}`}
              onClick={() => setPreset('transport')}
            >
              Admin/Transport
            </button>
          </div>

          <label className="field">
            <span className="field__label">Email</span>
            <input
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              placeholder="student@vitap.edu.in"
              autoComplete="username"
              required
            />
          </label>

          <label className="field">
            <span className="field__label">Password</span>
            <input
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </label>

          {error ? <div className="alert alert--error">{error}</div> : null}

          <button className="btn btn--primary" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>

          <div className="auth-footnote">
            Seeded test user defaults are prefilled. You can replace them with your own seeded credentials.
          </div>
        </form>
      </div>
    </div>
  );
}

