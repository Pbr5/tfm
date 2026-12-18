import { useEffect, useRef, useState } from "react";
import { Box, IconButton, Tooltip, Stack, Typography } from "@mui/material";
import CreateIcon from "@mui/icons-material/CreateRounded";
import AutoFixNormalIcon from "@mui/icons-material/AutoFixNormalRounded";
import UndoIcon from "@mui/icons-material/UndoRounded";
import DeleteSweepIcon from "@mui/icons-material/DeleteSweepRounded";
import NavigateBeforeIcon from "@mui/icons-material/NavigateBeforeRounded";
import NavigateNextIcon from "@mui/icons-material/NavigateNextRounded";
import AddIcon from "@mui/icons-material/AddRounded";
import { PALETTE } from "../designTokens";

const COLORES = ["#1C1020", "#E23D3D", "#D9A441", "#6FB58C", "#5B8DEF", "#B884E0"];
const GROSORES = [0.003, 0.006, 0.011];
const RADIO_GOMA = 0.02;

// Relacion de aspecto de la pizarra (como una hoja apaisada)
const RATIO = 0.72;

// Acepta el formato nuevo (array de paginas) y el viejo (array de trazos suelto)
function normalizarPaginas(v) {
  if (!Array.isArray(v) || v.length === 0) return [[]];
  // formato viejo: array de trazos (objetos con points)
  if (v[0] && !Array.isArray(v[0]) && v[0].points) return [v];
  return v.map((pag) => (Array.isArray(pag) ? pag : []));
}

/**
 * Pizarra en blanco de VARIAS PAGINAS para escribir a mano (dedo, Apple Pencil o raton).
 * Los trazos se guardan normalizados (0..1) para que se vean igual en cualquier pantalla.
 * paginas: array de paginas; cada pagina es un array de { color, width, points: [[x,y],...] }
 */
