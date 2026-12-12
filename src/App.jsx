import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import Loading from './components/Loading';
import Particles from './components/Particles';
import { useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Homes from './pages/Homes';
import HomeDetails from './pages/HomeDetails';
import DeviceControl from './pages/DeviceControl';
import Diagnostics from './pages/Diagnostics';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';

// Blocks private routes until the session check finishes; redirects guests to /login.
function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading label="Checking session…" fullscreen />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

// Keeps signed-in users away from the login page.
function GuestRoute() {
  const { user, loading } = useAuth();
  if (loading) return <Loading label="Checking session…" fullscreen />;
  if (user) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

export default function App() {
  return (
    <>
      <Particles />
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<Login />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/homes" element={<Homes />} />
            <Route path="/homes/:homePublicId" element={<HomeDetails />} />
            <Route path="/homes/:homePublicId/control" element={<DeviceControl />} />
            <Route path="/diagnostics" element={<Diagnostics />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/profile" element={<Profile />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </>
  );
}
