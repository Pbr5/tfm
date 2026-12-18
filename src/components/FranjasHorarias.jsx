import { useState } from "react";
import { Box, Typography, TextField, Button, IconButton, Chip, Stack } from "@mui/material";
import AddIcon from "@mui/icons-material/AddRounded";
import DeleteIcon from "@mui/icons-material/DeleteOutlineRounded";
import { PALETTE } from "../designTokens";

// Selector de franjas horarias de trabajo (ej. 09:00-11:00 mañana, 17:00-18:00 tarde).
// value = [{ inicio, fin }], onChange devuelve el array actualizado.
export default function FranjasHorarias({ value = [], onChange }) {
  const [ini, setIni] = useState("09:00");
  const [fin, setFin] = useState("11:00");

  const anadir = () => {
    if (ini >= fin) return;
    onChange([...value, { inicio: ini, fin }]);
  };
  const quitar = (i) => onChange(value.filter((_, k) => k !== i));

  // total de horas/día que suman las franjas
  const totalMin = value.reduce((s, f) => {
    const [h1, m1] = f.inicio.split(":").map(Number);
    const [h2, m2] = f.fin.split(":").map(Number);
    return s + (h2 * 60 + m2 - h1 * 60 - m1);
  }, 0);
  const horas = Math.floor(totalMin / 60), mins = totalMin % 60;

  return (
    <Box>
      <Typography variant="body2" sx={{ mb: 1, color: PALETTE.textMuted }}>
        ¿En qué franjas quieres trabajar cada día? Puedes poner varias (mañana, tarde...).
      </Typography>

      <Stack direction="row" spacing={1} sx={{ mb: 1.5, alignItems: "center" }}>
        <TextField size="small" type="time" label="Desde" value={ini}
          onChange={(e) => setIni(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="time" label="Hasta" value={fin}
          onChange={(e) => setFin(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={anadir}
          sx={{ borderColor: `${PALETTE.lantern}55`, color: PALETTE.text }}>Añadir</Button>
      </Stack>

      {value.length === 0 ? (
        <Typography variant="caption" color="text.secondary">Aún no has añadido franjas (son opcionales).</Typography>
      ) : (
        <Stack spacing={1}>
          {value.map((f, i) => (
            <Box key={i} sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Chip label={`${f.inicio} – ${f.fin}`} sx={{ background: `${PALETTE.lantern}18`, border: `1px solid ${PALETTE.lantern}44` }} />
              <IconButton size="small" onClick={() => quitar(i)} sx={{ color: PALETTE.textMuted }}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Box>
          ))}
          <Typography variant="caption" sx={{ color: PALETTE.sage }}>
            Total: {horas}h{mins ? ` ${mins}min` : ""} al día (usaremos ~80% para dejar margen).
          </Typography>
        </Stack>
      )}
    </Box>
  );
}
