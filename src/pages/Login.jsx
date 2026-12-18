import { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { Box, Paper, Typography, TextField, Button, Stack, Alert, Link, Chip } from "@mui/material";
import MarkEmailReadIcon from "@mui/icons-material/MarkEmailReadRounded";
import SchoolIcon from "@mui/icons-material/SchoolRounded";
import PersonIcon from "@mui/icons-material/PersonRounded";
import { useAuth, rolDeEmail } from "../lib/auth";
import { PALETTE } from "../designTokens";
import Filigranas from "../components/Filigranas";

export default function Login() {
  const nav = useNavigate();
  const { session, signIn, signUp } = useAuth();
  const [modo, setModo] = useState("login"); // "login" | "registro"
  const [email, setEmail] = useState("");
  const [nombre, setNombre] = useState("");
  const [apellidos, setApellidos] = useState("");
  const [nia, setNia] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [confirmar, setConfirmar] = useState(null); // email al que se envio confirmacion

  if (session && !confirmar) return <Navigate to="/" replace />;

  const rolReg = rolDeEmail(email);          // rol detectado por el dominio (o null)
  const emailTieneArroba = email.includes("@");

  const enviar = async () => {
    setError(""); setCargando(true);
    try {
      if (modo === "login") {
        const { error } = await signIn(email, password);
        if (error) throw new Error(error.message);
        nav("/");
      } else {
        if (!rolReg) throw new Error("Usa tu correo de la UC3M (@alumnos.uc3m.es o cualquier @uc3m.es).");
        if (nombre.trim().length < 2 || apellidos.trim().length < 2)
          throw new Error("Escribe tu nombre y tus apellidos.");
        if (rolReg === "alumno" && nia.trim().length < 3)
          throw new Error("Introduce tu NIA de la UC3M.");
        if (password.length < 6)
          throw new Error("La contraseña debe tener al menos 6 caracteres.");
        const { error, needsConfirm } = await signUp(email, password, { nombre, apellidos, nia });
        if (error) throw new Error(error.message);
        if (needsConfirm) setConfirmar(email.trim().toLowerCase());
        else nav("/");
      }
    } catch (e) {
      setError(e.message || "Algo fue mal.");
    } finally {
      setCargando(false);
    }
  };

  const fondo = {
    minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", p: 2,
    background: `radial-gradient(1000px 500px at 50% -20%, ${PALETTE.horizon}, ${PALETTE.twilight} 60%)`,
  };

  // Pantalla tras registrarse: confirmar correo
  if (confirmar) {
    return (
      <Box sx={fondo}>
        <Paper sx={{ position: "relative", p: { xs: 4, md: 5 }, width: "min(460px, 100%)", textAlign: "center", border: `1px solid ${PALETTE.lantern}55` }}>
          <Filigranas />
          <MarkEmailReadIcon sx={{ fontSize: 54, color: PALETTE.sage, mb: 1 }} />
          <Typography variant="h5" sx={{ mb: 1 }}>¡Casi listo!</Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            Te hemos enviado un correo de confirmación a <b>{confirmar}</b>. Ábrelo y confirma tu cuenta;
            después podrás iniciar sesión.
          </Typography>
          <Button variant="contained" fullWidth size="large"
            onClick={() => { setConfirmar(null); setModo("login"); setPassword(""); }}>
            Ir a iniciar sesión
          </Button>
        </Paper>
      </Box>
    );
  }

  return (
    <Box sx={fondo}>
      <Paper sx={{ position: "relative", p: { xs: 3, md: 4 }, width: "min(420px, 100%)", border: `1px solid ${PALETTE.lantern}33` }}>
        <Filigranas />
        <Typography variant="h4" sx={{ mb: 0.5 }}>
          Estudio <Box component="span" sx={{ color: PALETTE.lantern }}>RPG</Box>
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          {modo === "login" ? "Entra con tu correo UC3M." : "Crea tu cuenta con tu correo UC3M."}
        </Typography>

        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}

          <TextField label="Correo UC3M" type="email" value={email}
            onChange={(e) => setEmail(e.target.value)} fullWidth autoFocus
            placeholder={modo === "registro" ? "nombre@alumnos.uc3m.es" : "tu correo @uc3m.es"}
            autoComplete="email" />

          {modo === "registro" && (
            <>
              {/* Rol detectado por el dominio del correo */}
              {emailTieneArroba && (
                rolReg ? (
                  <Chip size="small"
                    icon={rolReg === "profesor" ? <SchoolIcon /> : <PersonIcon />}
                    label={`Te registrarás como ${rolReg === "profesor" ? "Profesor/a" : "Alumno/a"}`}
                    sx={{ alignSelf: "flex-start", background: `${PALETTE.lantern}22`, color: PALETTE.text, fontWeight: 600 }} />
                ) : (
                  <Typography variant="caption" sx={{ color: PALETTE.goldSoft }}>
                    Debe ser un correo de la UC3M (@alumnos.uc3m.es o cualquier @uc3m.es).
                  </Typography>
                )
              )}
              <TextField label="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} fullWidth />
              <TextField label="Apellidos" value={apellidos} onChange={(e) => setApellidos(e.target.value)} fullWidth />
              {rolReg === "alumno" && (
                <TextField label="NIA" value={nia} onChange={(e) => setNia(e.target.value)} fullWidth
                  placeholder="Tu NIA de la UC3M"
                  helperText="Tu profesorado te identificará por tu NIA en clase." />
              )}
            </>
          )}

          <TextField label="Contraseña" type="password" value={password}
            onChange={(e) => setPassword(e.target.value)} fullWidth
            autoComplete={modo === "login" ? "current-password" : "new-password"}
            onKeyDown={(e) => { if (e.key === "Enter") enviar(); }} />

          <Button variant="contained" size="large" onClick={enviar}
            disabled={cargando || !email || !password || (modo === "registro" && (!nombre || !apellidos || (rolReg === "alumno" && !nia)))}>
            {modo === "login" ? "Entrar" : "Crear cuenta"}
          </Button>

          <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center" }}>
            {modo === "login" ? "¿No tienes cuenta? " : "¿Ya tienes cuenta? "}
            <Link component="button" type="button" sx={{ color: PALETTE.lantern }}
              onClick={() => { setModo(modo === "login" ? "registro" : "login"); setError(""); }}>
              {modo === "login" ? "Crear una" : "Inicia sesión"}
            </Link>
          </Typography>
        </Stack>
      </Paper>
    </Box>
  );
}
