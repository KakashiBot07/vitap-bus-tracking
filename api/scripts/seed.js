require('dotenv').config();

const bcrypt = require('bcryptjs');
const { pool } = require('../src/config/db');

function mustEnv(name, fallback) {
  const v = process.env[name] ?? fallback;
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
}

async function upsertUser({ email, password, role }) {
  const passwordHash = await bcrypt.hash(password, 12);
  const q = await pool.query(
    `INSERT INTO users (email, password_hash, role, is_active)
     VALUES ($1, $2, $3, TRUE)
     ON CONFLICT (email)
     DO UPDATE SET password_hash = EXCLUDED.password_hash, role = EXCLUDED.role, is_active = TRUE
     RETURNING id, email, role`,
    [email.toLowerCase(), passwordHash, role]
  );
  return q.rows[0];
}

async function ensureDriverForUser(userId) {
  const q = await pool.query(
    `INSERT INTO drivers (user_id, full_name, phone, license_number, is_active)
     VALUES ($1, $2, $3, $4, TRUE)
     ON CONFLICT (user_id)
     DO UPDATE SET is_active = TRUE
     RETURNING id, user_id`,
    [userId, 'Driver One', '9999999999', 'DL-VITAP-0001']
  );
  return q.rows[0];
}

async function ensureRoute({ code, name }) {
  const q = await pool.query(
    `INSERT INTO routes (code, name, is_active)
     VALUES ($1, $2, TRUE)
     ON CONFLICT (code)
     DO UPDATE SET name = EXCLUDED.name, is_active = TRUE
     RETURNING id, code, name`,
    [code, name]
  );
  return q.rows[0];
}

async function ensureBus({ busNumber, plateNumber }) {
  const q = await pool.query(
    `INSERT INTO buses (bus_number, plate_number, capacity, is_active)
     VALUES ($1, $2, 45, TRUE)
     ON CONFLICT (bus_number)
     DO UPDATE SET plate_number = EXCLUDED.plate_number, is_active = TRUE
     RETURNING id, bus_number`,
    [busNumber, plateNumber]
  );
  return q.rows[0];
}

async function ensureStops(routeId, stops) {
  for (const s of stops) {
    await pool.query(
      `INSERT INTO stops (route_id, name, stop_order, lat, lng, is_active)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       ON CONFLICT (route_id, stop_order)
       DO UPDATE SET name = EXCLUDED.name, lat = EXCLUDED.lat, lng = EXCLUDED.lng, is_active = TRUE`,
      [routeId, s.name, s.order, s.lat, s.lng]
    );
  }

  const q = await pool.query(
    `SELECT id, name, stop_order, lat, lng
     FROM stops
     WHERE route_id = $1
     ORDER BY stop_order ASC`,
    [routeId]
  );
  return q.rows;
}

async function ensureActiveAssignment({ busId, driverId, routeId }) {
  await pool.query(
    `UPDATE bus_assignments
     SET is_active = FALSE,
         assigned_to = now()
     WHERE (bus_id = $1 OR driver_id = $2)
       AND is_active = TRUE
       AND assigned_to IS NULL`,
    [busId, driverId]
  );

  const q = await pool.query(
    `INSERT INTO bus_assignments (bus_id, driver_id, route_id, assigned_from, assigned_to, is_active)
     VALUES ($1, $2, $3, now(), NULL, TRUE)
     RETURNING id, bus_id, driver_id, route_id`,
    [busId, driverId, routeId]
  );
  return q.rows[0];
}

async function main() {
  const adminEmail = mustEnv('SEED_ADMIN_EMAIL', 'admin@vitap.edu.in');
  const adminPassword = mustEnv('SEED_ADMIN_PASSWORD', 'Admin@12345');
  const transportEmail = mustEnv('SEED_TRANSPORT_EMAIL', 'transport@vitap.edu.in');
  const transportPassword = mustEnv('SEED_TRANSPORT_PASSWORD', 'Transport@12345');
  const driverEmail = mustEnv('SEED_DRIVER_EMAIL', 'driver1@vitap.edu.in');
  const driverPassword = mustEnv('SEED_DRIVER_PASSWORD', 'Driver@12345');
  const studentEmail = mustEnv('SEED_STUDENT_EMAIL', 'student1@vitap.edu.in');
  const studentPassword = mustEnv('SEED_STUDENT_PASSWORD', 'Student@12345');

  const admin = await upsertUser({ email: adminEmail, password: adminPassword, role: 'admin' });
  const transport = await upsertUser({ email: transportEmail, password: transportPassword, role: 'transport_dept' });
  const driverUser = await upsertUser({ email: driverEmail, password: driverPassword, role: 'driver' });
  const student = await upsertUser({ email: studentEmail, password: studentPassword, role: 'student' });

  const driver = await ensureDriverForUser(driverUser.id);

  // Route + stops (approx coordinates around Amaravati/VIT-AP region for testing)
  const route = await ensureRoute({ code: 'R1', name: 'VIT-AP Main ↔ City Loop' });
  const stops = await ensureStops(route.id, [
    { order: 1, name: 'VIT-AP Main Gate', lat: 16.4973, lng: 80.4992 },
    { order: 2, name: 'Tadepalli Junction', lat: 16.4837, lng: 80.5906 },
    { order: 3, name: 'MG Road', lat: 16.5062, lng: 80.6480 },
    { order: 4, name: 'Vijayawada Bus Stand', lat: 16.5193, lng: 80.6305 }
  ]);

  const bus = await ensureBus({ busNumber: 'VITAP-BUS-01', plateNumber: 'AP-39-XX-0001' });

  const assignment = await ensureActiveAssignment({ busId: bus.id, driverId: driver.id, routeId: route.id });

  // Initialize current bus position near stop 1
  await pool.query(
    `UPDATE buses
     SET current_lat = $2, current_lng = $3, current_heading = 90, current_speed_kph = 25, last_gps_at = now()
     WHERE id = $1`,
    [bus.id, stops[0].lat, stops[0].lng]
  );

  console.log('Seed completed.');
  console.log('Sample users:');
  console.log('- admin:', admin.email);
  console.log('- transport_dept:', transport.email);
  console.log('- driver:', driverUser.email);
  console.log('- student:', student.email);
  console.log('Sample route:', route);
  console.log('Sample bus:', bus);
  console.log('Active assignment:', assignment);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });

