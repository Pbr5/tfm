import { useState } from "react";
import { Box, TextField, ToggleButton, ToggleButtonGroup } from "@mui/material";
import NotesIcon from "@mui/icons-material/NotesRounded";
import CreateIcon from "@mui/icons-material/CreateRounded";
import { PALETTE } from "../designTokens";
import Pizarra from "./Pizarra";

// Panel de apuntes con dos modos: TEXTO (escribir) o DIBUJAR (pizarra).
// El texto lo controla el padre (texto/onTexto) para poder exportarlo; los dibujos van a la pizarra.
export default function CuadernoPanel({ modoInicial = "texto", texto = "", onTexto, pizarra = [], onPizarra }) {
  const [modo, setModo] = useState(modoInicial);

  return (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <ToggleButtonGroup size="small" exclusive value={modo} onChange={(_e, v) => v && setModo(v)}
        sx={{
          mb: 0.75,
          "& .MuiToggleButton-root": { color: PALETTE.textMuted, border: `1px solid ${PALETTE.goldLine}`, px: 1.2, py: 0.2, textTransform: "none", fontSize: 12.5 },
          "& .Mui-selected": { color: `${PALETTE.twilight} !important`, background: `${PALETTE.lantern} !important` },
        }}>
        <ToggleButton value="texto"><NotesIcon sx={{ fontSize: 16, mr: 0.5 }} /> Texto</ToggleButton>
        <ToggleButton value="dibujar"><CreateIcon sx={{ fontSize: 16, mr: 0.5 }} /> Dibujar</ToggleButton>
      </ToggleButtonGroup>

      <Box sx={{ flex: 1, minHeight: 0 }}>
        {modo === "texto" ? (
          <TextField multiline fullWidth value={texto} onChange={(e) => onTexto?.(e.target.value)}
            placeholder="Tus apuntes (se guardan solos)..."
            sx={{ height: "100%", "& .MuiInputBase-root": { height: "100%", alignItems: "flex-start", overflow: "auto", background: "transparent", fontSize: 15, lineHeight: 1.6 } }} />
        ) : (
          <Pizarra paginas={(pizarra && pizarra.length) ? pizarra : [[]]} onCambio={onPizarra} llenar />
        )}
      </Box>
    </Box>
  );
}
