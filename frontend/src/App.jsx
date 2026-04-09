import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import TrackBusPage from './pages/TrackBusPage.jsx';
import RouteBusesPage from './pages/RouteBusesPage.jsx';
import DriverPage from './pages/DriverPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import AppLayout from './components/AppLayout.jsx';
import { AuthProvider, useAuth } from './state/auth.jsx';

function Protected({ children }) {
  const { token } = useAuth();
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

function RoleOnly({ allow, children }) {
  const { user } = useAuth();
  const allowed = new Set(allow);
  if (!user?.role || !allowed.has(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route
          path="/"
          element={
            <Protected>
              <AppLayout />
            </Protected>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="routes/:routeId/buses" element={<RouteBusesPage />} />
          <Route path="track/:busId" element={<TrackBusPage />} />
          <Route
            path="driver"
            element={
              <RoleOnly allow={['driver']}>
                <DriverPage />
              </RoleOnly>
            }
          />
          <Route
            path="admin"
            element={
              <RoleOnly allow={['admin', 'transport_dept']}>
                <AdminPage />
              </RoleOnly>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  );
}

