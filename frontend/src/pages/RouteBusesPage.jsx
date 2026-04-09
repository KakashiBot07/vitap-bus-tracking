import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { listRouteBuses, listRoutes } from '../lib/api.js';
import { useAuth } from '../state/auth.jsx';
import '../styles/routeBuses.css';

function formatTs(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

export default function RouteBusesPage() {
  const { token } = useAuth();
  const { routeId } = useParams();

  const [route, setRoute] = useState(null);
  const [buses, setBuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const [routesRes, busesRes] = await Promise.all([listRoutes(token), listRouteBuses(token, routeId)]);
        const r = (routesRes?.data?.routes || []).find((x) => x.id === routeId) || null;
        const items = busesRes?.data?.buses || [];
        if (!mounted) return;
        setRoute(r);
        setBuses(items);
      } catch (err) {
        if (mounted) setError(err.message || 'Failed to load buses');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [token, routeId]);

  const activeCount = useMemo(() => buses.length, [buses]);

  return (
    <div>
      <div className="page-title">
        <div>
          <h2>Route Buses</h2>
          <p className="muted">
            {route ? (
              <>
                <span className="pill" style={{ marginRight: 10 }}>
                  {route.code}
                </span>
                {route.name}
              </>
            ) : (
              <>Route ID: <code>{routeId}</code></>
            )}
          </p>
        </div>
        <div className="pill">{activeCount} buses</div>
      </div>

      {loading ? <div className="card">Loading buses…</div> : null}
      {error ? <div className="card alert alert--error">{error}</div> : null}

      {!loading && !error ? (
        buses.length ? (
          <div className="buses-grid">
            {buses.map((b) => (
              <Link key={b.bus_id} to={`/track/${encodeURIComponent(b.bus_id)}`} className="bus-card">
                <div className="bus-card__top">
                  <div className="bus-number">{b.bus_number}</div>
                  <div className="bus-chip">Tap to track</div>
                </div>
                <div className="bus-meta muted">Bus ID: {b.bus_id}</div>
                <div className="bus-stats">
                  <div className="bus-stat">
                    <div className="bus-stat__k">Last GPS</div>
                    <div className="bus-stat__v">{formatTs(b.last_gps_at)}</div>
                  </div>
                  <div className="bus-stat">
                    <div className="bus-stat__k">Speed</div>
                    <div className="bus-stat__v">
                      {Number.isFinite(b.current_speed_kph) ? `${Number(b.current_speed_kph).toFixed(1)} km/h` : '—'}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="card muted">No active buses assigned to this route yet.</div>
        )
      ) : null}

      <div style={{ marginTop: 12 }}>
        <Link className="btn btn--ghost" to="/dashboard">
          Back to routes
        </Link>
      </div>
    </div>
  );
}

