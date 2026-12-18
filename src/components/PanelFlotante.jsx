import { useRef, useState, useEffect } from "react";
import { Box, Typography, IconButton, Tooltip, Stack } from "@mui/material";
import DragIndicatorIcon from "@mui/icons-material/DragIndicatorRounded";
import RemoveIcon from "@mui/icons-material/RemoveRounded";
import OpenInFullIcon from "@mui/icons-material/OpenInFullRounded";
import { PALETTE } from "../designTokens";

const MINW = 240, MINH = 170;

// Ventanita flotante: se arrastra por la cabecera, se REDIMENSIONA por bordes/esquinas,
// y se MINIMIZA a una burbuja flotante que sigues pudiendo mover y apartar (y reabrir).
export default function PanelFlotante({ titulo, icono = null, children, tamInicial = { w: 380, h: 460 } }) {
  const anchoVentana = typeof window !== "undefined" ? window.innerWidth : 1200;
  const [pos, setPos] = useState({ x: Math.max(16, anchoVentana - tamInicial.w - 28), y: 92 });
  const [tam, setTam] = useState(tamInicial);
  const [min, setMin] = useState(false);
  const accion = useRef(null);   // "mover" | "redim"
  const dir = useRef("");
  const ini = useRef({});

  useEffect(() => {
    const alMover = (e) => {
      if (!accion.current) return;
      const x = e.touches ? e.touches[0].clientX : e.clientX;
      const y = e.touches ? e.touches[0].clientY : e.clientY;
      const dx = x - ini.current.mx, dy = y - ini.current.my;
      if (accion.current === "mover") {
        setPos({
          x: Math.min(window.innerWidth - 60, Math.max(-tam.w + 90, ini.current.px + dx)),
          y: Math.min(window.innerHeight - 44, Math.max(0, ini.current.py + dy)),
        });
      } else {
        const d = dir.current;
        let nx = ini.current.px, ny = ini.current.py, nw = ini.current.pw, nh = ini.current.ph;
        if (d.includes("e")) nw = ini.current.pw + dx;
        if (d.includes("s")) nh = ini.current.ph + dy;
        if (d.includes("w")) { nw = ini.current.pw - dx; nx = ini.current.px + dx; }
        if (d.includes("n")) { nh = ini.current.ph - dy; ny = ini.current.py + dy; }
        if (nw < MINW) { if (d.includes("w")) nx -= (MINW - nw); nw = MINW; }
        if (nh < MINH) { if (d.includes("n")) ny -= (MINH - nh); nh = MINH; }
        nw = Math.min(nw, window.innerWidth - 8);
        nh = Math.min(nh, window.innerHeight - 8);
        setPos({ x: nx, y: ny }); setTam({ w: nw, h: nh });
      }
      if (e.cancelable) e.preventDefault();
    };
    const alSoltar = () => { accion.current = null; document.body.style.userSelect = ""; };
    window.addEventListener("mousemove", alMover);
    window.addEventListener("mouseup", alSoltar);
    window.addEventListener("touchmove", alMover, { passive: false });
    window.addEventListener("touchend", alSoltar);
    return () => {
      window.removeEventListener("mousemove", alMover);
      window.removeEventListener("mouseup", alSoltar);
      window.removeEventListener("touchmove", alMover);
      window.removeEventListener("touchend", alSoltar);
    };
  }, [tam.w]);

  const empezar = (tipo, d) => (e) => {
    const x = e.touches ? e.touches[0].clientX : e.clientX;
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    accion.current = tipo; dir.current = d || "";
    ini.current = { mx: x, my: y, px: pos.x, py: pos.y, pw: tam.w, ph: tam.h };
    document.body.style.userSelect = "none";
  };

  // --- Minimizada: burbuja flotante, movible y reabrible ---
  if (min) {
    return (
      <Box onMouseDown={empezar("mover")} onTouchStart={empezar("mover")}
        sx={{
          position: "fixed", left: pos.x, top: pos.y, zIndex: 1300, cursor: "move", touchAction: "none",
          display: "flex", alignItems: "center", gap: 0.75, px: 1.25, py: 0.75, borderRadius: 6,
          background: PALETTE.dusk, border: `1px solid ${PALETTE.goldLine}`, boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
        }}>
        <DragIndicatorIcon sx={{ fontSize: 16, color: PALETTE.textMuted }} />
        {icono}
        <Typography variant="caption" sx={{ color: PALETTE.text, fontWeight: 600 }}>{titulo}</Typography>
        <Tooltip title="Abrir">
          <IconButton size="small" onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}
            onClick={() => setMin(false)} sx={{ color: PALETTE.lantern }}>
            <OpenInFullIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      </Box>
    );
  }

  // --- Abierta ---
  const G = 8;
  const tiradores = [
    { d: "n", sx: { top: -G / 2, left: G, right: G, height: G, cursor: "ns-resize" } },
    { d: "s", sx: { bottom: -G / 2, left: G, right: G, height: G, cursor: "ns-resize" } },
    { d: "e", sx: { right: -G / 2, top: G, bottom: G, width: G, cursor: "ew-resize" } },
    { d: "w", sx: { left: -G / 2, top: G, bottom: G, width: G, cursor: "ew-resize" } },
    { d: "ne", sx: { top: -G / 2, right: -G / 2, width: G * 1.6, height: G * 1.6, cursor: "nesw-resize" } },
    { d: "nw", sx: { top: -G / 2, left: -G / 2, width: G * 1.6, height: G * 1.6, cursor: "nwse-resize" } },
    { d: "se", sx: { bottom: -G / 2, right: -G / 2, width: G * 1.6, height: G * 1.6, cursor: "nwse-resize" } },
    { d: "sw", sx: { bottom: -G / 2, left: -G / 2, width: G * 1.6, height: G * 1.6, cursor: "nesw-resize" } },
  ];

  return (
    <Box sx={{
      position: "fixed", left: pos.x, top: pos.y, width: tam.w, height: tam.h, zIndex: 1300,
      display: "flex", flexDirection: "column", overflow: "visible",
      background: PALETTE.panel, border: `1px solid ${PALETTE.goldLine}`, borderRadius: 2,
      boxShadow: "0 14px 44px rgba(0,0,0,0.55)",
    }}>
      <Box onMouseDown={empezar("mover")} onTouchStart={empezar("mover")}
        sx={{
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1,
          px: 1, py: 0.5, cursor: "move", touchAction: "none", borderTopLeftRadius: 8, borderTopRightRadius: 8,
          background: PALETTE.dusk, borderBottom: `1px solid ${PALETTE.goldLine}`,
        }}>
        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ minWidth: 0 }}>
          <DragIndicatorIcon sx={{ fontSize: 18, color: PALETTE.textMuted }} />
          <Typography variant="caption" noWrap sx={{ color: PALETTE.text, fontWeight: 600 }}>{titulo}</Typography>
        </Stack>
        <Tooltip title="Minimizar (se queda flotando, lo puedes apartar)">
          <IconButton size="small" onMouseDown={(e) => e.stopPropagation()} onClick={() => setMin(true)} sx={{ color: PALETTE.textMuted }}>
            <RemoveIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, overflow: "auto", p: 1 }}>{children}</Box>

      {tiradores.map((t) => (
        <Box key={t.d} onMouseDown={empezar("redim", t.d)} onTouchStart={empezar("redim", t.d)}
          sx={{ position: "absolute", touchAction: "none", zIndex: 2, ...t.sx }} />
      ))}
    </Box>
  );
}
