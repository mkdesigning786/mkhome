import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Homes from "./pages/Homes";
import Rooms from "./pages/Rooms";
import Devices from "./pages/Devices";
import Settings from "./pages/Settings";
import ProtectedRoute from "./components/ProtectedRoute";

const protect = (Page) => <ProtectedRoute><Page /></ProtectedRoute>;
export default function App() {
  return <Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/" element={protect(Dashboard)} />
    <Route path="/homes" element={protect(Homes)} />
    <Route path="/rooms" element={protect(Rooms)} />
    <Route path="/devices" element={protect(Devices)} />
    <Route path="/settings" element={protect(Settings)} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}