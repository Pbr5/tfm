import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box, Typography, Button, Card, CardContent, Stack, Chip, TextField, Dialog,
  DialogTitle, DialogContent, DialogActions, CircularProgress, IconButton, Tooltip, Alert,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ContentCopyIcon from "@mui/icons-material/ContentCopyRounded";
import GroupsIcon from "@mui/icons-material/GroupsRounded";
import { misClases, crearClase } from "../lib/clases";
import { PALETTE } from "../designTokens";
import Filigranas from "../components/Filigranas";

export default function VistaProfesor() {
  const nav = useNavigate();
  const [clases, setClases] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [abrir, setAbrir] = useState(false);
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState("");
  const [copiado, setCopiado] = useState("");

  const recargar = async () => setClases(await misClases());
  useEffect(() => { (async () => { await recargar(); setCargando(false); })(); }, []);

  const crear = async () => {
    setError("");
    try {
      await crearClase(nombre.trim() || "Mi clase");
      setNombre(""); setAbrir(false);
      await recargar();
    } catch (e) {
      setError(e.message || "No se pudo crear la clase.");
    }
  };

  const copiar = (codigo) => {
    navigator.clipboard?.writeText(codigo);
    setCopiado(codigo);
    setTimeout(() => setCopiado(""), 1500);
  };

  if (cargando) return <Box sx={{ display: "flex", justifyContent: "center", p: 8 }}><CircularProgress /></Box>;

  return (
    <Box sx={{ p: { xs: 2.5, md: 4 }, px: { xs: 2.5, md: 6 }, width: "100%", mx: "auto" }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2, mb: 4, flexWrap: "wrap" }}>
        <Box>
          <Typography variant="h3" sx={{ mb: 0.5 }}>Panel del profesor</Typography>
          <Typography color="text.secondary">Gestiona tus clases, asigna aventuras y sigue el avance.</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAbrir(true)}
          sx={{ flexShrink: 0, alignSelf: "center", height: 44, whiteSpace: "nowrap" }}>
          Nueva clase
        </Button>
      </Box>

      {clases.length === 0 ? (
        <Card sx={{ p: 4, textAlign: "center", mt: 4, position: "relative" }}>
          <Filigranas />
          <GroupsIcon sx={{ fontSize: 42, color: PALETTE.lantern, mb: 1 }} />
          <Typography variant="h6" sx={{ mb: 1 }}>Aun no tienes clases</Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            Crea una clase y comparte su codigo con tus alumnos para que se unan.
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAbrir(true)}>Crear mi primera clase</Button>
        </Card>
      ) : (
        <Box sx={{ mt: 3, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 360px), 1fr))", gap: 2.5 }}>
          {clases.map((c) => (
            <Card key={c.id} sx={{ position: "relative" }}>
              <Filigranas />
              <CardContent sx={{ p: 3 }}>
                <Typography variant="h6" sx={{ mb: 1.5 }}>{c.nombre}</Typography>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2.5 }}>
                  <Typography variant="caption" color="text.secondary">Codigo:</Typography>
                  <Chip size="small" label={c.codigo}
                    sx={{ fontFamily: '"Cinzel", serif', letterSpacing: 2, fontWeight: 700,
                          background: `${PALETTE.lantern}22`, border: `1px solid ${PALETTE.lantern}66` }} />
                  <Tooltip title={copiado === c.codigo ? "¡Copiado!" : "Copiar codigo"}>
                    <IconButton size="small" onClick={() => copiar(c.codigo)} sx={{ color: PALETTE.textMuted }}>
                      <ContentCopyIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>
                <Button fullWidth variant="outlined" onClick={() => nav(`/profesor/clase/${c.id}`)}
                  sx={{ borderColor: `${PALETTE.lantern}55`, color: PALETTE.text }}>
                  Abrir clase
                </Button>
              </CardContent>
            </Card>
          ))}
        </Box>
      )}

      <Dialog open={abrir} onClose={() => setAbrir(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontFamily: '"Fraunces", serif' }}>Nueva clase</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <TextField autoFocus fullWidth label="Nombre de la clase" value={nombre}
            onChange={(e) => setNombre(e.target.value)} sx={{ mt: 1 }}
            placeholder="Ej: Redes 2026" onKeyDown={(e) => { if (e.key === "Enter") crear(); }} />
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1.5, display: "block" }}>
            Se generara un codigo unico que podras compartir con tus alumnos.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAbrir(false)}>Cancelar</Button>
          <Button variant="contained" onClick={crear}>Crear clase</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
