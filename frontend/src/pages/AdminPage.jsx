import React, { useEffect, useMemo, useState } from 'react';
import { adminCreateAssignment, adminOverview } from '../lib/api.js';
import { useAuth } from '../state/auth.jsx';
import '../styles/admin.css';

function googleMapsEmbedUrl(lat, lng) {
  const q = encodeURIComponent(`${lat},${lng}`);
  return `https://www.google.com/maps?q=${q}&z=14&output=embed`;
}

export default function AdminPage() {
  const { token } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [buses, setBuses] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [activeAssignments, setActiveAssignments] = useState([]);

  const [selectedBusId, setSelectedBusId] = useState('');

  const [busId, setBusId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [routeId, setRouteId] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminOverview(token);
      setBuses(res?.data?.buses || []);
      setRoutes(res?.data?.routes || []);
      setDrivers(res?.data?.drivers || []);
      setActiveAssignments(res?.data?.activeAssignments || []);
    } catch (err) {
      setError(err.message || 'Failed to load admin overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const selectedBus = useMemo(() => buses.find((b) => b.id === selectedBusId) || null, [buses, selectedBusId]);
  const mapUrl = useMemo(() => {
    const b = selectedBus || buses.find((x) => Number.isFinite(x.current_lat) && Number.isFinite(x.current_lng)) || null;
    if (!b || !Number.isFinite(b.current_lat) || !Number.isFinite(b.current_lng)) return '';
    return googleMapsEmbedUrl(b.current_lat, b.current_lng);
  }, [buses, selectedBus]);

  const activeBuses = useMemo(
    () => buses.filter((b) => b.is_active),
    [buses]
  );

  const onCreateAssignment = async (e) => {
    e.preventDefault();
    setSaveMsg('');
    setSaving(true);
    try {
      await adminCreateAssignment(token, { busId, driverId, routeId });
      setSaveMsg('Assignment created successfully.');
      setBusId('');
      setDriverId('');
      setRouteId('');
      await load();
    } catch (err) {
      setSaveMsg(err.message || 'Failed to create assignment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-title">
        <div>
          <h2>Admin / Transport Portal</h2>
          <p className="muted">Manage resources and monitor active buses.</p>
        </div>
        <button className="btn btn--ghost" onClick={load} disabled={loading}>
          Refresh
        </button>
      </div>

      {loading ? <div className="card">Loading overview…</div> : null}
      {error ? <div className="card alert alert--error">{error}</div> : null}

      <div className="admin-grid">
        <div className="card">
          <div className="card__title">Live monitoring</div>
          {mapUrl ? (
            <iframe className="map" title="Live map" src={mapUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          ) : (
            <div className="muted">No GPS data yet. Ask a driver to start a trip and push GPS.</div>
          )}

          <div className="bus-list">
            <div className="bus-list__title">Active buses</div>
            <div className="bus-list__grid">
              {activeBuses.map((b) => (
                <button
                  key={b.id}
                  className={`bus-pill ${selectedBusId === b.id ? 'is-selected' : ''}`}
                  onClick={() => setSelectedBusId(b.id)}
                  title={b.id}
                >
                  {b.bus_number}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card__title">Manage assignments</div>
          <form onSubmit={onCreateAssignment} className="assign-form">
            <label className="field">
              <span className="field__label">Bus</span>
              <select className="input" value={busId} onChange={(e) => setBusId(e.target.value)} required>
                <option value="" disabled>
                  Select bus
                </option>
                {buses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bus_number} ({b.plate_number || 'no-plate'})
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field__label">Driver</span>
              <select className="input" value={driverId} onChange={(e) => setDriverId(e.target.value)} required>
                <option value="" disabled>
                  Select driver
                </option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} ({d.email})
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field__label">Route</span>
              <select className="input" value={routeId} onChange={(e) => setRouteId(e.target.value)} required>
                <option value="" disabled>
                  Select route
                </option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.name}
                  </option>
                ))}
              </select>
            </label>

            <button className="btn btn--primary" disabled={saving}>
              {saving ? 'Assigning…' : 'Create assignment'}
            </button>

            {saveMsg ? <div className={`alert ${saveMsg.includes('successfully') ? '' : 'alert--error'}`}>{saveMsg}</div> : null}
          </form>

          <div className="section" style={{ marginTop: 14 }}>
            <div className="section__title">Active assignments</div>
            {activeAssignments.length ? (
              <div className="table">
                {activeAssignments.map((a) => (
                  <div key={a.id} className="row">
                    <div className="cell">
                      <div className="strong">{a.bus_number}</div>
                      <div className="muted small">{a.bus_id}</div>
                    </div>
                    <div className="cell">
                      <div className="strong">{a.driver_name}</div>
                      <div className="muted small">{a.driver_id}</div>
                    </div>
                    <div className="cell">
                      <div className="strong">
                        {a.route_code} — {a.route_name}
                      </div>
                      <div className="muted small">{a.route_id}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="muted">No active assignments yet.</div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card__title">Buses</div>
          <div className="mini-list">
            {buses.map((b) => (
              <div className="mini-item" key={b.id}>
                <div className="strong">{b.bus_number}</div>
                <div className="muted small">{b.id}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card__title">Drivers</div>
          <div className="mini-list">
            {drivers.map((d) => (
              <div className="mini-item" key={d.id}>
                <div className="strong">{d.full_name}</div>
                <div className="muted small">{d.email}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

