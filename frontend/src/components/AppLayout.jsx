import React from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../state/auth.jsx';
import '../styles/layout.css';

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar__left">
          <Link to="/dashboard" className="brand">
            <span className="brand__badge">VIT-AP</span>
            <span className="brand__text">Bus Tracking</span>
          </Link>
        </div>
        <div className="topbar__right">
          <div className="user-chip">
            <div className="user-chip__meta">
              <div className="user-chip__email">{user?.email || 'User'}</div>
              <div className="user-chip__role">{user?.role || ''}</div>
            </div>
          </div>
          <button className="btn btn--ghost" onClick={onLogout}>
            Logout
          </button>
        </div>
      </header>

      <div className="main">
        <aside className="sidebar">
          <nav className="nav">
            <NavLink to="/dashboard" className={({ isActive }) => `nav__item ${isActive ? 'is-active' : ''}`}>
              Routes
            </NavLink>
            {user?.role === 'driver' ? (
              <NavLink to="/driver" className={({ isActive }) => `nav__item ${isActive ? 'is-active' : ''}`}>
                Driver
              </NavLink>
            ) : null}
            {user?.role === 'admin' || user?.role === 'transport_dept' ? (
              <NavLink to="/admin" className={({ isActive }) => `nav__item ${isActive ? 'is-active' : ''}`}>
                Admin / Transport
              </NavLink>
            ) : null}
          </nav>
          <div className="sidebar__hint">
            Tip: students can pick a route and tap a bus card to track live.
          </div>
        </aside>

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

