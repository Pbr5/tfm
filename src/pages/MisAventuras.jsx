import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box, Typography, Button, Card, CardActionArea, CardContent, Stack, IconButton, Chip,
  LinearProgress, CircularProgress, Tooltip, TextField, Dialog, DialogTitle, DialogContent, DialogActions,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import { listarAventuras, borrarAventura, crearAventura } from "../lib/almacen";
import { misAsignaciones, unirseAClase, misClases, alumnosDeClase } from "../lib/clases";
import { useAuth } from "../lib/auth";
import { planificarExamen, marcarExtras } from "../lib/generar";
import { volcarExamenAPlanificador, ocupadasPara } from "../lib/tareas";
import FranjasSemana from "../components/FranjasSemana";
import { PALETTE } from "../designTokens";
import Filigranas from "../components/Filigranas";

const TIPO_LABEL = { plan: "Plan de estudio", examen: "Preparar examen", problemas: "Problemas" };

// Duracion total estimada de una aventura (suma de minutos de sus misiones) y su formato.
const duracionMin = (ms) => (ms || []).reduce((a, m) => a + (Number(m.minutos_estimados) || 0), 0);
const fmtDur = (min) => { const h = Math.floor(min / 60), mm = min % 60; return `${h ? h + " h " : ""}${mm ? mm + " min" : ""}`.trim() || "—"; };
const fmtFecha = (f) => { try { return new Date(f + "T00:00:00").toLocaleDateString("es-ES", { day: "2-digit", month: "long" }); } catch { return f; } };

