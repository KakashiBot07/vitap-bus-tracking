import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getBusLocation } from '../lib/api.js';
import { useAuth } from '../state/auth.jsx';
import '../styles/track.css';

function formatTs(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

function googleMapsEmbedUrl(lat, lng) {
  const q = encodeURIComponent(`${lat},${lng}`);
  return `https://www.google.com/maps?q=${q}&z=16&output=embed`;
}

export default function TrackBusPage() {
  const { token } = useAuth();
  const { busId } = useParams();

  const [bus, setBus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const hasCoords = Number.isFinite(bus?.lat) && Number.isFinite(bus?.lng);
  const mapUrl = useMemo(() => (hasCoords ? googleMapsEmbedUrl(bus.lat, bus.lng) : ''), [hasCoords, bus]);

  useEffect(() => {
    let mounted = true;
    let timer = null;

    const load = async () => {
      setError('');
      try {
        const res = await getBusLocation(token, busId);
        const data = res?.data?.bus;
        if (mounted) setBus(data || null);
      } catch (err) {
        if (mounted) setError(err.message || 'Failed to load bus location');
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();
    timer = setInterval(load, 5000);

    return () => {
      mounted = false;
      if (timer) clearInterval(timer);
    };
  }, [token, busId]);

  return (
    <div>
      <div className="page-title">
        <div>
          <h2>Live Bus Tracking</h2>
          <p className="muted">
            Bus ID: <code>{busId}</code>
          </p>
        </div>
        <div className="page-actions">
          <Link to="/dashboard" className="btn btn--ghost">
            Back
          </Link>
        </div>
      </div>

      {loading ? <div className="card">Loading live location…</div> : null}
      {error ? <div className="card alert alert--error">{error}</div> : null}

      <div className="track-grid">
        <div className="card">
          <div className="card__title">Current location</div>
          <div className="kv">
            <div className="kv__row">
              <div className="kv__k">Latitude</div>
              <div className="kv__v">{hasCoords ? bus.lat.toFixed(6) : '—'}</div>
            </div>
            <div className="kv__row">
              <div className="kv__k">Longitude</div>
              <div className="kv__v">{hasCoords ? bus.lng.toFixed(6) : '—'}</div>
            </div>
            <div className="kv__row">
              <div className="kv__k">Speed</div>
              <div className="kv__v">{Number.isFinite(bus?.speedKph) ? `${bus.speedKph.toFixed(1)} km/h` : '—'}</div>
            </div>
            <div className="kv__row">
              <div className="kv__k">Heading</div>
              <div className="kv__v">{Number.isFinite(bus?.heading) ? `${bus.heading.toFixed(0)}°` : '—'}</div>
            </div>
            <div className="kv__row">
              <div className="kv__k">Last update</div>
              <div className="kv__v">{formatTs(bus?.timestamp)}</div>
            </div>
          </div>
        </div>

        <div className="card map-card">
          <div className="card__title">Map</div>
          {hasCoords ? (
            <iframe
              className="map"
              title="Google Maps"
              src={mapUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          ) : (
            <div className="muted">No coordinates yet. Ask the driver to push GPS.</div>
          )}
        </div>
      </div>
    </div>
  );
}

