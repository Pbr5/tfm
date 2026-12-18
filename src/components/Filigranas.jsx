import { Box } from "@mui/material";
import { PALETTE } from "../designTokens";

const PATH = "M2 10V3a1 1 0 0 1 1-1h7M4 4c5 1 6 3 6 6";

function Esquina({ sx }) {
  return (
    <Box component="svg" viewBox="0 0 24 24" fill="none" stroke={PALETTE.lantern} strokeWidth={1.4}
      sx={{ position: "absolute", width: 20, height: 20, opacity: 0.6, pointerEvents: "none", ...sx }}>
      <path d={PATH} />
    </Box>
  );
}

// Cuatro filigranas en las esquinas. El contenedor padre debe ser position:relative.
export default function Filigranas() {
  return (
    <>
      <Esquina sx={{ top: 6, left: 6 }} />
      <Esquina sx={{ top: 6, right: 6, transform: "scaleX(-1)" }} />
      <Esquina sx={{ bottom: 6, left: 6, transform: "scaleY(-1)" }} />
      <Esquina sx={{ bottom: 6, right: 6, transform: "scale(-1,-1)" }} />
    </>
  );
}
