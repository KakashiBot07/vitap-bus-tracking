# 🚌 VIT-AP Real‑Time Bus Tracking System (Frontend)

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
![React Router](https://img.shields.io/badge/Router-React%20Router-CA4245?logo=react-router&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Realtime-Socket.IO%20Client-010101?logo=socket.io&logoColor=white)
![Maps](https://img.shields.io/badge/Maps-Google%20Maps%20Embed-4285F4?logo=google-maps&logoColor=white)

A clean, role-based web portal for **VIT‑AP University** bus tracking:
- 👩‍🎓 **Students**: routes → buses → live tracking map
- 🧑‍✈️ **Drivers**: start/stop trip + auto GPS push every 5 seconds + socket status
- 🧑‍💼 **Admin/Transport**: monitoring dashboard + assignment management

Built with a professional **VIT‑AP blue** theme using plain CSS.

---

## ✨ Tech stack

- ⚛️ **React** (UI)
- ⚡ **Vite** (dev server + build)
- 🧭 **React Router** (navigation)
- 📡 **Socket.IO client** (real‑time connection status + subscriptions)
- 🗺️ **Google Maps Embed** (map rendering via iframe)

---

## 🧭 Pages & features

### 🔐 Login page (`/login`)
- Email + password login
- Calls backend: `POST /api/v1/auth/login`
- Stores JWT **access token** in `localStorage`
- Saves user details (email/role) for UI + routing decisions

### 👩‍🎓 Student dashboard flow

#### 1) Routes (`/dashboard`)
- Calls: `GET /api/v1/routes`
- Displays routes as cards
- Student taps **View buses** on any route

#### 2) Route buses (`/routes/:routeId/buses`)
- Calls: `GET /api/v1/routes/:routeId/buses`
- Displays buses as **clickable cards** (no UUID typing)
- Tap a bus card to open live tracking

#### 3) Live tracking (`/track/:busId`)
- Calls: `GET /api/v1/bus/:id/location` on an interval (polling)
- Shows live stats and a Google Maps embed centered on the current coordinates

### 🧑‍✈️ Driver portal (`/driver`)
- Shows assigned bus + route by calling: `GET /api/v1/driver/assignment`
- **Start trip**:
  - requests browser Geolocation permission
  - continuously watches position and **POSTs GPS every 5 seconds** to `POST /api/v1/bus/location`
- **Stop trip**:
  - stops geolocation tracking and GPS sending
- Shows **Socket.IO connection status** (connected/disconnected)

### 🧑‍💼 Admin / Transport portal (`/admin`)
- Loads overview data from: `GET /api/v1/admin/overview`
  - buses
  - routes
  - drivers
  - active assignments
- **Live monitoring**:
  - shows a map centered on a selected active bus (using its latest lat/lng)
- **Manage assignments**:
  - creates a new assignment using `POST /api/v1/admin/assignments`
  - backend deactivates existing active assignments for that bus/driver automatically

---

## 🧑‍⚖️ Role-based routing (who can access what)

After login, the app reads the user role from the login response (and decodes the JWT as a fallback).

- 👩‍🎓 **student**
  - ✅ `/dashboard`, `/routes/:routeId/buses`, `/track/:busId`
  - ❌ `/driver`, `/admin`

- 🧑‍✈️ **driver**
  - ✅ `/driver`
  - ✅ `/dashboard` (routes list is allowed)
  - ❌ `/admin`

- 🧑‍💼 **admin** / **transport_dept**
  - ✅ `/admin`
  - ✅ `/dashboard`, `/routes/:routeId/buses`, `/track/:busId`

The sidebar automatically shows navigation links based on the logged-in user role.

---

## 📡 Real-time GPS → student map (Socket.IO)

### End-to-end flow

1. **Driver** starts trip and sends GPS via:
   - `POST /api/v1/bus/location` (every 5 seconds)
2. Backend stores GPS + updates latest location + broadcasts Socket.IO events.
3. **Students/admin** can subscribe to route/bus rooms and receive `gps:update`.

### Current frontend behavior

- ✅ Driver portal displays **Socket.IO connection status**.
- 🕒 Student live map currently updates by **polling** `GET /api/v1/bus/:id/location`.

If you want the student tracking page to update instantly, you can extend it to:
- connect via Socket.IO using the same access token
- `subscribe:bus` (or `subscribe:route`)
- update the map on each `gps:update`

---

## ⚙️ Setup & run

### Prerequisites
- Node.js 18+
- Backend running at `http://localhost:4000`

### Install

```bash
cd vitap-bus-frontend
npm install
```

### Run (dev)

```bash
npm run dev
```

Open:
- `http://localhost:5173`

### Build

```bash
npm run build
```

---

## 🔧 Environment variables

This frontend is configured to call the backend at:
- `http://localhost:4000`

No environment variables are required by default.

If you want environment-based configuration, add these in a `.env` file (Vite format):

- `VITE_API_BASE_URL` (e.g. `http://localhost:4000`)
- `VITE_SOCKET_URL` (e.g. `http://localhost:4000`)

---

## 🖼️ Screenshots

> Add screenshots here

---

## 🔗 Backend repository / project

- Local backend folder (this workspace): `..\vitap-bus-tracking-api`
- If you publish it to GitHub, add the repository link here.

---

## 👥 Team credits

Built for VIT‑AP University bus tracking.

- **Project lead / developer**: Kalpesh
- **Department**: Transport Department (VIT‑AP)

