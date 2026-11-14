import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { apiRequest } from "../api/api";
export default function ProtectedRoute({ children }) {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  useEffect(() => {
    apiRequest("/auth/me.php").then(d => setAuthenticated(d.success)).catch(() => setAuthenticated(false)).finally(() => setLoading(false));
  }, []);
  if (loading) return <div className="page-loader"><div className="spinner-border text-info"></div></div>;
  return authenticated ? children : <Navigate to="/login" replace />;
}