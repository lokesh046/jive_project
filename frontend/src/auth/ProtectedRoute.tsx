import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { Loader } from "../components/Loader";

export function ProtectedRoute() {
  const { email, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Loader />;
  if (!email) return <Navigate to="/admin/login" replace state={{ from: loc.pathname }} />;
  return <Outlet />;
}
