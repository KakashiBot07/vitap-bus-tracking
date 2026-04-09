const express = require('express');
const { z } = require('zod');
const { pool } = require('../config/db');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();

const AssignmentSchema = z.object({
  busId: z.string().uuid(),
  driverId: z.string().uuid(),
  routeId: z.string().uuid()
});

router.get('/overview', authRequired, requireRole('admin', 'transport_dept'), async (req, res) => {
  const [busesQ, routesQ, driversQ, assignmentsQ] = await Promise.all([
    pool.query(
      `SELECT id, bus_number, plate_number, is_active, current_lat, current_lng, current_heading, current_speed_kph, last_gps_at
       FROM buses
       ORDER BY bus_number ASC`
    ),
    pool.query(`SELECT id, code, name, is_active FROM routes ORDER BY code ASC`),
    pool.query(
      `SELECT d.id, d.full_name, d.phone, d.license_number, d.is_active, u.email
       FROM drivers d
       JOIN users u ON u.id = d.user_id
       ORDER BY d.full_name ASC`
    ),
    pool.query(
      `SELECT
         ba.id,
         ba.bus_id,
         b.bus_number,
         ba.driver_id,
         d.full_name AS driver_name,
         ba.route_id,
         r.code AS route_code,
         r.name AS route_name,
         ba.assigned_from,
         ba.assigned_to,
         ba.is_active
       FROM bus_assignments ba
       JOIN buses b ON b.id = ba.bus_id
       JOIN drivers d ON d.id = ba.driver_id
       JOIN routes r ON r.id = ba.route_id
       WHERE ba.is_active = TRUE AND ba.assigned_to IS NULL
       ORDER BY ba.assigned_from DESC`
    )
  ]);

  return res.json({
    ok: true,
    data: {
      buses: busesQ.rows,
      routes: routesQ.rows,
      drivers: driversQ.rows,
      activeAssignments: assignmentsQ.rows
    }
  });
});

router.post('/assignments', authRequired, requireRole('admin', 'transport_dept'), async (req, res) => {
  const parsed = AssignmentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: { message: 'Invalid request', details: parsed.error.flatten() } });
  }
  const { busId, driverId, routeId } = parsed.data;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // deactivate any active assignment for bus or driver
    await client.query(
      `UPDATE bus_assignments
       SET is_active = FALSE,
           assigned_to = now()
       WHERE (bus_id = $1 OR driver_id = $2)
         AND is_active = TRUE
         AND assigned_to IS NULL`,
      [busId, driverId]
    );

    const ins = await client.query(
      `INSERT INTO bus_assignments (bus_id, driver_id, route_id, assigned_from, assigned_to, is_active)
       VALUES ($1,$2,$3, now(), NULL, TRUE)
       RETURNING id, bus_id, driver_id, route_id, assigned_from`,
      [busId, driverId, routeId]
    );

    await client.query('COMMIT');
    return res.json({ ok: true, data: { assignment: ins.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    return res.status(500).json({ ok: false, error: { message: 'Failed to create assignment', details: err.message } });
  } finally {
    client.release();
  }
});

module.exports = router;

