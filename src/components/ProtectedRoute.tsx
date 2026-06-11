import { Navigate, Outlet, useLocation } from "react-router-dom";
import { authStorage } from "../lib/auth";

export default function ProtectedRoute() {
    const location = useLocation();
    const token = authStorage.getToken();
    if (!token) return <Navigate to="/login" state={{ from: location }} replace />;
    return <Outlet />;
}