const aMinMA = (s) => { const [h, m] = (s || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
// Franjas por defecto (L-V 16:00-21:00) si el alumno no pone nada.
const FPD_DEFECTO = { 1: [{ inicio: "16:00", fin: "21:00" }], 2: [{ inicio: "16:00", fin: "21:00" }], 3: [{ inicio: "16:00", fin: "21:00" }], 4: [{ inicio: "16:00", fin: "21:00" }], 5: [{ inicio: "16:00", fin: "21:00" }] };
const hayFranjas = (fpd) => Object.values(fpd || {}).some((a) => Array.isArray(a) && a.length);
// Minutos de estudio disponibles de "desde" a "hasta" con franjas POR DÍA de la semana (80% de margen).
function capacidadHasta(desdeISO, hastaISO, franjasPorDia) {
  const fpd = franjasPorDia || {};
  const minWd = {};
  for (const wd of Object.keys(fpd)) minWd[wd] = (fpd[wd] || []).reduce((s, f) => s + Math.max(0, aMinMA(f.fin) - aMinMA(f.inicio)), 0) * 0.8;
  let total = 0;
  const d = new Date(desdeISO + "T00:00:00"), fin = new Date((hastaISO || desdeISO) + "T00:00:00");
  while (d <= fin) { total += minWd[d.getDay()] || 0; d.setDate(d.getDate() + 1); }
  return total;
}

export default function MisAventuras() {
  const nav = useNavigate();
  const { esProfesor } = useAuth();
  const [codigo, setCodigo] = useState("");
  const [uniendo, setUniendo] = useState(false);
  const [aventuras, setAventuras] = useState([]);
  const [asignadas, setAsignadas] = useState([]);
  const [clases, setClases] = useState([]);       // overview del profesor
  const [asignsAll, setAsignsAll] = useState([]); // todas las asignaciones (para contar)
  const [cargando, setCargando] = useState(true);
  const [asigElegida, setAsigElegida] = useState(null); // asignada que se va a empezar
  const [franjasPorDia, setFranjasPorDia] = useState({}); // { getDay: [{inicio,fin}] }
  const [minPlan, setMinPlan] = useState(50);
  const [nDias, setNDias] = useState(1);
  const [empezando, setEmpezando] = useState(false);

  const recargar = async () => {
    const [mias, asigns] = await Promise.all([listarAventuras(), misAsignaciones()]);
    setAventuras(mias);
    setAsignsAll(asigns);
    // Solo mostramos las asignadas que el alumno aun no ha empezado (no tiene copia propia)
    const titulosMios = new Set(mias.map((a) => a.titulo));
    setAsignadas(asigns.filter((a) => !titulosMios.has(a.titulo)));
    // Profesor: resumen de sus clases (nº alumnos y nº aventuras asignadas)
    if (esProfesor) {
      try {
        const cl = await misClases();
        const info = await Promise.all(cl.map(async (c) => ({
          ...c,
          nAlumnos: (await alumnosDeClase(c.id)).length,
          nAventuras: asigns.filter((a) => a.clase_id === c.id).length,
        })));
        setClases(info);
      } catch { setClases([]); }
    }
  };

  // Depende de esProfesor: al cargar, el perfil puede tardar en resolverse. Sin esta
  // dependencia la pagina se pintaba antes de saber el rol y salia vacia a veces.
  useEffect(() => {
    let vivo = true;
    (async () => { setCargando(true); await recargar(); if (vivo) setCargando(false); })();
    return () => { vivo = false; };
  }, [esProfesor]);

  const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  // Al empezar una asignada, el ALUMNO pone SUS franjas (el profesor no las decide). Abrimos el dialogo.
  const empezarAsignada = (asig) => {
    setFranjasPorDia({});
    setMinPlan(Number(asig.data?.plan?.tiempo) || 50);
    setNDias(1);
    setAsigElegida(asig);
  };

  // Confirmar: crea la aventura del alumno y la mete en SU planificador con las franjas que ha puesto.
  const empezarConHoras = async () => {
    const asig = asigElegida; if (!asig) return;
    const tipo = asig.data?.plan?.tipo || asig.data?.aventura?.tipo || "plan";
    const esExamen = tipo === "examen";
    if (esExamen && !hayFranjas(franjasPorDia)) { return; } // el examen necesita franjas
    setEmpezando(true);
    try {
      const hoy = hoyLocal();
      const ms = asig.data?.misiones || [];
      const limite = asig.data?.plan?.fecha_examen; // fecha del examen o fecha limite (teoria/ejercicios)
      const fpdUsar = hayFranjas(franjasPorDia) ? franjasPorDia : FPD_DEFECTO;
      const fecha_inicio = esExamen ? (asig.data?.plan?.fecha_inicio || hoy) : hoy;
      let fecha_examen = limite;
      if (!fecha_examen) { const f = new Date(); f.setDate(f.getDate() + 60); fecha_examen = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`; }

      let misiones = ms, orden = ms;
      if (!esExamen) {
        if (limite) {
          const totalMin = capacidadHasta(hoy, limite, fpdUsar);
          misiones = marcarExtras(ms, totalMin > 0 ? totalMin : 999999);
        } else {
          misiones = ms.map((m) => ({ ...m, esExtra: false }));
        }
        orden = [...misiones.filter((m) => !m.esExtra), ...misiones.filter((m) => m.esExtra)];
      }

      const data = { ...asig.data, misiones, plan: { ...(asig.data?.plan || {}), autoPlan: true }, asignacion_id: asig.id };
      const nueva = await crearAventura({ data, tipo, titulo: asig.titulo || "Aventura" });
      try {
        const ocupadas = await ocupadasPara({ desde: fecha_inicio, hasta: fecha_examen || undefined, exceptoAventura: nueva.id });
        const { colocadas, aviso } = await planificarExamen({ misiones: orden, fecha_inicio, fecha_examen, franjas: [], franjasPorDia: fpdUsar, ocupadas });
        await volcarExamenAPlanificador(nueva.id, colocadas || []);
        if (aviso) {
          alert(limite
            ? "Con estas horas puede que no llegues a todo antes de la fecha límite. Lo más importante se coloca primero; el resto queda como extra opcional. Amplía tus franjas o días si quieres cubrirlo todo."
            : aviso);
        }
      } catch (e) { console.warn("No se pudo volcar al planificador:", e?.message); }
      setAsigElegida(null);
      nav(`/aventura/${nueva.id}`);
    } catch (e) {
      alert("No se pudo empezar la aventura: " + (e?.message || e));
    } finally { setEmpezando(false); }
  };

  const unirme = async () => {
    if (!codigo.trim()) return;
    setUniendo(true);
    try { await unirseAClase(codigo.trim()); setCodigo(""); await recargar(); }
    catch (e) { alert(e?.message || "No se pudo unir. Revisa el código con tu profesor."); }
    finally { setUniendo(false); }
  };

  const borrar = async (e, id) => {
    e.stopPropagation();
    if (!window.confirm("¿Seguro que quieres borrar esta aventura?")) return;
    try {
      await borrarAventura(id);
      await recargar();
    } catch (err) {
      alert("No se pudo borrar: " + (err?.message || err));
    }
  };

  if (cargando) {
    return <Box sx={{ display: "flex", justifyContent: "center", p: 8 }}><CircularProgress /></Box>;
  }

  // ===== VISTA DEL PROFESOR: resumen de clases y de lo asignado (no "asignadas por tu profesor") =====
  if (esProfesor) {
    const recientes = [...asignsAll].slice(0, 6);
    return (
      <Box sx={{ p: { xs: 2.5, md: 4 }, px: { xs: 2.5, md: 6 }, width: "100%", mx: "auto" }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2, flexWrap: "wrap", width: "100%", mb: 0.5 }}>
          <Typography variant="h3" sx={{ flex: "1 1 auto", minWidth: 0 }}>Resumen</Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => nav("/profesor")}
            sx={{ flexShrink: 0, whiteSpace: "nowrap", height: 44, alignSelf: "center" }}>
            Nueva aventura
          </Button>
        </Box>
        <Typography color="text.secondary" sx={{ mb: 4 }}>Tus clases y lo que has asignado de un vistazo.</Typography>

        {clases.length === 0 ? (
          <Card sx={{ p: 4, textAlign: "center" }}>
            <Typography variant="h6" sx={{ mb: 1 }}>Crea tu primera clase</Typography>
            <Typography color="text.secondary" sx={{ mb: 3 }}>
              Las aventuras se crean y se asignan a una clase. Empieza creando una en la sección Profesor.
            </Typography>
            <Button variant="contained" onClick={() => nav("/profesor")}>Ir a Profesor</Button>
          </Card>
        ) : (
          <>
            <Typography variant="overline" sx={{ color: PALETTE.lantern }}>Tus clases</Typography>
            <Box sx={{ mt: 1, mb: 4, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))", gap: 2.5 }}>
              {clases.map((c) => (
                <Card key={c.id} sx={{ position: "relative", "&:hover": { borderColor: `${PALETTE.lantern}66` } }}>
                  <Filigranas />
                  <CardActionArea onClick={() => nav(`/profesor/clase/${c.id}`)}>
                    <CardContent>
                      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                        <Typography variant="h6">{c.nombre}</Typography>
                        <Chip size="small" label={c.codigo}
                          sx={{ fontFamily: '"Cinzel", serif', letterSpacing: 1.5, fontWeight: 700, background: `${PALETTE.lantern}22`, border: `1px solid ${PALETTE.lantern}55` }} />
                      </Stack>
                      <Stack direction="row" spacing={2}>
                        <Typography variant="body2" color="text.secondary">👥 {c.nAlumnos} alumno{c.nAlumnos === 1 ? "" : "s"}</Typography>
                        <Typography variant="body2" color="text.secondary">📚 {c.nAventuras} aventura{c.nAventuras === 1 ? "" : "s"}</Typography>
                      </Stack>
                    </CardContent>
                  </CardActionArea>
                </Card>
              ))}
            </Box>

            {recientes.length > 0 && (
              <>
                <Typography variant="overline" sx={{ color: PALETTE.lantern }}>Aventuras asignadas recientemente</Typography>
                <Stack spacing={1.5} sx={{ mt: 1 }}>
                  {recientes.map((a) => (
                    <Card key={a.id} sx={{ position: "relative" }}>
                      <Filigranas />
                      <CardActionArea onClick={() => nav(`/profesor/clase/${a.clase_id}`)}>
                        <CardContent sx={{ py: 1.5 }}>
                          <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                            <Box>
                              <Typography variant="subtitle1">{a.titulo}</Typography>
                              <Typography variant="body2" color="text.secondary">
                                {a.clases?.nombre || "Clase"} · {a.data?.misiones?.length || 0} misiones
                                {a.data?.plan?.fecha_examen ? ` · hasta el ${fmtFecha(a.data.plan.fecha_examen)}` : ""}
                              </Typography>
                            </Box>
                            <Chip size="small" label={TIPO_LABEL[a.data?.aventura?.tipo] || a.data?.aventura?.tipo || "Aventura"} />
                          </Stack>
                        </CardContent>
                      </CardActionArea>
                    </Card>
                  ))}
                </Stack>
              </>
            )}
          </>
        )}
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 2.5, md: 4 }, px: { xs: 2.5, md: 6 }, width: "100%", mx: "auto" }}>
      <Typography variant="h3" sx={{ mb: 0.5 }}>Mis aventuras</Typography>
      <Typography color="text.secondary" sx={{ mb: 4 }}>Aquí verás las aventuras que te asigne tu profesor.</Typography>

      {/* Asignadas por el profesor */}
      {asignadas.length > 0 && (
        <Box sx={{ mb: 4 }}>
          <Typography variant="overline" sx={{ color: PALETTE.lantern }}>Asignadas por tu profesor</Typography>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {asignadas.map((a) => {
              const dur = duracionMin(a.data?.misiones);
              const lim = a.data?.plan?.fecha_examen;
              return (
              <Card key={a.id} sx={{ position: "relative", border: `1px solid ${PALETTE.lantern}55` }}>
                <Filigranas />
                <CardContent>
                  <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 2 }}>
                    <Box sx={{ flex: 1, minWidth: 220 }}>
                      <Typography variant="h6">{a.titulo}</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        {a.clases?.nombre} · {TIPO_LABEL[a.data?.aventura?.tipo] || "Aventura"}
                      </Typography>
                      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
                        {dur > 0 && <Chip size="small" label={`Duración ~${fmtDur(dur)}`} sx={{ background: `${PALETTE.sage}22` }} />}
                        {lim
                          ? <Chip size="small" color="warning" variant="outlined" label={`Fecha límite: ${fmtFecha(lim)}`} />
                          : <Chip size="small" variant="outlined" label="Sin fecha límite" />}
                      </Stack>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
                        Tu profe te ha asignado esta aventura. {lim ? `Dale a "Empezar" y elige cuándo estudiarla; la reparto hasta el ${fmtFecha(lim)}.` : 'Dale a "Empezar" y elige cuándo estudiarla a tu ritmo.'}
                      </Typography>
                    </Box>
                    <Button variant="contained" onClick={() => empezarAsignada(a)} sx={{ whiteSpace: "nowrap" }}>
                      Empezar
                    </Button>
                  </Stack>
                </CardContent>
              </Card>
            );})}
          </Stack>
        </Box>
      )}

      {aventuras.length === 0 ? (
        asignadas.length > 0 ? null : (
          <Card sx={{ p: 4, textAlign: "center" }}>
            <Typography variant="h6" sx={{ mb: 1 }}>Prepara un examen o únete a tu clase</Typography>
            <Typography color="text.secondary" sx={{ mb: 2 }}>
              Sube el material de tu examen y te hago un plan de estudio. Y con el código de tu profe, ves lo que te asigne.
            </Typography>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => nav("/nueva")} sx={{ mb: 3 }}>
              Preparar un examen
            </Button>
            <Stack direction="row" spacing={1} sx={{ justifyContent: "center", maxWidth: 380, mx: "auto" }}>
              <TextField size="small" label="Código de clase" value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())} />
              <Button variant="outlined" onClick={unirme} disabled={uniendo || !codigo.trim()}>
                {uniendo ? "..." : "Unirme"}
              </Button>
            </Stack>
          </Card>
        )
      ) : (
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 440px), 1fr))", gap: 2.5 }}>
          {aventuras.map((a) => {
            const total = a.data?.misiones?.length || 0;
            const hechas = a.progreso?.length || 0;
            const pct = total ? Math.round((hechas / total) * 100) : 0;
            return (
              <Card key={a.id} sx={{
                position: "relative", overflow: "hidden",
                transition: "transform .15s ease, border-color .2s ease",
                "&:hover": { transform: "translateY(-2px)", borderColor: `${PALETTE.lantern}66` },
                "&::before": {
                  content: '""', position: "absolute", left: 0, top: 0, bottom: 0, width: 4,
                  background: PALETTE.lantern, opacity: 0.85,
                },
              }}>
                <Filigranas />
                <CardActionArea onClick={() => nav(`/aventura/${a.id}`)} sx={{ pr: 7 }}>
                  <CardContent sx={{ pl: 3 }}>
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
                      <Typography variant="h6">{a.titulo || "Aventura"}</Typography>
                      <Chip size="small" label={TIPO_LABEL[a.tipo] || a.tipo} />
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                      {hechas}/{total} misiones · {new Date(a.creada).toLocaleDateString()}
                    </Typography>
                    <LinearProgress variant="determinate" value={pct} sx={{
                      height: 7, borderRadius: 3, backgroundColor: "#ffffff14",
                      "& .MuiLinearProgress-bar": { borderRadius: 3, backgroundColor: PALETTE.sage },
                    }} />
                  </CardContent>
                </CardActionArea>
                <Tooltip title="Borrar aventura">
                  <IconButton onClick={(e) => borrar(e, a.id)} size="small"
                    sx={{
                      position: "absolute", top: 12, right: 12, color: PALETTE.textMuted,
                      "&:hover": { color: "#E8908F", background: "#E8908F1a" },
                    }} aria-label="Borrar">
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Card>
            );
          })}
        </Box>
      )}
      <Dialog open={!!asigElegida} onClose={() => setAsigElegida(null)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontFamily: '"Fraunces", serif' }}>Pon tus horas de estudio</DialogTitle>
        <DialogContent>
          {asigElegida && (() => {
            const tot = (asigElegida.data?.misiones || []).reduce((a, m) => a + (Number(m.minutos_estimados) || 0), 0);
            const h = Math.floor(tot / 60), mm = tot % 60;
            const dur = tot ? `Son unas ${h ? h + " h " : ""}${mm ? mm + " min" : ""} en total. ` : "";
            const lim = asigElegida.data?.plan?.fecha_examen;
            const texto = dur + (lim
              ? `Es para el ${lim}. Elige cuándo puedes estudiar y lo reparto hasta esa fecha (te aviso si no llegas).`
              : "Elige cuándo puedes estudiar y lo reparto a tu ritmo, sin pisar lo que ya tengas.");
            return <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{texto}</Typography>;
          })()}
          <FranjasSemana value={franjasPorDia} onChange={setFranjasPorDia} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAsigElegida(null)}>Cancelar</Button>
          <Button variant="contained" onClick={empezarConHoras} disabled={empezando}>
            {empezando ? "Preparando..." : "Empezar"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