export default function Pizarra({ paginas: paginasProp = [[]], onCambio, altura = 460, llenar = false }) {
  const [paginas, setPaginas] = useState(() => normalizarPaginas(paginasProp));
  const [idx, setIdx] = useState(0);
  const trazos = paginas[idx] || [];
  const wrapRef = useRef(null);
  const hojaRef = useRef(null);
  const canvasRef = useRef(null);
  const [color, setColor] = useState(COLORES[0]);
  const [grosor, setGrosor] = useState(GROSORES[1]);
  const [borrando, setBorrando] = useState(false);

  const trazosRef = useRef(trazos);
  const paginasRef = useRef(paginas);
  const historia = useRef([]);
  const activo = useRef(null);
  const pendiente = useRef(null);

  useEffect(() => { paginasRef.current = paginas; trazosRef.current = paginas[idx] || []; repintar(); /* eslint-disable-next-line */ }, [paginas, idx]);

  const avisar = (nuevos) => {
    trazosRef.current = nuevos;
    const nuevasPags = paginasRef.current.map((p, i) => (i === idx ? nuevos : p));
    paginasRef.current = nuevasPags;
    setPaginas(nuevasPags);
    repintar();
    if (pendiente.current) clearTimeout(pendiente.current);
    pendiente.current = setTimeout(() => onCambio?.(nuevasPags), 900);
  };
  useEffect(() => () => {
    if (pendiente.current) { clearTimeout(pendiente.current); onCambio?.(paginasRef.current); }
    // eslint-disable-next-line
  }, []);

  const anadirPagina = () => {
    const nuevas = [...paginasRef.current, []];
    paginasRef.current = nuevas;
    setPaginas(nuevas);
    setIdx(nuevas.length - 1);
    historia.current = [];
    onCambio?.(nuevas);
  };
  const irPagina = (n) => { setIdx(Math.min(Math.max(n, 0), paginas.length - 1)); historia.current = []; };

  // Ajusta el tamano real del canvas al contenedor (nitido con devicePixelRatio)
  const ajustar = () => {
    const cv = canvasRef.current;
    const cont = hojaRef.current || wrapRef.current;
    if (!cv || !cont) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = cont.clientWidth;
    const h = llenar ? Math.max(120, cont.clientHeight) : altura;
    cv.width = w * dpr; cv.height = h * dpr;
    cv.style.width = "100%"; cv.style.height = llenar ? "100%" : `${h}px`;
    repintar();
  };
  useEffect(() => {
    ajustar();
    let ro;
    const cont = hojaRef.current;
    if (llenar && typeof ResizeObserver !== "undefined" && cont) {
      ro = new ResizeObserver(ajustar);
      ro.observe(cont);
    }
    window.addEventListener("resize", ajustar);
    return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", ajustar); };
    // eslint-disable-next-line
  }, [altura, llenar]);

  const pintarTrazo = (ctx, t, w, h) => {
    if (!t.points?.length) return;
    ctx.save();
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.strokeStyle = t.color;
    ctx.lineWidth = (t.width || 0.006) * w;
    ctx.beginPath();
    t.points.forEach(([nx, ny], i) => {
      const x = nx * w, y = ny * h;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    if (t.points.length === 1) { const [nx, ny] = t.points[0]; ctx.lineTo(nx * w + 0.1, ny * h + 0.1); }
    ctx.stroke();
    ctx.restore();
  };

  const repintar = () => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    (trazosRef.current || []).forEach((t) => pintarTrazo(ctx, t, cv.width, cv.height));
  };

  const norm = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };

  const empujar = () => {
    historia.current.push(JSON.parse(JSON.stringify(trazosRef.current || [])));
    if (historia.current.length > 30) historia.current.shift();
  };

  const onDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = norm(e);
    empujar();
    if (borrando) { borrarEn(p); return; }
    activo.current = { color, width: grosor, points: [p] };
  };
  const onMove = (e) => {
    if (borrando) { if (e.buttons) borrarEn(norm(e)); return; }
    if (!activo.current) return;
    const p = norm(e);
    activo.current.points.push(p);
    const cv = canvasRef.current;
    const ctx = cv.getContext("2d");
    const n = activo.current.points.length;
    if (n >= 2) pintarTrazo(ctx, { ...activo.current, points: [activo.current.points[n - 2], activo.current.points[n - 1]] }, cv.width, cv.height);
  };
  const onUp = () => {
    if (!activo.current) return;
    const nuevos = [...(trazosRef.current || []), activo.current];
    activo.current = null;
    avisar(nuevos);
  };
  const borrarEn = ([nx, ny]) => {
    const actuales = trazosRef.current || [];
    const quedan = actuales.filter((t) => !(t.points || []).some(([x, y]) => Math.hypot(x - nx, y - ny) < RADIO_GOMA));
    if (quedan.length !== actuales.length) avisar(quedan);
  };
  const deshacer = () => {
    if (!historia.current.length) return;
    avisar(historia.current.pop());
  };
  const limpiar = () => { empujar(); avisar([]); };

  return (
    <Box ref={wrapRef} sx={{ width: "100%", ...(llenar ? { height: "100%", display: "flex", flexDirection: "column" } : {}) }}>
      {/* Herramientas */}
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.5, mb: 1 }}>
        <Tooltip title="Lapiz">
          <IconButton size="small" onClick={() => setBorrando(false)}
            sx={{ color: !borrando ? PALETTE.twilight : PALETTE.text, background: !borrando ? PALETTE.lantern : "transparent" }}>
            <CreateIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Goma">
          <IconButton size="small" onClick={() => setBorrando(true)}
            sx={{ color: borrando ? PALETTE.twilight : PALETTE.text, background: borrando ? PALETTE.lantern : "transparent" }}>
            <AutoFixNormalIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", ml: 0.5 }}>
          {COLORES.map((c) => (
            <Box key={c} onClick={() => { setColor(c); setBorrando(false); }}
              sx={{ width: 18, height: 18, borderRadius: "50%", cursor: "pointer", background: c,
                border: `2px solid ${color === c && !borrando ? PALETTE.text : "transparent"}`, boxShadow: "0 0 0 1px #00000040" }} />
          ))}
        </Stack>

        <Box sx={{ width: "1px", height: 20, background: PALETTE.goldLine, mx: 0.5 }} />

        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
          {GROSORES.map((g, i) => (
            <Tooltip key={g} title={["Fino", "Medio", "Grueso"][i]}>
              <Box onClick={() => { setGrosor(g); setBorrando(false); }}
                sx={{ width: 26, height: 26, borderRadius: "50%", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                  border: `2px solid ${grosor === g ? PALETTE.text : "transparent"}`,
                  background: grosor === g ? "#ffffff14" : "transparent" }}>
                <Box sx={{ width: [6, 10, 15][i], height: [6, 10, 15][i], borderRadius: "50%", background: borrando ? PALETTE.textMuted : color }} />
              </Box>
            </Tooltip>
          ))}
        </Stack>

        <Box sx={{ flex: 1 }} />
        <Tooltip title="Deshacer"><IconButton size="small" onClick={deshacer} sx={{ color: PALETTE.text }}><UndoIcon fontSize="small" /></IconButton></Tooltip>
        <Tooltip title="Borrar todo"><IconButton size="small" onClick={limpiar} sx={{ color: PALETTE.textMuted }}><DeleteSweepIcon fontSize="small" /></IconButton></Tooltip>
      </Box>

      {/* Hoja */}
      <Box ref={hojaRef} sx={{
        borderRadius: 2, overflow: "hidden", border: `1px solid ${PALETTE.goldLine}`,
        background: "#FCF8EF", boxShadow: "0 4px 18px rgba(0,0,0,0.3)", lineHeight: 0,
        backgroundImage: "repeating-linear-gradient(#FCF8EF 0px, #FCF8EF 31px, #DCD3C0 32px)",
        ...(llenar ? { flex: 1, minHeight: 0 } : {}),
      }}>
        <canvas ref={canvasRef}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}
          style={{ display: "block", width: "100%", height: llenar ? "100%" : "auto", touchAction: "none", cursor: borrando ? "cell" : "crosshair" }} />
      </Box>
      {/* Navegacion de paginas */}
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 1, mt: 1 }}>
        <IconButton size="small" onClick={() => irPagina(idx - 1)} disabled={idx === 0} sx={{ color: PALETTE.text }}>
          <NavigateBeforeIcon fontSize="small" />
        </IconButton>
        <Typography variant="body2" sx={{ color: PALETTE.textMuted, minWidth: 84, textAlign: "center", lineHeight: 1 }}>
          Hoja {idx + 1} / {paginas.length}
        </Typography>
        <IconButton size="small" onClick={() => irPagina(idx + 1)} disabled={idx >= paginas.length - 1} sx={{ color: PALETTE.text }}>
          <NavigateNextIcon fontSize="small" />
        </IconButton>
        <Tooltip title="Anadir hoja nueva">
          <IconButton size="small" onClick={anadirPagina} sx={{ color: PALETTE.lantern }}>
            <AddIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>

      <Typography variant="caption" sx={{ color: PALETTE.textMuted, display: "block", mt: 0.5, textAlign: "center" }}>
        Escribe con el dedo, el lapiz o el raton. Se guarda solo.
      </Typography>
    </Box>
  );
}
