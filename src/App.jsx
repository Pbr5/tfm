import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./lib/auth";
import { TemaProvider } from "./lib/temaContext";
import { ProgresoProvider } from "./lib/progresoContext";
import { RutaProtegida, RutaProfesor } from "./components/rutas";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import MisAventuras from "./pages/MisAventuras";
import NuevaAventura from "./pages/NuevaAventura";
import Aventura from "./pages/Aventura";
import Perfil from "./pages/Perfil";
import Tienda from "./pages/Tienda";
import Personalizacion from "./pages/Personalizacion";
import Planificador from "./pages/Planificador";
import Foro from "./pages/Foro";
import ForoAcceso from "./pages/ForoAcceso";
import VistaProfesor from "./pages/VistaProfesor";
import ClaseProfesor from "./pages/ClaseProfesor";

export default function App() {
  return (
    // TemaProvider ya incluye ThemeProvider + CssBaseline (el tema cambia en caliente)
    <TemaProvider>
      <AuthProvider>
        <ProgresoProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/" element={<RutaProtegida><Layout /></RutaProtegida>}>
                <Route index element={<MisAventuras />} />
                <Route path="nueva" element={<RutaProtegida><NuevaAventura /></RutaProtegida>} />
                <Route path="aventura/:id" element={<Aventura />} />
                <Route path="perfil" element={<Perfil />} />
                <Route path="tienda" element={<Tienda />} />
                <Route path="personalizar" element={<Personalizacion />} />
                <Route path="planificador" element={<Planificador />} />
                <Route path="foro" element={<ForoAcceso />} />
                <Route path="foro/:claseId" element={<Foro />} />
                <Route path="cuenta" element={<Navigate to="/perfil" replace />} />
                <Route path="profesor" element={<RutaProfesor><VistaProfesor /></RutaProfesor>} />
                <Route path="profesor/clase/:id" element={<RutaProfesor><ClaseProfesor /></RutaProfesor>} />
              </Route>
            </Routes>
          </BrowserRouter>
        </ProgresoProvider>
      </AuthProvider>
    </TemaProvider>
  );
}
