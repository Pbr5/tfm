import { useMemo, useState, useEffect, useRef, Fragment } from "react";
import {
  Box, Typography, LinearProgress, Paper, Tooltip, Stack, Switch, FormControlLabel,
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Chip, CircularProgress,
} from "@mui/material";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import { SpriteGuia } from "./Guia";
import { PALETTE, BLOOM } from "../designTokens";
import { aventura as EJEMPLO, XP_POR_NIVEL } from "../data/aventura";
import VistaFoco from "./VistaFoco";

const STEP_X = 165;   // separacion horizontal entre nodos
const BAND_H = 340;   // alto de la banda del mapa
const PAD = 90;
const NODE = 68;

function calcularPuntos(n) {
  const totalW = PAD * 2 + Math.max(0, n - 1) * STEP_X;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const x = PAD + i * STEP_X;
    const amp = (BAND_H / 2 - 70) * 0.85;
    const y = BAND_H / 2 + (i % 2 === 0 ? amp : -amp);
    pts.push({ x, y });
  }
  return { totalW, pts };
}

function caminoSVG(pts) {
  if (!pts.length) return "";
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const mx = (pts[i - 1].x + pts[i].x) / 2;
    const my = (pts[i - 1].y + pts[i].y) / 2;
    d += ` Q ${pts[i - 1].x} ${pts[i - 1].y} ${mx} ${my}`;
  }
  const last = pts[pts.length - 1];
  return d + ` L ${last.x} ${last.y}`;
}

function Particulas({ activo }) {
  if (!activo) return null;
  const dots = Array.from({ length: 14 });
  return (
    <Box sx={{
      position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none",
      "@keyframes flota": {
        "0%": { transform: "translateY(20px)", opacity: 0 },
        "25%": { opacity: 0.8 },
        "100%": { transform: "translateY(-70px)", opacity: 0 },
      },
    }}>
      {dots.map((_, i) => {
        const left = Math.random() * 100;
        const delay = Math.random() * 3;
        const dur = 3 + Math.random() * 3;
        const size = 4 + Math.random() * 5;
        const col = i % 2 ? PALETTE.lantern : PALETTE.sage;
        return (
          <Box key={i} sx={{
            position: "absolute", bottom: 0, left: `${left}%`, width: size, height: size,
            borderRadius: "50%", background: col, boxShadow: `0 0 8px ${col}`,
            animation: `flota ${dur}s ease-in ${delay}s infinite`,
          }} />
        );
      })}
    </Box>
  );
}

const FONDOS_MAPA = {
  estrellas: "radial-gradient(circle at 25% 15%, #2b3a6b 0%, #16204a 45%, #0b1020 100%)",
  bosque: "linear-gradient(180deg, #244a33 0%, #16301f 55%, #0d1e14 100%)",
  volcan: "linear-gradient(180deg, #5a241a 0%, #331410 55%, #180b08 100%)",
  oceano: "linear-gradient(180deg, #10496b 0%, #0b2f4a 55%, #071a2b 100%)",
};

