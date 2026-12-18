import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box, Typography, Stack, Paper, Chip, Button, Divider, Alert, TextField, CircularProgress,
} from "@mui/material";
import GroupsIcon from "@mui/icons-material/GroupsRounded";
import { useAuth } from "../lib/auth";
import { unirseAClase, misClasesComoAlumno } from "../lib/clases";
import { PALETTE } from "../designTokens";
import Filigranas from "../components/Filigranas";

export default function MiCuenta() {
  const nav = useNavigate();
  const { user, nombre, apellidos, nia, esProfesor, signOut } = useAuth();
  const [codigo, setCodigo] = useState("");
  const [clases, setClases] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const recargar = async () => setClases(await misClasesComoAlumno());
  useEffect(() => { (async () => { await recargar(); setCargando(false); })(); }, []);

  const unirse = async () => {
    setError(""); setMsg("");
    try {
      const clase = await unirseAClase(codigo);
      setMsg(`Te has unido a "${clase.nombre}".`);
      setCodigo("");
      await recargar();
    } catch (e) {
      setError(e.message || "No se pudo unir a la clase.");
    }
  };

  const salir = async () => { await signOut(); nav("/login"); };

  return (
    <Box sx={{ p: { xs: 3, md: 5 }, maxWidth: 760, mx: "auto" }}>
      <Typography variant="h3" sx={{ mb: 3 }}>Mi cuenta</Typography>

      <Paper elevation={0} sx={{ position: "relative", p: 3, mb: 3, border: `1px solid ${PALETTE.goldLine}` }}>
        <Filigranas />
        <Stack spacing={2}>
          <Box>
            <Typography variant="caption" color="text.secondary">Nombre</Typography>
            <Typography>{[nombre, apellidos].filter(Boolean).join(" ") || "-"}</Typography>
          </Box>
          <Divider sx={{ borderColor: PALETTE.goldLine }} />
          <Box>
            <Typography variant="caption" color="text.secondary">Tu NIA (para iniciar sesion)</Typography>
            <Typography sx={{ fontFamily: '"Cinzel", serif', fontSize: 24, letterSpacing: 3, color: PALETTE.goldSoft }}>
              {nia || "-"}
            </Typography>
          </Box>
          <Divider sx={{ borderColor: PALETTE.goldLine }} />
          <Box>
            <Typography variant="caption" color="text.secondary">Rol</Typography>
            <Box>
              <Chip size="small" label={esProfesor ? "Profesor" : "Alumno"}
                sx={{ mt: 0.5, background: `${PALETTE.lantern}22`, border: `1px solid ${PALETTE.lantern}66` }} />
            </Box>
          </Box>
          <Divider sx={{ borderColor: PALETTE.goldLine }} />
          <Button variant="outlined" onClick={salir}
            sx={{ alignSelf: "center", borderColor: `${PALETTE.lantern}55`, color: PALETTE.text }}>
            Cerrar sesion
          </Button>
        </Stack>
      </Paper>

      {/* Clases del alumno */}
      <Typography variant="h6" sx={{ mb: 1.5 }}>Mis clases</Typography>
      <Paper elevation={0} sx={{ p: 3, border: `1px solid ${PALETTE.goldLine}` }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {msg && <Alert severity="success" sx={{ mb: 2 }}>{msg}</Alert>}

        <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
          <TextField size="small" label="Codigo de clase" value={codigo}
            onChange={(e) => setCodigo(e.target.value.toUpperCase())}
            slotProps={{ htmlInput: { maxLength: 12, style: { letterSpacing: 3, fontWeight: 700 } } }}
            onKeyDown={(e) => { if (e.key === "Enter") unirse(); }} />
          <Button variant="contained" onClick={unirse} disabled={codigo.length < 4}>Unirme</Button>
        </Stack>

        {cargando ? <CircularProgress size={22} /> : clases.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No estas en ninguna clase. Pide el codigo a tu profesor.
          </Typography>
        ) : (
          <Stack spacing={1}>
            {clases.map((c) => (
              <Stack key={c.id} direction="row" spacing={1} alignItems="center">
                <GroupsIcon sx={{ color: PALETTE.sage, fontSize: 20 }} />
                <Typography variant="body2">{c.nombre}</Typography>
                <Chip size="small" label={c.codigo} sx={{ fontFamily: '"Cinzel", serif', letterSpacing: 1 }} />
              </Stack>
            ))}
          </Stack>
        )}
      </Paper>
    </Box>
  );
}
