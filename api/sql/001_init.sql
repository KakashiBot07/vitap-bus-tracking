-- Schema for VIT-AP bus tracking system
-- Run via: npm run migrate

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Extra table (needed for JWT auth) - not part of required list, but required for "working code".
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE user_role AS ENUM ('student', 'driver', 'admin', 'transport_dept');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role user_role NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT users_email_chk CHECK (position('@' in email) > 1)
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- REQUIRED TABLES

CREATE TABLE IF NOT EXISTS routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT routes_code_chk CHECK (length(code) >= 2)
);

CREATE INDEX IF NOT EXISTS idx_routes_active ON routes(is_active);

CREATE TABLE IF NOT EXISTS buses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_number TEXT NOT NULL UNIQUE,
  plate_number TEXT UNIQUE,
  capacity INTEGER NOT NULL DEFAULT 40,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  current_heading DOUBLE PRECISION,
  current_speed_kph DOUBLE PRECISION,
  last_gps_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT buses_capacity_chk CHECK (capacity > 0),
  CONSTRAINT buses_lat_chk CHECK (current_lat IS NULL OR (current_lat >= -90 AND current_lat <= 90)),
  CONSTRAINT buses_lng_chk CHECK (current_lng IS NULL OR (current_lng >= -180 AND current_lng <= 180)),
  CONSTRAINT buses_heading_chk CHECK (current_heading IS NULL OR (current_heading >= 0 AND current_heading < 360)),
  CONSTRAINT buses_speed_chk CHECK (current_speed_kph IS NULL OR (current_speed_kph >= 0 AND current_speed_kph <= 200))
);

CREATE INDEX IF NOT EXISTS idx_buses_active ON buses(is_active);
CREATE INDEX IF NOT EXISTS idx_buses_last_gps_at ON buses(last_gps_at DESC);

CREATE TABLE IF NOT EXISTS stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  stop_order INTEGER NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stops_lat_chk CHECK (lat >= -90 AND lat <= 90),
  CONSTRAINT stops_lng_chk CHECK (lng >= -180 AND lng <= 180),
  CONSTRAINT stops_order_chk CHECK (stop_order >= 1),
  CONSTRAINT stops_unique_order_per_route UNIQUE (route_id, stop_order),
  CONSTRAINT stops_unique_name_per_route UNIQUE (route_id, name)
);

CREATE INDEX IF NOT EXISTS idx_stops_route_order ON stops(route_id, stop_order);
CREATE INDEX IF NOT EXISTS idx_stops_active ON stops(is_active);

CREATE TABLE IF NOT EXISTS drivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  license_number TEXT UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT drivers_phone_chk CHECK (phone IS NULL OR length(phone) >= 10)
);

CREATE INDEX IF NOT EXISTS idx_drivers_active ON drivers(is_active);

CREATE TABLE IF NOT EXISTS bus_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_id UUID NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE RESTRICT,
  assigned_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  assigned_to TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT bus_assignments_range_chk CHECK (assigned_to IS NULL OR assigned_to > assigned_from)
);

-- enforce only one active assignment per bus and per driver
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_assignment_per_bus
ON bus_assignments(bus_id)
WHERE (is_active = TRUE AND assigned_to IS NULL);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_assignment_per_driver
ON bus_assignments(driver_id)
WHERE (is_active = TRUE AND assigned_to IS NULL);

CREATE INDEX IF NOT EXISTS idx_assignments_route_active ON bus_assignments(route_id, is_active);

CREATE TABLE IF NOT EXISTS gps_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_id UUID NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  route_id UUID REFERENCES routes(id) ON DELETE SET NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  heading DOUBLE PRECISION,
  speed_kph DOUBLE PRECISION,
  accuracy_m DOUBLE PRECISION,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT gps_lat_chk CHECK (lat >= -90 AND lat <= 90),
  CONSTRAINT gps_lng_chk CHECK (lng >= -180 AND lng <= 180),
  CONSTRAINT gps_heading_chk CHECK (heading IS NULL OR (heading >= 0 AND heading < 360)),
  CONSTRAINT gps_speed_chk CHECK (speed_kph IS NULL OR (speed_kph >= 0 AND speed_kph <= 200)),
  CONSTRAINT gps_accuracy_chk CHECK (accuracy_m IS NULL OR (accuracy_m >= 0 AND accuracy_m <= 500))
);

-- common query patterns: latest bus location + time range queries
CREATE INDEX IF NOT EXISTS idx_gps_logs_bus_time ON gps_logs(bus_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_gps_logs_driver_time ON gps_logs(driver_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_gps_logs_route_time ON gps_logs(route_id, logged_at DESC);

-- updated_at auto-update helper
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_users_updated_at') THEN
    CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_routes_updated_at') THEN
    CREATE TRIGGER trg_routes_updated_at BEFORE UPDATE ON routes FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_buses_updated_at') THEN
    CREATE TRIGGER trg_buses_updated_at BEFORE UPDATE ON buses FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_stops_updated_at') THEN
    CREATE TRIGGER trg_stops_updated_at BEFORE UPDATE ON stops FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_drivers_updated_at') THEN
    CREATE TRIGGER trg_drivers_updated_at BEFORE UPDATE ON drivers FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_bus_assignments_updated_at') THEN
    CREATE TRIGGER trg_bus_assignments_updated_at BEFORE UPDATE ON bus_assignments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END
$$;

COMMIT;

