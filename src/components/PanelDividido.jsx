import { useRef, useState, useEffect } from "react";
import { Box, useMediaQuery, useTheme } from "@mui/material";

// Dos paneles lado a lado con un separador que puedes arrastrar para dar mas o menos
// sitio a cada uno (p. ej. PDF grande y cuaderno estrecho, o al reves). En movil se apilan.
// pctInicial = % de ancho del panel izquierdo al empezar.
export default function PanelDividido({ izquierda, derecha, pctInicial = 65, min = 25, max = 85 }) {
  const theme = useTheme();
  const esMovil = useMediaQuery(theme.breakpoints.down("md"));
  const [pct, setPct] = useState(pctInicial);
  const cont = useRef(null);
  const arrastrando = useRef(false);

  useEffect(() => {
    const mover = (e) => {
      if (!arrastrando.current || !cont.current) return;
      const x = e.touches ? e.touches[0].clientX : e.clientX;
      const r = cont.current.getBoundingClientRect();
      let p = ((x - r.left) / r.width) * 100;
      setPct(Math.min(max, Math.max(min, p)));
      if (e.cancelable) e.preventDefault();
    };
    const soltar = () => {
      arrastrando.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    window.addEventListener("mousemove", mover);
    window.addEventListener("mouseup", soltar);
    window.addEventListener("touchmove", mover, { passive: false });
    window.addEventListener("touchend", soltar);
    return () => {
      window.removeEventListener("mousemove", mover);
      window.removeEventListener("mouseup", soltar);
      window.removeEventListener("touchmove", mover);
      window.removeEventListener("touchend", soltar);
    };
  }, [min, max]);

  const agarrar = () => {
    arrastrando.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  if (esMovil) {
    return (
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <Box sx={{ minWidth: 0 }}>{izquierda}</Box>
        <Box sx={{ minWidth: 0 }}>{derecha}</Box>
      </Box>
    );
  }

  return (
    <Box ref={cont} sx={{ display: "flex", alignItems: "stretch", width: "100%" }}>
      <Box sx={{ width: `${pct}%`, minWidth: 0 }}>{izquierda}</Box>
      <Box onMouseDown={agarrar} onTouchStart={agarrar} title="Arrastra para ajustar"
        sx={{
          flex: "0 0 12px", cursor: "col-resize", alignSelf: "stretch",
          display: "flex", alignItems: "center", justifyContent: "center",
          "&:hover .barra": { background: "#ffffff66" },
        }}>
        <Box className="barra" sx={{ width: 4, height: 48, borderRadius: 2, background: "#ffffff30", transition: "background .15s" }} />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>{derecha}</Box>
    </Box>
  );
}
