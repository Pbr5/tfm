import { useState } from "react";
import { Box, Typography, TextField, Button, IconButton, Chip, Stack, ToggleButton, ToggleButtonGroup } from "@mui/material";
import AddIcon from "@mui/icons-material/AddRounded";
import DeleteIcon from "@mui/icons-material/DeleteOutlineRounded";
import { PALETTE } from "../designTokens";

// Selector de franjas POR DÍA de la semana.
// value = { [getDay]: [{ inicio, fin }] }  (1=Lun..6=Sab, 0=Dom). Un día presente con franjas = disponible.
// onChange devuelve el objeto actualizado.
const DIAS = [[1, "Lunes", "L"], [2, "Martes", "M"], [3, "Miércoles", "X"], [4, "Jueves", "J"], [5, "Viernes", "V"], [6, "Sábado", "S"], [0, "Domingo", "D"]];

const aMin = (s) => { const [h, m] = (s || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };

export default function FranjasSemana({ value = {}, onChange }) {
  const [dias, setDias] = useState([]);      // días marcados a los que se añade la franja
  const [ini, setIni] = useState("17:00");
  const [fin, setFin] = useState("19:00");

  const franjasDe = (wd) => Array.isArray(value[wd]) ? value[wd] : [];

  const anadir = () => {
    if (ini >= fin || dias.length === 0) return;
    const nuevo = { ...value };
    for (const wd of dias) nuevo[wd] = [...franjasDe(wd), { inicio: ini, fin }];
    onChange(nuevo);
  };
  const quitar = (wd, i) => {
    const nuevo = { ...value };
    nuevo[wd] = franjasDe(wd).filter((_, k) => k !== i);
    if (!nuevo[wd].length) delete nuevo[wd];
    onChange(nuevo);
  };

  // Días que ya tienen alguna franja (en orden Lun..Dom)
  const diasConFranjas = DIAS.filter(([wd]) => franjasDe(wd).length);
  // Total semanal (con el 80% de margen que luego aplica el reparto)
  const totalSemana = DIAS.reduce((s, [wd]) => s + franjasDe(wd).reduce((a, f) => a + (aMin(f.fin) - aMin(f.inicio)), 0), 0);
  const h = Math.floor(totalSemana / 60), mm = totalSemana % 60;

  return (
    <Box>
      <Typography variant="body2" sx={{ mb: 0.75, color: PALETTE.textMuted }}>
        Elige <b>qué días</b> estudias y, para cada uno, <b>en qué franjas</b>. Cada día puede tener horas distintas.
      </Typography>

      {/* 1) Marcar los días a los que aplicar la franja */}
      <Typography variant="caption" sx={{ display: "block", mb: 0.5, color: PALETTE.goldSoft, fontWeight: 600 }}>
        1. Marca los días
      </Typography>
      <ToggleButtonGroup value={dias} onChange={(_e, v) => setDias(v)} size="small"
        sx={{ flexWrap: "wrap", mb: 1.5, "& .MuiToggleButton-root": { color: PALETTE.textMuted, border: `1px solid ${PALETTE.goldLine}`, px: 1.4 },
          "& .Mui-selected": { color: `${PALETTE.twilight} !important`, background: `${PALETTE.lantern} !important` } }}>
        {DIAS.map(([wd, , et]) => (<ToggleButton key={wd} value={wd}>{et}</ToggleButton>))}
      </ToggleButtonGroup>

      {/* 2) Añadir una franja a los días marcados */}
      <Typography variant="caption" sx={{ display: "block", mb: 0.5, color: PALETTE.goldSoft, fontWeight: 600 }}>
        2. Añade una franja a esos días
      </Typography>
      <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        <TextField size="small" type="time" label="Desde" value={ini}
          onChange={(e) => setIni(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="time" label="Hasta" value={fin}
          onChange={(e) => setFin(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={anadir} disabled={dias.length === 0 || ini >= fin}
          sx={{ borderColor: `${PALETTE.lantern}55`, color: PALETTE.text }}>
          Añadir a {dias.length || "los"} día{dias.length === 1 ? "" : "s"}
        </Button>
      </Stack>

      {/* 3) Resumen por día */}
      {diasConFranjas.length === 0 ? (
        <Typography variant="caption" color="text.secondary">Aún no has añadido franjas. Marca días arriba y pulsa “Añadir”.</Typography>
      ) : (
        <Stack spacing={1}>
          {diasConFranjas.map(([wd, nombre]) => (
            <Box key={wd} sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              <Typography variant="body2" sx={{ minWidth: 86, fontWeight: 600 }}>{nombre}</Typography>
              {franjasDe(wd).map((f, i) => (
                <Chip key={i} label={`${f.inicio} – ${f.fin}`} onDelete={() => quitar(wd, i)}
                  deleteIcon={<DeleteIcon />} sx={{ background: `${PALETTE.lantern}18`, border: `1px solid ${PALETTE.lantern}44` }} />
              ))}
            </Box>
          ))}
          <Typography variant="caption" sx={{ color: PALETTE.sage }}>
            Total: {h}h{mm ? ` ${mm}min` : ""} a la semana (usaremos ~80% para dejar margen).
          </Typography>
        </Stack>
      )}
    </Box>
  );
}
