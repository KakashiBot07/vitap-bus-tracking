const express = require('express');
const { pool } = require('../config/db');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authRequired, requireRole('student', 'admin', 'transport_dept', 'driver'), async (req, res) => {
  const q = await pool.query(
    `SELECT id, code, name, is_active, created_at, updated_at
     FROM routes
     WHERE is_active = TRUE
     ORDER BY code ASC`
  );
  return res.json({ ok: true, data: { routes: q.rows } });
});

router.get('/:id/buses', authRequired, requireRole('student', 'admin', 'transport_dept'), async (req, res) => {
  const routeId = req.params.id;
  const q = await pool.query(
    `SELECT
       b.id AS bus_id,
       b.bus_number,
       b.current_lat,
       b.current_lng,
       b.current_heading,
       b.current_speed_kph,
       b.last_gps_at,
       ba.driver_id
     FROM bus_assignments ba
     JOIN buses b ON b.id = ba.bus_id
     WHERE ba.route_id = $1
       AND ba.is_active = TRUE
       AND ba.assigned_to IS NULL
       AND b.is_active = TRUE
     ORDER BY b.bus_number ASC`,
    [routeId]
  );
  return res.json({ ok: true, data: { routeId, buses: q.rows } });
});

module.exports = router;

