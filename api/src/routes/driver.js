const express = require('express');
const { pool } = require('../config/db');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/assignment', authRequired, requireRole('driver'), async (req, res) => {
  const q = await pool.query(
    `SELECT
       ba.id AS assignment_id,
       ba.route_id,
       r.code AS route_code,
       r.name AS route_name,
       ba.bus_id,
       b.bus_number,
       b.plate_number,
       ba.driver_id,
       d.full_name AS driver_name
     FROM users u
     JOIN drivers d ON d.user_id = u.id
     JOIN bus_assignments ba ON ba.driver_id = d.id
     JOIN buses b ON b.id = ba.bus_id
     JOIN routes r ON r.id = ba.route_id
     WHERE u.id = $1
       AND u.is_active = TRUE
       AND d.is_active = TRUE
       AND ba.is_active = TRUE
       AND ba.assigned_to IS NULL
     LIMIT 1`,
    [req.user.id]
  );

  const assignment = q.rows[0] || null;
  return res.json({ ok: true, data: { assignment } });
});

module.exports = router;

