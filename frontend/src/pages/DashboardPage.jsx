import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { listRoutes } from '../lib/api.js';
import { useAuth } from '../state/auth.jsx';
import '../styles/dashboard.css';

export default function DashboardPage() {
  const { token } = useAuth();
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await listRoutes(token);
        const items = res?.data?.routes || [];
        if (mounted) setRoutes(items);
      } catch (err) {
        if (mounted) setError(err.message || 'Failed to load routes');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [token]);

  const activeCount = useMemo(() => routes.filter((r) => r.is_active).length, [routes]);

  return (
    <div>
      <div className="page-title">
        <div>
          <h2>Student Dashboard</h2>
          <p className="muted">Browse available routes and track buses live.</p>
        </div>
        <div className="pill">{activeCount} active routes</div>
      </div>

      {loading ? <div className="card">Loading routes…</div> : null}
      {error ? <div className="card alert alert--error">{error}</div> : null}

      {!loading && !error ? (
        <div className="routes-grid">
          {routes.map((r) => (
            <div className="route-card" key={r.id}>
              <div className="route-card__top">
                <div className="route-code">{r.code}</div>
                <div className={`status ${r.is_active ? 'status--ok' : 'status--off'}`}>
                  {r.is_active ? 'Active' : 'Inactive'}
                </div>
              </div>
              <div className="route-name">{r.name}</div>
              <div className="route-meta muted">Route ID: {r.id}</div>
              <div className="route-actions">
                <Link className="btn btn--secondary" to={`/routes/${encodeURIComponent(r.id)}/buses`}>
                  View buses
                </Link>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

