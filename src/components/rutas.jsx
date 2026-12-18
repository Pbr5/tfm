import { Navigate } from "react-router-dom";
import { Box, CircularProgress } from "@mui/material";
import { useAuth } from "../lib/auth";

function Cargando() {
  return (
    <Box sx={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <CircularProgress color="primary" />
    </Box>
  );
}

// Requiere haber iniciado sesion
export function RutaProtegida({ children }) {
  const { cargando, session } = useAuth();
  if (cargando) return <Cargando />;
  if (!session) return <Navigate to="/login" replace />;
  return children;
}

// Requiere sesion Y rol de profesor
export function RutaProfesor({ children }) {
  const { cargando, session, profile, esProfesor } = useAuth();
  if (cargando) return <Cargando />;
  if (!session) return <Navigate to="/login" replace />;
  if (profile === undefined) return <Cargando />; // perfil aun cargando
  if (!esProfesor) return <Navigate to="/" replace />;
  return children;
}