export default function MapaAventura({ data = EJEMPLO, completadasIniciales = [], onProgreso, onRecompensa, onEvento, onSalir, hayMasTandas = false, infoTandas = null, onContinuarTanda, pdfUrl = null, anotaciones = {}, onAnotar, cuaderno = "", onCuaderno, pizarra = [], onPizarra, guia = "mago", fondoMapa = null, teoriaApoyo = "", plan = null, pdfsUrls = {} }) {
  const misiones = data?.misiones || [];
  const [completadas, setCompletadas] = useState(completadasIniciales);
  const [dialogo, setDialogo] = useState(data?.aventura?.arco_narrativo?.llamada || "");
  const [lowStim, setLowStim] = useState(false);
  const [generandoTanda, setGenerandoTanda] = useState(false);
  const [estadoTanda, setEstadoTanda] = useState("");
  const yaEstabaCompleta = completadasIniciales.length === misiones.length && misiones.length > 0;
  const [finCerrado, setFinCerrado] = useState(yaEstabaCompleta);
  const [misionAbierta, setMisionAbierta] = useState(null);
  const dialogoRef = useRef(null);

  const continuar = async () => {
    if (!onContinuarTanda) return;
    setGenerandoTanda(true);
    setEstadoTanda("Preparando la siguiente parte...");
    try {
      await onContinuarTanda((mensaje) => setEstadoTanda(mensaje));
    } catch (e) {
      setEstadoTanda("No se pudo generar la siguiente parte. Intentalo de nuevo.");
      setTimeout(() => setEstadoTanda(""), 3000);
    } finally {
      setGenerandoTanda(false);
    }
  };

  useEffect(() => {
    if (lowStim) return;
    const el = dialogoRef.current;
    if (!el) return;
    el.style.transition = "none";
    el.style.filter = "brightness(1.18)";
    const id = requestAnimationFrame(() => {
      el.style.transition = "filter .45s ease";
      el.style.filter = "brightness(1)";
    });
    return () => cancelAnimationFrame(id);
  }, [dialogo, lowStim]);

  const done = useMemo(() => new Set(completadas), [completadas]);

  const xp = useMemo(
    () => misiones.filter((m) => done.has(m.id)).reduce((s, m) => s + m.xp, 0),
    [done, misiones]
  );
  const nivel = Math.floor(xp / XP_POR_NIVEL) + 1;
  const xpEnNivel = xp % XP_POR_NIVEL;

  const habilidades = useMemo(() => {
    const acc = {};
    Object.keys(BLOOM).forEach((k) => (acc[k] = 0));
    misiones.forEach((m) => { if (done.has(m.id)) acc[m.habilidad_bloom] = (acc[m.habilidad_bloom] || 0) + 1; });
    return acc;
  }, [done, misiones]);

  // Dia actual del plan de examen (1 = primer dia). Las misiones de dias futuros se bloquean
  // hasta que llega su fecha, para respetar la practica distribuida.
  const diaActual = useMemo(() => {
    if (!plan?.fecha_inicio) return null;
    const inicio = new Date(plan.fecha_inicio + "T00:00:00");
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const dif = Math.floor((hoy - inicio) / 86400000);
    return Math.max(1, dif + 1); // dia 1 el primer dia
  }, [plan]);

  const estadoDe = (m) => {
    if (done.has(m.id)) return "completada";
    const reqOk = (m.requiere || []).every((r) => done.has(r));
    if (!reqOk) return "bloqueada";
    // Bloqueo por dia: si la mision es de un dia posterior al de hoy, aun no toca
    if (diaActual != null && m.dia && m.dia > diaActual) return "futura";
    return "disponible";
  };

  const siguienteId = useMemo(() => {
    const disp = misiones.find((m) => estadoDe(m) === "disponible");
    return disp ? disp.id : null;
  }, [done, misiones]);

  const { totalW, pts } = useMemo(() => calcularPuntos(misiones.length), [misiones.length]);
  const d = useMemo(() => caminoSVG(pts), [pts]);
  const fraccionHecha = misiones.length ? completadas.length / misiones.length : 0;
  const completado = misiones.length > 0 && completadas.length === misiones.length;

  const abrirMision = (m) => {
    const st = estadoDe(m);
    if (st === "bloqueada") return;
    if (st === "futura") {
      const cuando = m.dia && diaActual ? `en ${m.dia - diaActual} dia(s)` : "mas adelante";
      setDialogo(`Esta parte es para el dia ${m.dia}. Vuelve ${cuando} para estudiarla; hoy toca lo de hoy. 🌱`);
      return;
    }
    setMisionAbierta(m);
  };

  const completar = (m) => {
    if (done.has(m.id)) return;
    const nuevas = [...completadas, m.id];
    const setNuevas = new Set(nuevas);
    const xpNuevo = misiones.filter((x) => setNuevas.has(x.id)).reduce((s, x) => s + x.xp, 0);
    const nivelNuevo = Math.floor(xpNuevo / XP_POR_NIVEL) + 1;
    let msg = m.dialogo_completar || `¡Mision completada! +${m.xp} XP.`;
    if (nivelNuevo > nivel) msg += `\n¡Nivel ${nivelNuevo}! Tu cerebro sube de rango.`;
    if (nuevas.length === misiones.length && misiones.length > 0) msg = data?.aventura?.arco_narrativo?.retorno || "";
    setCompletadas(nuevas);
    setDialogo(msg);
    if (onProgreso) onProgreso(nuevas);
    if (onRecompensa) onRecompensa(m);
    if (onEvento) onEvento("mision", { titulo: m.titulo, paginas: [m.pagina_inicio, m.pagina_fin] });
  };

  return (
    <Box sx={{
      height: "100%", overflow: "hidden", display: "flex", flexDirection: "column",
      color: PALETTE.text,
      background: lowStim
        ? PALETTE.twilight
        : (fondoMapa && FONDOS_MAPA[fondoMapa])
          ? FONDOS_MAPA[fondoMapa]
          : `radial-gradient(1200px 700px at 50% -15%, ${PALETTE.horizon}, ${PALETTE.twilight} 62%)`,
    }}>
      {/* HUD superior */}
      <Box sx={{ px: 3, py: 1.5, borderBottom: "1px solid #ffffff14", background: `${PALETTE.twilight}CC`, backdropFilter: "blur(8px)" }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center", maxWidth: 960, mx: "auto", flexWrap: "wrap" }}>
          <Box sx={{ mr: 1 }}>
            <Typography variant="h6" sx={{ lineHeight: 1 }}>{data?.aventura?.titulo || "Aventura"}</Typography>
            <Typography variant="caption" sx={{ color: PALETTE.textMuted }}>Nivel {nivel} · Guardado automatico</Typography>
          </Box>
          <Box sx={{ flex: 1, minWidth: 140 }}>
            <LinearProgress variant="determinate" value={xpEnNivel} sx={{
              height: 10, borderRadius: 5, backgroundColor: "#ffffff1a",
              "& .MuiLinearProgress-bar": { borderRadius: 5, backgroundColor: PALETTE.lantern },
            }} />
            <Typography variant="caption" sx={{ color: PALETTE.textMuted }}>{xpEnNivel} / {XP_POR_NIVEL} XP</Typography>
          </Box>
          <Stack direction="row" spacing={1.2}>
            {Object.entries(BLOOM).map(([k, v]) => (
              <Tooltip key={k} title={`${v.label}: ${habilidades[k] || 0}`}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.4, opacity: habilidades[k] ? 1 : 0.35 }}>
                  <Box sx={{ width: 12, height: 12, borderRadius: "50%", background: v.color,
                    boxShadow: habilidades[k] && !lowStim ? `0 0 8px ${v.color}` : "none" }} />
                  <Typography variant="caption">{habilidades[k] || 0}</Typography>
                </Box>
              </Tooltip>
            ))}
          </Stack>
          <Tooltip title="Reduce animaciones y brillos para distraerse menos">
            <FormControlLabel sx={{ ml: 0 }}
              control={<Switch checked={lowStim} onChange={(e) => setLowStim(e.target.checked)} size="small" />}
              label={<Typography variant="caption" sx={{ color: PALETTE.textMuted }}>Modo calma</Typography>} />
          </Tooltip>
        </Stack>
      </Box>

      {/* Mapa (horizontal: avanzas hacia la derecha) */}
      <Box sx={{ flex: 1, overflowX: "auto", overflowY: "hidden", display: "flex", alignItems: "center", px: 2 }}>
        <Box sx={{ position: "relative", width: totalW, height: BAND_H, flexShrink: 0, mx: "auto" }}>
          <Box component="svg" width={totalW} height={BAND_H} sx={{ position: "absolute", inset: 0 }}>
            <path d={d} fill="none" stroke="#00000033" strokeWidth={26} strokeLinecap="round" strokeLinejoin="round" />
            <path d={d} fill="none" stroke={PALETTE.trailDim} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />
            <path d={d} fill="none" stroke={PALETTE.trail} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round"
              pathLength={1} strokeDasharray="1" strokeDashoffset={1 - fraccionHecha}
              style={{ transition: "stroke-dashoffset .6s ease" }} />
            <path d={d} fill="none" stroke={lowStim ? "#ffffff22" : "#ffffff55"} strokeWidth={2} strokeDasharray="2 11" strokeLinecap="round" />
          </Box>

          {misiones.map((m, i) => {
            const st = estadoDe(m);
            const bloom = BLOOM[m.habilidad_bloom] || { label: "", color: "#fff" };
            const p = pts[i];
            const esSiguiente = m.id === siguienteId;
            const bg = st === "completada" ? PALETTE.sage : st === "disponible" ? PALETTE.panel : PALETTE.slate;
            const borde = st === "completada" ? PALETTE.sage : esSiguiente ? PALETTE.lantern : st === "futura" ? `${PALETTE.lantern}55` : "#ffffff33";
            const opacidadNodo = st === "futura" ? 0.5 : 1;
            return (
              <Fragment key={m.id}>
                <Tooltip arrow title={<><b>{m.titulo}</b><br />{m.resumen}</>}>
                  <Box
                    onClick={() => abrirMision(m)}
                    role="button"
                    aria-label={m.titulo}
                    tabIndex={st === "bloqueada" ? -1 : 0}
                    onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && st !== "bloqueada") { e.preventDefault(); abrirMision(m); } }}
                    sx={{
                      position: "absolute", left: p.x - NODE / 2, top: p.y - NODE / 2, width: NODE, height: NODE,
                      borderRadius: "50%", background: bg, border: `3px solid ${borde}`, opacity: opacidadNodo,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      cursor: st === "bloqueada" ? "default" : "pointer",
                      color: st === "bloqueada" ? PALETTE.textMuted : "#0e1122",
                      boxShadow: "0 6px 18px #00000055",
                      transition: "transform .15s ease, box-shadow .3s ease",
                      outline: "none",
                      "&:hover": st !== "bloqueada" ? { transform: "scale(1.08)" } : {},
                      "&:focus-visible": { boxShadow: `0 0 0 4px ${PALETTE.lantern}` },
                      animation: esSiguiente && !lowStim ? "pulso 2.2s ease-in-out infinite" : "none",
                      "@keyframes pulso": {
                        "0%,100%": { boxShadow: `0 0 0 4px ${PALETTE.lantern}22, 0 6px 18px #00000055` },
                        "50%": { boxShadow: `0 0 0 14px ${PALETTE.lantern}00, 0 6px 18px #00000055` },
                      },
                      "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                    }}>
                    <Box sx={{ position: "absolute", inset: -3, borderRadius: "50%",
                      border: `3px solid ${bloom.color}`, opacity: st === "bloqueada" ? 0.25 : (lowStim ? 0.6 : 0.9), pointerEvents: "none" }} />
                    {st === "completada"
                      ? <CheckRoundedIcon />
                      : st === "bloqueada"
                        ? <LockRoundedIcon fontSize="small" />
                        : <Typography sx={{ fontFamily: '"Fraunces", serif', fontWeight: 800, fontSize: 22,
                          color: "#FFFFFF", textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 2px rgba(0,0,0,0.9)" }}>{i + 1}</Typography>}
                  </Box>
                </Tooltip>

                {/* Titulo visible bajo el nodo */}
                <Typography sx={{
                  position: "absolute", left: p.x - 80, top: p.y + NODE / 2 + 8, width: 160,
                  textAlign: "center", fontSize: 12.5, lineHeight: 1.25, fontWeight: 600, pointerEvents: "none",
                  color: st === "bloqueada" ? PALETTE.slate : PALETTE.text,
                  textShadow: "0 1px 5px rgba(8,12,20,0.95), 0 0 2px rgba(8,12,20,0.9)",
                  display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden",
                }}>
                  {m.titulo}
                  {m.esExtra ? <><br /><span style={{ fontSize: 10, opacity: 0.85 }}>✦ extra opcional</span></> : null}
                </Typography>

                {/* Rotulo de dia (solo en la primera mision de cada jornada) */}
                {m.dia && (i === 0 || m.dia !== misiones[i - 1]?.dia) && (
                  <Typography sx={{
                    position: "absolute", left: p.x - 70, top: p.y - NODE / 2 - 26, width: 140,
                    textAlign: "center", fontFamily: '"Cinzel", serif', fontSize: 12, letterSpacing: 1.5,
                    color: PALETTE.lantern, pointerEvents: "none",
                  }}>
                    Dia {m.dia}
                  </Typography>
                )}
              </Fragment>
            );
          })}

          {/* Nodo fantasma: insinua que vienen mas capitulos (aventura por partes) */}
          {hayMasTandas && misiones.length > 0 && pts[misiones.length - 1] && (() => {
            const ult = pts[misiones.length - 1];
            const pf = { x: ult.x + STEP_X, y: ult.y };
            return (
              <>
                <svg style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none", overflow: "visible" }}>
                  <path d={`M ${ult.x} ${ult.y} Q ${(ult.x + pf.x) / 2} ${ult.y - 40} ${pf.x} ${pf.y}`}
                    fill="none" stroke={`${PALETTE.lantern}66`} strokeWidth="4" strokeDasharray="2 12" strokeLinecap="round" />
                </svg>
                <Box sx={{
                  position: "absolute", left: pf.x - NODE / 2, top: pf.y - NODE / 2, width: NODE, height: NODE,
                  borderRadius: "50%", border: `3px dashed ${PALETTE.lantern}88`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: PALETTE.lantern, background: `${PALETTE.panel}66`,
                  animation: lowStim ? "none" : "latir 2s ease-in-out infinite",
                  "@keyframes latir": { "0%,100%": { opacity: 0.5 }, "50%": { opacity: 1 } },
                }}>
                  <Typography sx={{ fontSize: 26, fontWeight: 800, lineHeight: 0.5 }}>…</Typography>
                </Box>
                <Typography sx={{
                  position: "absolute", left: pf.x - 75, top: pf.y + NODE / 2 + 6, width: 150,
                  textAlign: "center", fontSize: 12, lineHeight: 1.2, pointerEvents: "none", color: PALETTE.lantern,
                }}>
                  {generandoTanda ? "Preparando..." : "Mas capitulos"}
                </Typography>
              </>
            );
          })()}
        </Box>
      </Box>

      {/* Continuar con la siguiente parte (aventura por tandas) */}
      {hayMasTandas && (
        <Box sx={{ mx: "auto", mb: 1, mt: 1, width: "min(960px, 94%)" }}>
          <Paper elevation={0} sx={{
            p: 2, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, flexWrap: "wrap",
            background: `${PALETTE.panel}F0`, border: `1px solid ${PALETTE.lantern}55`, borderRadius: 3,
          }}>
            <Box>
              <Typography variant="subtitle2" sx={{ color: PALETTE.lantern }}>
                Aventura por partes{infoTandas ? ` · parte ${infoTandas.actual} de ${infoTandas.total}` : ""}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {generandoTanda ? (estadoTanda || "Generando...") : "Cuando termines esta parte, continua con la siguiente."}
              </Typography>
            </Box>
            <Button variant="contained" onClick={continuar} disabled={generandoTanda}
              startIcon={generandoTanda ? <CircularProgress size={16} color="inherit" /> : null}
              sx={{ whiteSpace: "nowrap", flexShrink: 0 }}>
              {generandoTanda ? "Generando..." : "Continuar con la siguiente parte"}
            </Button>
          </Paper>
        </Box>
      )}
      <Paper elevation={0} ref={dialogoRef} sx={{
        mx: "auto", mb: 2, mt: 1, width: "min(960px, 94%)", p: 2, display: "flex", gap: 2, alignItems: "center",
        background: `${PALETTE.panel}F0`, border: "1px solid #ffffff1f", borderRadius: 4, backdropFilter: "blur(8px)",
      }}>
        <Box sx={{
          width: 88, height: 88, flexShrink: 0, borderRadius: 3, overflow: "hidden",
          background: `linear-gradient(160deg, ${PALETTE.dusk}, ${PALETTE.twilight})`,
          border: `2px solid ${PALETTE.lantern}66`,
          display: "flex", alignItems: "flex-end", justifyContent: "center",
        }}>
          <SpriteGuia clase={guia} tam={84} animado={!lowStim} />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle2" sx={{ color: PALETTE.lantern }}>Guia</Typography>
          <Typography variant="body2" sx={{ whiteSpace: "pre-line" }}>{dialogo}</Typography>
        </Box>
      </Paper>

      {/* Vista Foco de la mision (pantalla propia, cubre el mapa) */}
      {misionAbierta && (
        <VistaFoco
          key={misionAbierta.id}
          mision={misionAbierta}
          lowStim={lowStim}
          yaCompletada={done.has(misionAbierta.id)}
          onVolver={() => setMisionAbierta(null)}
          onCompletar={() => { completar(misionAbierta); setMisionAbierta(null); }}
          onEvento={onEvento}
          pdfUrl={(misionAbierta.pdfRuta && pdfsUrls[misionAbierta.pdfRuta]) || pdfUrl}
          pdfOffset={misionAbierta.pdfOffset || 0}
          anotaciones={anotaciones}
          onAnotar={onAnotar}
          cuaderno={cuaderno}
          onCuaderno={onCuaderno}
          pizarra={pizarra}
          onPizarra={onPizarra}
          teoriaApoyo={teoriaApoyo}
          instruccion={data?.plan?.instruccionProfesor || plan?.instruccionProfesor || ""}
        />
      )}

      {/* Celebracion de fin de aventura */}
      <Dialog open={completado && !finCerrado && !misionAbierta} onClose={() => setFinCerrado(true)} maxWidth="xs" fullWidth
        PaperProps={{ sx: { position: "relative", overflow: "hidden", background: PALETTE.panel, border: `1px solid ${PALETTE.lantern}55`, borderRadius: 4 } }}>
        <Particulas activo={!lowStim} />
        <DialogTitle sx={{ textAlign: "center", fontFamily: '"Fraunces", serif', color: PALETTE.lantern, fontSize: 26, pt: 3 }}>
          ¡Aventura completada!
        </DialogTitle>
        <DialogContent sx={{ textAlign: "center", position: "relative", zIndex: 1 }}>
          <Typography sx={{ mb: 2.5, whiteSpace: "pre-line" }}>{data?.aventura?.arco_narrativo?.retorno || ""}</Typography>
          <Stack spacing={0.5} sx={{ mb: 2 }}>
            <Typography variant="body2" color="text.secondary">Misiones: {completadas.length}/{misiones.length}</Typography>
            <Typography variant="body2" color="text.secondary">XP total: {xp} · Nivel {nivel}</Typography>
          </Stack>
          <Stack direction="row" sx={{ justifyContent: "center", flexWrap: "wrap", gap: 1 }}>
            {Object.entries(BLOOM).filter(([k]) => habilidades[k] > 0).map(([k, v]) => (
              <Chip key={k} size="small" label={`${v.label} +${habilidades[k]}`}
                sx={{ background: `${v.color}22`, border: `1px solid ${v.color}66`, color: PALETTE.text }} />
            ))}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ justifyContent: "center", pb: 3, gap: 1, position: "relative", zIndex: 1 }}>
          <Button onClick={() => setFinCerrado(true)}>Ver el mapa</Button>
          {onSalir && <Button variant="contained" onClick={onSalir}>Mis aventuras</Button>}
        </DialogActions>
      </Dialog>
    </Box>
  );
}
