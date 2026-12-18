import { useEffect, useRef, useState } from "react";
import { Box, Typography, Paper } from "@mui/material";
import { PALETTE } from "../designTokens";
import { calcularColumnas, finesSinSolape } from "../lib/solapamiento";

const COLORES = { lantern: PALETTE.lantern, sage: PALETTE.sage, cielo: "#7FB5E8", rosa: "#E88AB0", lila: "#B98AE0" };
// Fecha local YYYY-MM-DD (NO UTC: toISOString desplaza el dia segun la zona horaria)
const iso = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
};
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const HORA_ALTO = 56, H_INI = 6, H_FIN = 24;
const aMin = (hhmm) => { if (!hhmm) return null; const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

function lunesDe(fecha) {
  const d = new Date(fecha + "T00:00:00");
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return d;
}

// --- SEMANA estilo Google Calendar: columna de horas + 7 días con rejilla y línea de ahora ---
export function VistaSemana({ dia, tareas, onIrADia, onAbrir, onCrearEnHora, onMover }) {
  const scrollRef = useRef(null);
  const [ahora, setAhora] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setAhora(new Date()), 60000); return () => clearInterval(t); }, []);
  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = (Math.max(H_INI, new Date().getHours() - 1) - H_INI) * HORA_ALTO; }, [dia]);

  const lunes = lunesDe(dia);
  const dias = Array.from({ length: 7 }, (_, i) => { const d = new Date(lunes); d.setDate(d.getDate() + i); return d; });
  const hoy = iso(new Date());
  const horas = []; for (let h = H_INI; h <= H_FIN; h++) horas.push(h);
  const minAhora = ahora.getHours() * 60 + ahora.getMinutes();
  const topAhora = ((minAhora - H_INI * 60) / 60) * HORA_ALTO;
  const hoyEnSemana = dias.some((d) => iso(d) === hoy);

  // --- Arrastrar una tarea a otra hora/dia (fantasma que sigue al cursor; iman a 5 min) ---
  const gridRef = useRef(null);
  const arrRef = useRef(null);
  const [arr, setArr] = useState(null);
  const aHHMM = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;
  useEffect(() => {
    const mv = (e) => {
      const a = arrRef.current; if (!a) return;
      const x = e.touches ? e.touches[0].clientX : e.clientX;
      const y = e.touches ? e.touches[0].clientY : e.clientY;
      a.lastX = x; a.lastY = y;
      if (Math.abs(x - a.startX) > 4 || Math.abs(y - a.startY) > 4) a.moved = true;
      setArr({ x, y, titulo: a.t.titulo, col: a.col });
      if (e.cancelable) e.preventDefault();
    };
    const up = () => {
      document.body.style.userSelect = "";
      const a = arrRef.current; if (!a) return;
      arrRef.current = null; setArr(null);
      if (!a.moved) { onAbrir?.(a.t); return; }
      const g = gridRef.current; if (!g || !onMover) return;
      const r = g.getBoundingClientRect();
      const colW = (r.width - 48) / 7;
      let ci = Math.floor((a.lastX - r.left - 48) / colW);
      ci = Math.max(0, Math.min(6, ci));
      const nuevaFecha = iso(dias[ci]);
      let min = H_INI * 60 + ((a.lastY - r.top) / HORA_ALTO) * 60;
      let nuevaIni = Math.round(min / 5) * 5;
      nuevaIni = Math.max(H_INI * 60, Math.min(H_FIN * 60 - a.dur, nuevaIni));
      onMover(a.t, aHHMM(nuevaIni), aHHMM(nuevaIni + a.dur), nuevaFecha);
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
  }, [onAbrir, onMover, dias]);
  const empezarArr = (e, t) => {
    document.body.style.userSelect = "none";
    const x = e.touches ? e.touches[0].clientX : e.clientX;
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    const iniM = aMin(t.hora_inicio);
    const dur = Math.max(10, (aMin(t.hora_fin) || iniM + 30) - iniM);
    arrRef.current = { t, startX: x, startY: y, lastX: x, lastY: y, dur, moved: false, col: COLORES[t.color] || PALETTE.lantern };
    setArr({ x, y, titulo: t.titulo, col: arrRef.current.col });
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", border: `1px solid ${PALETTE.goldLine}`, borderRadius: 2, overflow: "hidden" }}>
      {/* cabecera de días */}
      <Box sx={{ display: "grid", gridTemplateColumns: "48px repeat(7, 1fr)", borderBottom: `1px solid ${PALETTE.goldLine}`, flexShrink: 0 }}>
        <Box />
        {dias.map((d) => {
          const k = iso(d), esHoy = k === hoy;
          return (
            <Box key={k} onClick={() => onIrADia(k)} sx={{ textAlign: "center", py: 0.5, cursor: "pointer",
              borderLeft: `1px solid ${PALETTE.text}12`, background: esHoy ? `${PALETTE.lantern}14` : "transparent" }}>
              <Typography variant="caption" sx={{ color: PALETTE.textMuted, display: "block" }}>{DIAS[(d.getDay() + 6) % 7]}</Typography>
              <Typography variant="body2" sx={{ fontWeight: esHoy ? 700 : 400, color: esHoy ? PALETTE.lantern : PALETTE.text }}>{d.getDate()}</Typography>
            </Box>
          );
        })}
      </Box>

      {/* rejilla con scroll */}
      <Box ref={scrollRef} sx={{ flex: 1, overflowY: "auto" }}>
        <Box ref={gridRef} sx={{ position: "relative", display: "grid", gridTemplateColumns: "48px repeat(7, 1fr)", height: (H_FIN - H_INI) * HORA_ALTO }}>
          {/* columna de horas */}
          <Box sx={{ position: "relative" }}>
            {horas.map((h, i) => (
              <Typography key={h} variant="caption" sx={{ position: "absolute", top: i * HORA_ALTO - 6, right: 4, color: PALETTE.textMuted }}>
                {String(h).padStart(2, "0")}
              </Typography>
            ))}
          </Box>
          {/* 7 columnas de días */}
          {dias.map((d) => {
            const k = iso(d);
            const delDia = tareas.filter((t) => t.fecha === k && t.hora_inicio);
            const colsDia = calcularColumnas(delDia);
            const finesDia = finesSinSolape(delDia, colsDia);
            return (
              <Box key={k} sx={{ position: "relative", borderLeft: `1px solid ${PALETTE.text}12` }}>
                {horas.map((h, i) => (
                  <Box key={h} onClick={() => onCrearEnHora?.(k, `${String(h).padStart(2, "0")}:00`)}
                    sx={{ position: "absolute", top: i * HORA_ALTO, left: 0, right: 0, height: HORA_ALTO,
                      borderTop: `1px solid ${PALETTE.text}0d`, cursor: "pointer", "&:hover": { background: `${PALETTE.lantern}08` } }} />
                ))}
                {delDia.map((t) => {
                  const ini = aMin(t.hora_inicio);
                  const fin = finesDia[t.id] ?? (aMin(t.hora_fin) || ini + 45);
                  const top = ((ini - H_INI * 60) / 60) * HORA_ALTO;
                  const alto = Math.max(8, ((fin - ini) / 60) * HORA_ALTO - 1);
                  const col = COLORES[t.color] || PALETTE.lantern;
                  const info = colsDia[t.id] || { col: 0, columnas: 1 };
                  const anchoCol = 100 / info.columnas;
                  return (
                    <Paper key={t.id}
                      onMouseDown={(e) => { e.stopPropagation(); empezarArr(e, t); }}
                      onTouchStart={(e) => { e.stopPropagation(); empezarArr(e, t); }}
                      elevation={0} sx={{
                      position: "absolute", top, height: alto, overflow: "hidden",
                      left: `calc(${info.col * anchoCol}% + 2px)`, width: `calc(${anchoCol}% - 3px)`,
                      background: `${col}28`, borderLeft: `3px solid ${col}`, borderRadius: 1, px: 0.5,
                      cursor: "grab", touchAction: "none", userSelect: "none",
                      zIndex: 2, opacity: (arr && arrRef.current === null) ? 1 : (t.hecha ? 0.55 : 1),
                    }}>
                      <Typography variant="caption" sx={{ fontWeight: 600, lineHeight: 1.1, display: "block", fontSize: 10 }} noWrap>{t.titulo}</Typography>
                    </Paper>
                  );
                })}
              </Box>
            );
          })}
          {/* línea de ahora (atraviesa las 7 columnas) */}
          {hoyEnSemana && topAhora >= 0 && (
            <Box sx={{ position: "absolute", top: topAhora, left: 48, right: 0, height: 2, background: "#E8563F", zIndex: 3, pointerEvents: "none" }} />
          )}
        </Box>
      </Box>
    </Box>
  );
}

