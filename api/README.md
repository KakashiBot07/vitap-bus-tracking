# 🚌 VIT-AP Real‑Time Bus Tracking System (Backend)

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
![Express](https://img.shields.io/badge/Express.js-API-black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?logo=postgresql&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-Realtime-010101?logo=socket.io&logoColor=white)
![JWT](https://img.shields.io/badge/Auth-JWT-blue)

A production‑style backend for **VIT‑AP University** bus tracking with:
- 🔐 **JWT authentication** + **role-based access control** (student, driver, admin, transport_dept)
- 📍 **Real‑time GPS streaming** via **Socket.IO**
- 🗺️ **Live bus location** + **ETA estimation** (Haversine distance)
- 🧱 **PostgreSQL** schema with constraints, foreign keys, and indexes
- 🚦 **Rate limiting** on driver GPS updates (max **5 updates / 10 seconds**)

---

## ✨ Tech stack

- **Runtime**: Node.js
- **API**: Express.js
- **Database**: PostgreSQL (primary DB)
- **Real-time**: Socket.IO (WebSockets)
- **Auth**: JWT (access + refresh tokens)
- **Validation**: Zod

---

## 🧩 System architecture (how it connects)

High level flow:

1. **Users authenticate** using `POST /api/v1/auth/login` and receive:
   - `accessToken` (used on every API request)
   - `refreshToken` (used to get new tokens)
2. **Drivers** are assigned to a bus + route via **active assignment** (`bus_assignments`).
3. **Driver app** periodically sends GPS:
   - `POST /api/v1/bus/location` (every ~5 seconds)
4. The backend:
   - stores the GPS point in `gps_logs`
   - updates the latest location on `buses`
   - broadcasts a Socket.IO event to interested clients (students/admin monitoring)
5. **Students** fetch route + buses, then track a bus:
   - `GET /api/v1/routes`
   - `GET /api/v1/routes/:id/buses`
   - `GET /api/v1/bus/:id/location`

---

## 🗄️ Database schema (6 core tables)

The system uses these **six primary tables** for tracking and operations:

### 1) `buses`
Stores each bus and its **latest known GPS state** (lat/lng/heading/speed + `last_gps_at`) for fast reads by students/admin.

### 2) `routes`
Represents a bus route (code + name). Routes are used to group stops and assignments.

### 3) `stops`
Route stops (ordered list) with fixed coordinates. Used for route structure and ETA calculations.

### 4) `drivers`
Driver profile linked to an authenticated user. A driver can be assigned to a bus + route.

### 5) `bus_assignments`
Connects **bus + driver + route**. Enforces “one active assignment per bus and per driver” using partial unique indexes.

### 6) `gps_logs`
Append‑only historical GPS points (audit trail). Used for analytics, replay, debugging, and “latest GPS per bus” queries.

> Note: there is also a `users` table (supporting auth), but the tracking domain revolves around the 6 tables above.

---

## 🔌 API reference

**Base URL**: `http://localhost:4000`

All protected endpoints require:

`Authorization: Bearer <accessToken>`

### Auth

- **POST** `/api/v1/auth/login`  
  - **Role**: Public
  - **Does**: Validates credentials and returns `{ accessToken, refreshToken, user }`.

- **POST** `/api/v1/auth/refresh`  
  - **Role**: Public (requires a valid refresh token in body)
  - **Does**: Exchanges `refreshToken` for a new access/refresh token pair.

### Routes

- **GET** `/api/v1/routes`  
  - **Role**: `student`, `driver`, `admin`, `transport_dept`
  - **Does**: Lists all active routes.

- **GET** `/api/v1/routes/:id/buses`  
  - **Role**: `student`, `admin`, `transport_dept`
  - **Does**: Lists active buses assigned to a route (with latest GPS fields if present).

### Bus tracking

- **POST** `/api/v1/bus/location`  
  - **Role**: `driver`
  - **Rate limit**: **max 5 requests per 10 seconds per driver**
  - **Does**: Records GPS into `gps_logs`, updates latest bus location in `buses`, and broadcasts live GPS over Socket.IO.

- **GET** `/api/v1/bus/:id/location`  
  - **Role**: `student`, `admin`, `transport_dept`
  - **Does**: Returns the latest stored bus location (fast read from `buses`).

- **GET** `/api/v1/bus/:id/eta/:stop_id`  
  - **Role**: `student`
  - **Does**: Estimates ETA using the Haversine distance to the stop and an assumed/known speed.

### Driver portal support

- **GET** `/api/v1/driver/assignment`  
  - **Role**: `driver`
  - **Does**: Returns the driver’s active assignment (bus + route).

### Admin / transport portal support

- **GET** `/api/v1/admin/overview`  
  - **Role**: `admin`, `transport_dept`
  - **Does**: Returns lists of buses, routes, drivers, and active assignments for dashboards.

- **POST** `/api/v1/admin/assignments`  
  - **Role**: `admin`, `transport_dept`
  - **Does**: Creates a new active assignment (deactivates any existing active assignment for that bus/driver first).

---

## 🔐 JWT authentication (how it works)

This project issues **two JWT token types**:

- **Access token** (`typ: "access"`):  
  Used on every protected API request in the `Authorization` header.

- **Refresh token** (`typ: "refresh"`):  
  Sent only to `/api/v1/auth/refresh` to rotate tokens without re‑logging in.

### JWT claims used

- `sub`: user id (UUID)
- `role`: one of `student | driver | admin | transport_dept`
- `email`: user email
- `iss`, `aud`: issuer and audience checks are enforced

### Role checks

Endpoints use middleware:
- `authRequired` → validates Bearer JWT access token
- `requireRole(...)` → enforces role-based access

---

## 📡 Real‑time GPS with Socket.IO (flow)

1. Client connects to Socket.IO using the **same server** instance as Express.
2. Client must provide a valid **access token** during the Socket.IO handshake.
3. Clients join rooms to receive targeted updates:
   - `subscribe:route` → joins `route:<routeId>`
   - `unsubscribe:route` → leaves `route:<routeId>`
   - (also supported) `subscribe:bus` / `unsubscribe:bus`
4. When a driver calls `POST /api/v1/bus/location`, the backend broadcasts:
   - `gps:update` to:
     - the route room (`route:<routeId>`)
     - the bus room (`bus:<busId>`)
   - and `gps:update:all` globally

This keeps student dashboards and admin monitoring screens updated in near real time.

---

## 🧭 ETA calculation (Haversine)

The endpoint `GET /api/v1/bus/:id/eta/:stop_id` estimates ETA as:

1. Compute the great‑circle distance (km) using the **Haversine formula**:

\[
d = 2R \cdot \arctan2(\sqrt{a}, \sqrt{1-a})
\]

where

\[
a=\sin^2(\Delta\varphi/2)+\cos(\varphi_1)\cos(\varphi_2)\sin^2(\Delta\lambda/2)
\]

- \(R = 6371\) km (Earth radius)
- \(\varphi\) = latitude in radians, \(\lambda\) = longitude in radians

2. Convert distance to time using bus speed:
   - if the bus reports speed (and it’s reasonable), use it
   - otherwise default to a safe assumed speed (currently **25 km/h**)

\[
\text{ETA minutes} = \frac{d}{v} \times 60
\]

---

## ⚙️ Setup (local development)

### Prerequisites
- Node.js 18+
- PostgreSQL 14+

### Install

```bash
cd vitap-bus-tracking-api
npm install
```

### Configure environment

Copy the template and update values:

```bash
copy .env.example .env
```

Minimum required env vars:
- `DATABASE_URL`
- `JWT_SECRET`

### Create database

Create a PostgreSQL database named `vitap_bus_tracking` and ensure the user in `DATABASE_URL` has permissions.

### Migrate schema

```bash
npm run migrate
```

### Seed demo data

```bash
npm run seed
```

### Run the server

```bash
npm run dev
```

Health check:
- `GET /health`

---

## 🧪 Demo credentials (seeded)

After running `npm run seed`, you can login with:

- 👩‍🎓 **Student**
  - Email: `student1@vitap.edu.in`
  - Password: `Student@12345`

- 🧑‍✈️ **Driver**
  - Email: `driver1@vitap.edu.in`
  - Password: `Driver@12345`

- 🧑‍💼 **Transport Dept**
  - Email: `transport@vitap.edu.in`
  - Password: `Transport@12345`

- 🛡️ **Admin**
  - Email: `admin@vitap.edu.in`
  - Password: `Admin@12345`

---

## 👥 Team credits

Built for VIT‑AP University bus tracking.

- **Project lead / developer**: Kalpesh
- **Department**: Transport Department (VIT‑AP)


