import { useEffect, useRef, useState } from "react";
import { Box, Typography, Paper, Checkbox, Collapse, IconButton, LinearProgress, Button } from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMoreRounded";

import { PALETTE } from "../designTokens";
import { calcularColumnas, finesSinSolape } from "../lib/solapamiento";

const COLORES = { lantern: PALETTE.lantern, sage: PALETTE.sage, cielo: "#7FB5E8", rosa: "#E88AB0", lila: "#B98AE0" };
const H_INI = 6, H_FIN = 24;
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const aMin = (hhmm) => { if (!hhmm) return null; const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

// Vista de día a pantalla completa, con horas al lateral y línea de "ahora".
export default function VistaDia({ dia, tareas, onAbrir, onCrearEnHora, onMarcar, onMarcarPaso, onMover }) {
  const [abierta, setAbierta] = useState(null);
  const scrollRef = useRef(null);
  const [ahora, setAhora] = useState(new Date());

  const conHora = tareas.filter((t) => t.hora_inicio);
  // Alto de hora ADAPTATIVO: si el dia esta muy apretado, lo agrandamos para que todo sea legible (con scroll).
  const horaAlto = (() => {
    const ini = conHora.map((t) => aMin(t.hora_inicio)).filter((x) => x != null).sort((a, b) => a - b);
    let sep = 60;
    for (let i = 1; i < ini.length; i++) sep = Math.min(sep, Math.max(6, ini[i] - ini[i - 1]));
    return Math.max(60, Math.min(150, Math.round(42 / (sep / 60)))); // un hueco de "sep" min mide >= ~42px
  })();

  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      const h = Math.max(H_INI, new Date().getHours() - 1);
      scrollRef.current.scrollTop = (h - H_INI) * horaAlto;
    }
  }, [dia, horaAlto]);

  const horas = [];
  for (let h = H_INI; h <= H_FIN; h++) horas.push(h);
  const cols = calcularColumnas(conHora);
  const fines = finesSinSolape(conHora, cols);
  const sinHora = tareas.filter((t) => !t.hora_inicio);

  // --- Arrastrar una tarea para moverla de hora (iman a 5 min; distingue clic de arrastre) ---
  const aHHMM = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;
  const arrRef = useRef(null);
  const [arr, setArr] = useState(null);
  const [modoSel, setModoSel] = useState(false);
  const [sel, setSel] = useState(() => new Set());
  useEffect(() => {
    const mv = (e) => {
      const a = arrRef.current; if (!a) return;
      const y = e.touches ? e.touches[0].clientY : e.clientY;
      a.dy = y - a.startY;
      if (Math.abs(a.dy) > 4) a.moved = true;
      setArr({ ids: a.ids, dy: a.dy });
      if (e.cancelable) e.preventDefault();
    };
    const up = () => {
      document.body.style.userSelect = "";
      const a = arrRef.current; if (!a) return;
      arrRef.current = null; setArr(null);
      if (!a.moved) {
        if (modoSel) setSel((prev) => { const n = new Set(prev); n.has(a.id) ? n.delete(a.id) : n.add(a.id); return n; });
        else onAbrir?.(a.t);
        return;
      }
      const delta = Math.round((a.dy / horaAlto * 60) / 5) * 5;
      if (delta !== 0 && onMover) {
        for (const it of a.items) {
          const nueva = Math.max(H_INI * 60, Math.min(H_FIN * 60 - it.dur, it.iniM + delta));
          onMover(it.t, aHHMM(nueva), aHHMM(nueva + it.dur));
        }
      }
    };
    window.addEventListener("mousemove", mv);
    window.addEventListener("mouseup", up);
    window.addEventListener("touchmove", mv, { passive: false });
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("mousemove", mv);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("touchmove", mv);
      window.removeEventListener("touchend", up);
    };
  }, [horaAlto, onAbrir, onMover, modoSel]);
  const empezarArr = (e, t) => {
    document.body.style.userSelect = "none";
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    const iniM = aMin(t.hora_inicio);
    const dur = Math.max(10, (aMin(t.hora_fin) || iniM + 30) - iniM);
    const grupo = modoSel && sel.has(t.id) && sel.size > 0;
    const items = grupo
      ? tareas.filter((x) => sel.has(x.id) && x.hora_inicio).map((x) => {
          const im = aMin(x.hora_inicio);
          return { t: x, iniM: im, dur: Math.max(10, (aMin(x.hora_fin) || im + 30) - im) };
        })
      : [{ t, iniM, dur }];
    arrRef.current = { id: t.id, startY: y, dy: 0, moved: false, items, ids: items.map((it) => it.t.id) };
    setArr({ ids: items.map((it) => it.t.id), dy: 0 });
  };
  const esHoy = dia === isoLocal(new Date());
  const minAhora = ahora.getHours() * 60 + ahora.getMinutes();
  const topAhora = ((minAhora - H_INI * 60) / 60) * horaAlto;

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1, flexWrap: "wrap" }}>
        <Button size="small" variant={modoSel ? "contained" : "outlined"}
          onClick={() => { setModoSel((v) => !v); setSel(new Set()); }}
          sx={{ textTransform: "none" }}>
          {modoSel ? "Salir de selección" : "Mover varias"}
        </Button>
        {modoSel && (
          <Typography variant="caption" color="text.secondary">
            {sel.size} seleccionada(s) · toca para elegir, arrastra una para mover todas juntas
          </Typography>
        )}
      </Box>
      {sinHora.length > 0 && (
        <Box sx={{ mb: 1, flexShrink: 0 }}>
          <Typography variant="caption" sx={{ color: PALETTE.textMuted, pl: 1 }}>Sin hora</Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 0.5 }}>
            {sinHora.map((t) => {
              const col = COLORES[t.color] || PALETTE.lantern;
              return (
                <Paper key={t.id} onClick={() => onAbrir(t)} elevation={0} sx={{
                  px: 1.2, py: 0.6, cursor: "pointer", border: `1px solid ${PALETTE.goldLine}`,
                  borderLeft: `3px solid ${col}`, opacity: t.hecha ? 0.55 : 1,
                }}>
                  <Typography variant="body2" sx={{ textDecoration: t.hecha ? "line-through" : "none" }}>{t.titulo}</Typography>
                </Paper>
              );
            })}
          </Box>
        </Box>
      )}

      <Box ref={scrollRef} sx={{ height: 560, position: "relative", overflowY: "auto",
        border: `1px solid ${PALETTE.goldLine}`, borderRadius: 2 }}>
        <Box sx={{ position: "relative", height: (H_FIN - H_INI) * horaAlto + 20 }}>
          {horas.map((h, i) => (
            <Box key={h} onClick={() => onCrearEnHora?.(`${String(h).padStart(2, "0")}:00`)}
              sx={{ position: "absolute", top: i * horaAlto, left: 0, right: 0, height: horaAlto,
                borderTop: `1px solid ${PALETTE.text}12`, cursor: "pointer",
                "&:hover": { background: `${PALETTE.lantern}08` } }}>
              <Typography variant="caption" sx={{ position: "absolute", top: -8, left: 8, color: PALETTE.textMuted, background: PALETTE.panel, px: 0.5 }}>
                {String(h).padStart(2, "0")}:00
              </Typography>
            </Box>
          ))}

          {esHoy && topAhora >= 0 && topAhora <= (H_FIN - H_INI) * horaAlto && (
            <Box sx={{ position: "absolute", top: topAhora, left: 56, right: 0, zIndex: 3, pointerEvents: "none" }}>
              <Box sx={{ height: 2, background: "#E8563F" }} />
              <Box sx={{ position: "absolute", left: -6, top: -4, width: 10, height: 10, borderRadius: "50%", background: "#E8563F" }} />
            </Box>
          )}

          {conHora.map((t) => {
            const ini = aMin(t.hora_inicio);
            const fin = fines[t.id] ?? (aMin(t.hora_fin) || ini + 45);
            const top = ((ini - H_INI * 60) / 60) * horaAlto;
            const alto = Math.max(10, ((fin - ini) / 60) * horaAlto - 2);
            const col = COLORES[t.color] || PALETTE.lantern;
            const info = cols[t.id] || { col: 0, columnas: 1 };
            const anchoCol = 100 / info.columnas;
            const arrastrando = arr?.ids?.includes(t.id);
            const dMin = arrastrando ? Math.round((arr.dy / horaAlto * 60) / 5) * 5 : 0;
            const iniDst = Math.max(H_INI * 60, Math.min(H_FIN * 60 - (fin - ini), ini + dMin));
            // el area de bloques va de 60px al borde derecho; repartimos por columnas dentro de esa area
            return (
              <Paper key={t.id}
                onMouseDown={(e) => { e.stopPropagation(); empezarArr(e, t); }}
                onTouchStart={(e) => { e.stopPropagation(); empezarArr(e, t); }}
                elevation={0} sx={{
                position: "absolute", top: top + (arr?.ids?.includes(t.id) ? arr.dy : 0), height: alto, overflow: "hidden",
                left: `calc(60px + (100% - 70px) * ${info.col * anchoCol / 100})`,
                width: `calc((100% - 70px) * ${anchoCol / 100} - 4px)`,
                background: `${col}22`,
                border: (modoSel && sel.has(t.id)) ? `2px solid ${PALETTE.lantern}` : `1px solid ${col}`,
                borderLeft: `4px solid ${col}`,
                borderRadius: 1.5, px: 1, py: 0.4, touchAction: "none", userSelect: "none",
                cursor: arr?.ids?.includes(t.id) ? "grabbing" : "grab",
                zIndex: arr?.ids?.includes(t.id) ? 6 : 2,
                boxShadow: arr?.ids?.includes(t.id) ? "0 8px 20px rgba(0,0,0,0.45)" : "none",
                opacity: t.hecha ? 0.55 : 1,
              }}>
                <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.2, textDecoration: t.hecha ? "line-through" : "none" }}>{t.titulo}</Typography>
                <Typography variant="caption" sx={{ color: arrastrando ? PALETTE.lantern : PALETTE.textMuted, fontWeight: arrastrando ? 700 : 400 }}>
                  {arrastrando
                    ? `→ ${aHHMM(iniDst)}`
                    : `${t.hora_inicio?.slice(0, 5)}${t.hora_fin ? `–${t.hora_fin.slice(0, 5)}` : ""}`}
                </Typography>
              </Paper>
            );
          })}
        </Box>
      </Box>

      {/* Lista de tareas del dia con checks y micro-pasos (satisfaccion de ir marcando) */}
      {tareas.length > 0 && onMarcar && (
        <Box sx={{ mt: 2 }}>
          <Typography variant="overline" sx={{ color: PALETTE.goldSoft }}>Ir marcando lo hecho</Typography>
          {(() => {
            const hechas = tareas.filter((t) => t.hecha).length;
            return (
              <LinearProgress variant="determinate" value={tareas.length ? (hechas / tareas.length) * 100 : 0}
                sx={{ height: 6, borderRadius: 3, mb: 1, mt: 0.5, backgroundColor: `${PALETTE.text}14`,
                  "& .MuiLinearProgress-bar": { borderRadius: 3, backgroundColor: PALETTE.sage } }} />
            );
          })()}
          <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
            {tareas.map((t) => {
              const col = COLORES[t.color] || PALETTE.lantern;
              const subs = t.subtareas || [];
              const subsHechas = subs.filter((x) => x.hecha).length;
              const open = abierta === t.id;
              return (
                <Paper key={t.id} elevation={0} sx={{ border: `1px solid ${PALETTE.goldLine}`, borderLeft: `4px solid ${col}`, opacity: t.hecha ? 0.6 : 1 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, px: 1, py: 0.5 }}>
                    <Checkbox checked={t.hecha} onChange={() => onMarcar(t)}
                      sx={{ color: col, "&.Mui-checked": { color: col }, p: 0.5 }} />
                    <Typography sx={{ flex: 1, textDecoration: t.hecha ? "line-through" : "none" }}>
                      {t.hora_inicio ? t.hora_inicio.slice(0, 5) + "  " : ""}{t.titulo}
                    </Typography>
                    {subs.length > 0 && (
                      <>
                        <Typography variant="caption" sx={{ color: PALETTE.textMuted }}>{subsHechas}/{subs.length}</Typography>
                        <IconButton size="small" onClick={() => setAbierta(open ? null : t.id)} sx={{ color: PALETTE.textMuted }}>
                          <ExpandMoreIcon sx={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
                        </IconButton>
                      </>
                    )}
                    <Typography variant="caption" onClick={() => onAbrir(t)} sx={{ cursor: "pointer", color: PALETTE.textMuted, px: 0.5 }}>editar</Typography>
                  </Box>
                  <Collapse in={open}>
                    <Box sx={{ pl: 4, pr: 1.5, pb: 1 }}>
                      {subs.map((x, i) => (
                        <Box key={i} sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                          <Checkbox size="small" checked={x.hecha} onChange={() => onMarcarPaso(t, i)}
                            sx={{ color: PALETTE.textMuted, "&.Mui-checked": { color: PALETTE.sage }, p: 0.5 }} />
                          <Typography variant="body2" sx={{ textDecoration: x.hecha ? "line-through" : "none", opacity: x.hecha ? 0.6 : 1 }}>
                            {x.texto}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                  </Collapse>
                </Paper>
              );
            })}
          </Box>
        </Box>
      )}
    </Box>
  );
}
