const API_BASE = 'http://localhost:4000';

async function parseJson(res) {
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return data;
}

export async function apiRequest(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  const payload = await parseJson(res);
  if (!res.ok) {
    const msg = payload?.error?.message || `Request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.payload = payload;
    throw err;
  }
  return payload;
}

export async function login(email, password) {
  return apiRequest('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password }
  });
}

export async function listRoutes(token) {
  return apiRequest('/api/v1/routes', { token });
}

export async function listRouteBuses(token, routeId) {
  return apiRequest(`/api/v1/routes/${encodeURIComponent(routeId)}/buses`, { token });
}

export async function getBusLocation(token, busId) {
  return apiRequest(`/api/v1/bus/${encodeURIComponent(busId)}/location`, { token });
}

export async function getDriverAssignment(token) {
  return apiRequest('/api/v1/driver/assignment', { token });
}

export async function pushGps(token, payload) {
  return apiRequest('/api/v1/bus/location', { method: 'POST', token, body: payload });
}

export async function adminOverview(token) {
  return apiRequest('/api/v1/admin/overview', { token });
}

export async function adminCreateAssignment(token, { busId, driverId, routeId }) {
  return apiRequest('/api/v1/admin/assignments', { method: 'POST', token, body: { busId, driverId, routeId } });
}

