import React, { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { getDriverAssignment, pushGps } from '../lib/api.js';
import { useAuth } from '../state/auth.jsx';
import '../styles/driver.css';

const SOCKET_URL = 'http://localhost:4000';

export default function DriverPage() {
  const { token, user } = useAuth();

  const [assignment, setAssignment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [tripActive, setTripActive] = useState(false);
  const [socketStatus, setSocketStatus] = useState('disconnected');
  const [geoStatus, setGeoStatus] = useState('idle');
  const [lastGps, setLastGps] = useState(null);
  const [sendCount, setSendCount] = useState(0);
  const [lastSendError, setLastSendError] = useState('');

  const socketRef = useRef(null);
  const watchIdRef = useRef(null);
  const latestPosRef = useRef(null);
  const sendTimerRef = useRef(null);

  const routeId = assignment?.route_id || null;

  const canGeo = useMemo(() => typeof navigator !== 'undefined' && 'geolocation' in navigator, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await getDriverAssignment(token);
        if (!mounted) return;
        setAssignment(res?.data?.assignment || null);
      } catch (err) {
        if (mounted) setError(err.message || 'Failed to load assignment');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [token]);

  useEffect(() => {
    const s = io(SOCKET_URL, {
      autoConnect: true,
      transports: ['websocket'],
      auth: { token }
    });
    socketRef.current = s;

    const onConnect = () => setSocketStatus('connected');
    const onDisconnect = () => setSocketStatus('disconnected');
    const onConnectError = () => setSocketStatus('disconnected');

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('connect_error', onConnectError);

    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('connect_error', onConnectError);
      s.disconnect();
      socketRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    if (!routeId) return;
    const s = socketRef.current;
    if (!s) return;
    s.emit('subscribe:route', { routeId });
    return () => {
      s.emit('unsubscribe:route', { routeId });
    };
  }, [routeId]);

  const stopTrip = () => {
    setTripActive(false);
    setGeoStatus('idle');
    latestPosRef.current = null;

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (sendTimerRef.current) {
      clearInterval(sendTimerRef.current);
      sendTimerRef.current = null;
    }
  };

  const startTrip = async () => {
    setLastSendError('');
    if (!canGeo) {
      setLastSendError('Geolocation is not supported in this browser.');
      return;
    }
    if (!assignment) {
      setLastSendError('No active assignment found.');
      return;
    }

    setTripActive(true);
    setGeoStatus('requesting');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        latestPosRef.current = pos;
        setGeoStatus('tracking');
        setLastGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: pos.coords.accuracy,
          speedKph: Number.isFinite(pos.coords.speed) && pos.coords.speed !== null ? pos.coords.speed * 3.6 : null,
          heading: Number.isFinite(pos.coords.heading) && pos.coords.heading !== null ? pos.coords.heading : null,
          ts: new Date(pos.timestamp).toISOString()
        });
      },
      (err) => {
        setGeoStatus('error');
        setLastSendError(err.message || 'Failed to read GPS');
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
    );

    sendTimerRef.current = setInterval(async () => {
      const pos = latestPosRef.current;
      if (!pos) return;
      try {
        setLastSendError('');
        const payload = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: pos.coords.accuracy,
          speedKph: Number.isFinite(pos.coords.speed) && pos.coords.speed !== null ? pos.coords.speed * 3.6 : undefined,
          heading: Number.isFinite(pos.coords.heading) && pos.coords.heading !== null ? pos.coords.heading : undefined,
          loggedAt: new Date(pos.timestamp).toISOString()
        };
        await pushGps(token, payload);
        setSendCount((c) => c + 1);
      } catch (err) {
        setLastSendError(err.message || 'Failed to send GPS');
      }
    }, 5000);
  };

  useEffect(() => {
    return () => stopTrip();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <div className="page-title">
        <div>
          <h2>Driver Portal</h2>
          <p className="muted">Auto-sends GPS every 5 seconds while trip is active.</p>
        </div>
        <div className={`pill ${socketStatus === 'connected' ? 'pill--ok' : 'pill--off'}`}>
          Socket: {socketStatus}
        </div>
      </div>

      {loading ? <div className="card">Loading assignment…</div> : null}
      {error ? <div className="card alert alert--error">{error}</div> : null}

      <div className="driver-grid">
        <div className="card">
          <div className="card__title">Assigned details</div>
          {assignment ? (
            <div className="kv">
              <div className="kv__row">
                <div className="kv__k">Driver</div>
                <div className="kv__v">{assignment.driver_name || user?.email}</div>
              </div>
              <div className="kv__row">
                <div className="kv__k">Bus</div>
                <div className="kv__v">{assignment.bus_number}</div>
              </div>
              <div className="kv__row">
                <div className="kv__k">Route</div>
                <div className="kv__v">
                  {assignment.route_code} — {assignment.route_name}
                </div>
              </div>
              <div className="kv__row">
                <div className="kv__k">Trip</div>
                <div className="kv__v">{tripActive ? 'Active' : 'Stopped'}</div>
              </div>
            </div>
          ) : (
            <div className="muted">No active assignment. Ask transport department to assign you.</div>
          )}

          <div className="driver-actions">
            {!tripActive ? (
              <button className="btn btn--primary" onClick={startTrip} disabled={!assignment}>
                Start trip
              </button>
            ) : (
              <button className="btn btn--secondary" onClick={stopTrip}>
                Stop trip
              </button>
            )}
          </div>

          <div className="muted" style={{ marginTop: 10 }}>
            Geolocation: <b>{geoStatus}</b> • Updates sent: <b>{sendCount}</b>
          </div>
          {lastSendError ? <div className="alert alert--error" style={{ marginTop: 10 }}>{lastSendError}</div> : null}
        </div>

        <div className="card">
          <div className="card__title">Latest GPS (device)</div>
          {lastGps ? (
            <div className="kv">
              <div className="kv__row">
                <div className="kv__k">Latitude</div>
                <div className="kv__v">{lastGps.lat.toFixed(6)}</div>
              </div>
              <div className="kv__row">
                <div className="kv__k">Longitude</div>
                <div className="kv__v">{lastGps.lng.toFixed(6)}</div>
              </div>
              <div className="kv__row">
                <div className="kv__k">Accuracy</div>
                <div className="kv__v">{Math.round(lastGps.accuracyM)} m</div>
              </div>
              <div className="kv__row">
                <div className="kv__k">Speed</div>
                <div className="kv__v">{lastGps.speedKph ? `${lastGps.speedKph.toFixed(1)} km/h` : '—'}</div>
              </div>
              <div className="kv__row">
                <div className="kv__k">Timestamp</div>
                <div className="kv__v">{new Date(lastGps.ts).toLocaleString()}</div>
              </div>
            </div>
          ) : (
            <div className="muted">Start trip to begin tracking.</div>
          )}
        </div>
      </div>
    </div>
  );
}

