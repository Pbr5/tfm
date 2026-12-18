import { Box, Typography, ToggleButton, ToggleButtonGroup } from "@mui/material";
import { PALETTE } from "../designTokens";

// Selector de dias de la semana. value = array de getDay() (0=Dom..6=Sab). Vacio = todos.
const DIAS = [["L", 1], ["M", 2], ["X", 3], ["J", 4], ["V", 5], ["S", 6], ["D", 0]];

export default function DiasSemana({ value = [], onChange, label = "¿Qué días de la semana quieres estudiar?" }) {
  return (
    <Box>
      <Typography variant="body2" sx={{ mb: 0.25, fontWeight: 600, color: PALETTE.goldSoft }}>{label}</Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
        Déjalo vacío para repartir en todos los días.
      </Typography>
      <ToggleButtonGroup value={value} onChange={(_e, v) => onChange?.(v)} size="small"
        sx={{ flexWrap: "wrap", "& .MuiToggleButton-root": { color: PALETTE.textMuted, border: `1px solid ${PALETTE.goldLine}`, px: 1.4 },
          "& .Mui-selected": { color: `${PALETTE.twilight} !important`, background: `${PALETTE.lantern} !important` } }}>
        {DIAS.map(([et, n]) => (<ToggleButton key={n} value={n}>{et}</ToggleButton>))}
      </ToggleButtonGroup>
    </Box>
  );
}
