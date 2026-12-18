import { Box, Typography } from "@mui/material";
import { PALETTE } from "../designTokens";
import { COMPANEROS } from "../temas";
import { Sprite } from "./Companero";
import { SpriteGuia } from "./Guia";

const FONDOS_MAPA = {
  estrellas: "radial-gradient(circle at 30% 30%, #2b3a6b, #0d1226)",
  bosque: "linear-gradient(160deg, #1d3b2a, #0f1e17)",
  volcan: "linear-gradient(160deg, #4a1d16, #1c0d0a)",
  oceano: "linear-gradient(160deg, #123a55, #08192a)",
};

/** Vista previa de un objeto de la tienda, segun su categoria. */
export function Vista({ cat, id, item, companeroActual = "slime" }) {
  const caja = { height: 56, display: "flex", alignItems: "center", justifyContent: "center" };

  if (cat === "tema") {
    const orden = ["twilight", "panel", "lantern", "sage", "text"];
    return (
      <Box sx={{ display: "flex", borderRadius: 1.5, overflow: "hidden", height: 46, border: `1px solid ${PALETTE.goldLine}` }}>
        {orden.map((k) => <Box key={k} sx={{ flex: 1, background: item.colores[k] }} />)}
      </Box>
    );
  }
  if (cat === "companero") {
    return <Box sx={caja}><Sprite tipo={item.tipo} color={item.color} tam={52} /></Box>;
  }
  if (cat === "accesorio") {
    const c = COMPANEROS[companeroActual] || COMPANEROS.slime;
    return <Box sx={caja}><Sprite tipo={c.tipo || "slime"} color={c.color || "#6FB58C"} accesorio={id} tam={52} /></Box>;
  }
  if (cat === "marco") {
    return (
      <Box sx={caja}>
        <Box sx={{
          width: 74, height: 44, borderRadius: 1.5,
          border: `${item.borde || "1px solid"} ${item.color || PALETTE.goldLine}`,
          boxShadow: item.glow ? `0 0 12px ${item.color}66` : "none",
          background: PALETTE.panel,
        }} />
      </Box>
    );
  }
  if (cat === "mapa") {
    return (
      <Box sx={{ ...caja, borderRadius: 1.5, border: `1px solid ${PALETTE.goldLine}`,
        background: FONDOS_MAPA[item.fondo] || `linear-gradient(160deg, ${PALETTE.dusk}, ${PALETTE.twilight})` }} />
    );
  }
  if (cat === "guia") {
    return <Box sx={{ ...caja, height: 74 }}><SpriteGuia clase={item.clase} tam={72} animado={false} /></Box>;
  }
  if (cat === "titulo") {
    return (
      <Box sx={caja}>
        <Typography sx={{ fontFamily: '"Fraunces", serif', color: PALETTE.goldSoft, fontSize: 18 }}>{item.nombre}</Typography>
      </Box>
    );
  }
  return null;
}

export { FONDOS_MAPA };
