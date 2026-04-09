const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { pool } = require('../config/db');
const { authRequired, requireRole } = require('../middleware/auth');
const { haversineKm } = require('../utils/geo');
const { broadcastGpsUpdate } = require('../socket');

const router = express.Router();

const GpsSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().min(0).max(359.999).optional(),
  speedKph: z.number().min(0).max(200).optional(),
  accuracyM: z.number().min(0).max(500).optional(),
  loggedAt: z.string().datetime().optional()
});

const gpsLimiter = rateLimit({
  windowMs: 10_000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || req.ip
});

async function getActiveAssignmentByDriverUserId(userId) {
  const q = await pool.query(
    `SELECT
       ba.id AS assignment_id,
       ba.bus_id,
       ba.route_id,
       d.id AS driver_id,
       u.id AS user_id
     FROM users u
     JOIN drivers d ON d.user_id = u.id
     JOIN bus_assignments ba ON ba.driver_id = d.id
     WHERE u.id = $1
       AND u.is_active = TRUE
       AND d.is_active = TRUE
       AND ba.is_active = TRUE
       AND ba.assigned_to IS NULL
     LIMIT 1`,
    [userId]
  );
  return q.rows[0] || null;
}

router.post(
  '/location',
  authRequired,
  requireRole('driver'),
  gpsLimiter,
  async (req, res) => {
    const parsed = GpsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: { message: 'Invalid GPS payload', details: parsed.error.flatten() } });
    }

    const assignment = await getActiveAssignmentByDriverUserId(req.user.id);
    if (!assignment) {
      return res.status(403).json({ ok: false, error: { message: 'No active bus assignment for this driver' } });
    }

    const { lat, lng, heading, speedKph, accuracyM, loggedAt } = parsed.data;
    const loggedAtTs = loggedAt ? new Date(loggedAt) : new Date();

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      await client.query(
        `INSERT INTO gps_logs (bus_id, driver_id, route_id, lat, lng, heading, speed_kph, accuracy_m, logged_at, received_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, now())`,
        [
          assignment.bus_id,
          assignment.driver_id,
          assignment.route_id,
          lat,
          lng,
          heading ?? null,
          speedKph ?? null,
          accuracyM ?? null,
          loggedAtTs
        ]
      );

      const updatedBus = await client.query(
        `UPDATE buses
         SET current_lat = $2,
             current_lng = $3,
             current_heading = $4,
             current_speed_kph = $5,
             last_gps_at = $6
         WHERE id = $1
         RETURNING id, bus_number, current_lat, current_lng, current_heading, current_speed_kph, last_gps_at`,
        [assignment.bus_id, lat, lng, heading ?? null, speedKph ?? null, loggedAtTs]
      );

      await client.query('COMMIT');

      const bus = updatedBus.rows[0];
      const payload = {
        busId: bus.id,
        routeId: assignment.route_id,
        lat: bus.current_lat,
        lng: bus.current_lng,
        heading: bus.current_heading,
        speedKph: bus.current_speed_kph,
        timestamp: bus.last_gps_at
      };

      broadcastGpsUpdate(payload);

      return res.json({ ok: true, data: { bus: payload } });
    } catch (err) {
      await client.query('ROLLBACK');
      return res.status(500).json({ ok: false, error: { message: 'Failed to record GPS', details: err.message } });
    } finally {
      client.release();
    }
  }
);

router.get('/:id/location', authRequired, requireRole('student', 'admin', 'transport_dept'), async (req, res) => {
  const busId = req.params.id;
  const q = await pool.query(
    `SELECT id, bus_number, current_lat, current_lng, current_heading, current_speed_kph, last_gps_at
     FROM buses
     WHERE id = $1`,
    [busId]
  );
  const bus = q.rows[0];
  if (!bus) return res.status(404).json({ ok: false, error: { message: 'Bus not found' } });

  return res.json({
    ok: true,
    data: {
      bus: {
        busId: bus.id,
        busNumber: bus.bus_number,
        lat: bus.current_lat,
        lng: bus.current_lng,
        heading: bus.current_heading,
        speedKph: bus.current_speed_kph,
        timestamp: bus.last_gps_at
      }
    }
  });
});

router.get('/:id/eta/:stop_id', authRequired, requireRole('student'), async (req, res) => {
  const busId = req.params.id;
  const stopId = req.params.stop_id;

  const busQ = await pool.query(
    `SELECT id, current_lat, current_lng, current_speed_kph, last_gps_at
     FROM buses
     WHERE id = $1`,
    [busId]
  );
  const bus = busQ.rows[0];
  if (!bus) return res.status(404).json({ ok: false, error: { message: 'Bus not found' } });
  if (bus.current_lat === null || bus.current_lng === null) {
    return res.status(409).json({ ok: false, error: { message: 'Bus location not available yet' } });
  }

  const stopQ = await pool.query(`SELECT id, name, lat, lng, route_id FROM stops WHERE id = $1`, [stopId]);
  const stop = stopQ.rows[0];
  if (!stop) return res.status(404).json({ ok: false, error: { message: 'Stop not found' } });

  const assignmentQ = await pool.query(
    `SELECT route_id
     FROM bus_assignments
     WHERE bus_id = $1 AND is_active = TRUE AND assigned_to IS NULL
     LIMIT 1`,
    [busId]
  );
  const asg = assignmentQ.rows[0];
  if (!asg) return res.status(409).json({ ok: false, error: { message: 'Bus has no active route assignment' } });
  if (asg.route_id !== stop.route_id) {
    return res.status(400).json({ ok: false, error: { message: 'Stop is not on the active route for this bus' } });
  }

  const distanceKm = haversineKm(bus.current_lat, bus.current_lng, stop.lat, stop.lng);
  const speed = bus.current_speed_kph && bus.current_speed_kph > 5 ? bus.current_speed_kph : 25;
  const etaMinutes = Math.max(1, Math.round((distanceKm / speed) * 60));

  return res.json({
    ok: true,
    data: {
      busId,
      stopId,
      distanceKm: Number(distanceKm.toFixed(3)),
      assumedSpeedKph: speed,
      etaMinutes,
      busTimestamp: bus.last_gps_at
    }
  });
});

module.exports = router;