// --- MES con títulos de tareas visibles ---
export function VistaMes({ dia, tareas, onIrADia }) {
  const base = new Date(dia + "T00:00:00");
  const primero = new Date(base.getFullYear(), base.getMonth(), 1);
  const inicio = lunesDe(iso(primero));
  const celdas = Array.from({ length: 42 }, (_, i) => { const d = new Date(inicio); d.setDate(d.getDate() + i); return d; });
  const hoy = iso(new Date());
  const mesActual = base.getMonth();

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 0.5, mb: 0.5, flexShrink: 0 }}>
        {DIAS.map((d) => <Typography key={d} variant="caption" sx={{ textAlign: "center", color: PALETTE.textMuted }}>{d}</Typography>)}
      </Box>
      <Box sx={{ flex: 1, display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gridAutoRows: "1fr", gap: 0.5 }}>
        {celdas.map((d) => {
          const k = iso(d);
          const lista = tareas.filter((t) => t.fecha === k);
          const esHoy = k === hoy, esDeMes = d.getMonth() === mesActual;
          return (
            <Paper key={k} elevation={0} onClick={() => onIrADia(k)} sx={{
              p: 0.5, cursor: "pointer", opacity: esDeMes ? 1 : 0.4, overflow: "hidden",
              border: `1px solid ${esHoy ? PALETTE.lantern : PALETTE.goldLine}`,
              display: "flex", flexDirection: "column", gap: 0.3,
            }}>
              <Typography variant="caption" sx={{ fontWeight: esHoy ? 700 : 400, color: esHoy ? PALETTE.lantern : PALETTE.text, flexShrink: 0 }}>
                {d.getDate()}
              </Typography>
              {lista.slice(0, 3).map((t) => {
                const col = COLORES[t.color] || PALETTE.lantern;
                return (
                  <Box key={t.id} sx={{ display: "flex", alignItems: "center", gap: 0.3, minWidth: 0 }}>
                    <Box sx={{ width: 5, height: 5, borderRadius: "50%", background: col, flexShrink: 0 }} />
                    <Typography variant="caption" noWrap sx={{ fontSize: 10, textDecoration: t.hecha ? "line-through" : "none", opacity: t.hecha ? 0.6 : 1 }}>
                      {t.titulo}
                    </Typography>
                  </Box>
                );
              })}
              {lista.length > 3 && <Typography variant="caption" sx={{ fontSize: 9, color: PALETTE.textMuted }}>+{lista.length - 3}</Typography>}
            </Paper>
          );
        })}
      </Box>
    </Box>
  );
}
