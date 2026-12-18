import { useEffect, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  Box, Typography, Paper, Button, TextField, IconButton, Chip, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogActions, Alert, Divider,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBackRounded";
import AddIcon from "@mui/icons-material/AddRounded";
import DeleteIcon from "@mui/icons-material/DeleteOutlineRounded";
import PushPinIcon from "@mui/icons-material/PushPinRounded";
import SchoolIcon from "@mui/icons-material/SchoolRounded";
import CheckCircleIcon from "@mui/icons-material/CheckCircleRounded";
import { PALETTE } from "../designTokens";
import { useAuth } from "../lib/auth";
import {
  hilosDeClase, crearHilo, borrarHilo, marcarResuelto,
  respuestasDeHilo, responder, borrarRespuesta,
  categoriasDeClase, crearCategoria, renombrarCategoria, borrarCategoria,
} from "../lib/foro";
import SettingsIcon from "@mui/icons-material/SettingsRounded";
import { Menu, MenuItem, Tabs, Tab } from "@mui/material";

export default function Foro() {
  const { claseId } = useParams();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { user, esProfesor } = useAuth();

  const [hilos, setHilos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [catActiva, setCatActiva] = useState("todas");
  const [cargando, setCargando] = useState(true);
  const [abierto, setAbierto] = useState(null);
  const [nuevoHilo, setNuevoHilo] = useState(null);
  const [gestionCat, setGestionCat] = useState(false); // dialogo del profesor

  const cargar = async () => {
    setCargando(true);
    const [hs, cats] = await Promise.all([hilosDeClase(claseId), categoriasDeClase(claseId)]);
    setHilos(hs);
    setCategorias(cats);
    setCargando(false);
  };
  useEffect(() => { cargar(); /* eslint-disable-next-line */ }, [claseId]);

  // Si venimos con ?pregunta=... (desde el test), abrimos el editor de hilo con ese texto
  useEffect(() => {
    const pre = params.get("pregunta");
    const tema = params.get("tema");
    const av = params.get("av");
    if (pre || tema) setNuevoHilo({ titulo: tema ? `Duda sobre ${tema}` : "", cuerpo: pre || "", tema: tema || null, aventuraId: av || null });
    // eslint-disable-next-line
  }, []);

  const guardarHilo = async () => {
    if (!nuevoHilo.titulo.trim()) return;
    await crearHilo({ claseId, titulo: nuevoHilo.titulo, cuerpo: nuevoHilo.cuerpo, categoriaId: nuevoHilo.categoriaId || null, tema: nuevoHilo.tema || null, aventuraId: nuevoHilo.aventuraId || null });
    setNuevoHilo(null);
    cargar();
  };

  // hilos filtrados por la categoría activa
  const hilosFiltrados = catActiva === "todas"
    ? hilos
    : hilos.filter((h) => h.categoria_id === catActiva);
  const nombreCat = (id) => categorias.find((c) => c.id === id)?.nombre;

  if (abierto) {
    return <HiloDetalle hilo={abierto} onVolver={() => { setAbierto(null); cargar(); }}
      esProfesor={esProfesor} userId={user?.id} />;
  }

  return (
    <Box sx={{ maxWidth: 800, mx: "auto", p: { xs: 2, md: 3 } }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
        <IconButton onClick={() => nav(-1)} sx={{ color: PALETTE.text }}><ArrowBackIcon /></IconButton>
        <Typography variant="h4" sx={{ flex: 1 }}>Foro de dudas</Typography>
        {esProfesor && (
          <Button variant="outlined" startIcon={<SettingsIcon />} onClick={() => setGestionCat(true)}
            sx={{ borderColor: `${PALETTE.lantern}55`, color: PALETTE.text, mr: 1 }}>
            Categorías
          </Button>
        )}
        <Button variant="contained" startIcon={<AddIcon />}
          onClick={() => setNuevoHilo({ titulo: "", cuerpo: "", categoriaId: catActiva !== "todas" ? catActiva : (categorias[0]?.id || null) })}>
          Nueva duda
        </Button>
      </Box>

      <Alert severity="info" sx={{ mb: 2 }}>
        Pregunta lo que necesites y ayuda a tus compañeros. La respuesta del profesor sale
        <b> destacada y la primera</b>: es la oficial.
      </Alert>

      {/* Pestañas de categorías (estructura que define el profesor) */}
      {categorias.length > 0 && (
        <Tabs value={catActiva} onChange={(e, v) => setCatActiva(v)} variant="scrollable" scrollButtons="auto"
          sx={{ mb: 2, borderBottom: `1px solid ${PALETTE.goldLine}`,
            "& .MuiTab-root": { color: PALETTE.textMuted, textTransform: "none" },
            "& .Mui-selected": { color: `${PALETTE.lantern} !important` } }}>
          <Tab value="todas" label="Todas" />
          {categorias.map((c) => <Tab key={c.id} value={c.id} label={c.nombre} />)}
        </Tabs>
      )}

      {cargando ? (
        <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}><CircularProgress /></Box>
      ) : hilosFiltrados.length === 0 ? (
        <Box sx={{ p: 4, textAlign: "center", border: `1px dashed ${PALETTE.goldLine}`, borderRadius: 2 }}>
          <Typography color="text.secondary">Aún no hay dudas. ¡Anímate a abrir la primera!</Typography>
        </Box>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
          {hilosFiltrados.map((h) => (
            <Paper key={h.id} elevation={0} onClick={() => setAbierto(h)} sx={{
              p: 2, cursor: "pointer", border: `1px solid ${PALETTE.goldLine}`,
              "&:hover": { borderColor: `${PALETTE.lantern}66` },
            }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                {h.resuelto && <CheckCircleIcon sx={{ color: PALETTE.sage, fontSize: 18 }} />}
                <Typography sx={{ flex: 1, fontWeight: 600 }}>{h.titulo}</Typography>
                {h.categoria_id && nombreCat(h.categoria_id) && (
                  <Chip size="small" label={nombreCat(h.categoria_id)}
                    sx={{ background: `${PALETTE.sage}18`, border: `1px solid ${PALETTE.sage}44` }} />
                )}
                {h.tema && (
                  <Chip size="small" label={h.tema.length > 24 ? h.tema.slice(0, 24) + "…" : h.tema}
                    sx={{ background: `${PALETTE.lantern}18`, border: `1px solid ${PALETTE.lantern}44` }} />
                )}
                {h.autor?.esProfesor && <Chip size="small" icon={<SchoolIcon />} label="Profesor"
                  sx={{ background: `${PALETTE.lantern}22`, border: `1px solid ${PALETTE.lantern}66` }} />}
              </Box>
              <Typography variant="caption" color="text.secondary">
                {h.autor?.nombre || "Alumno"} · {new Date(h.creado).toLocaleDateString("es-ES")}
              </Typography>
            </Paper>
          ))}
        </Box>
      )}

      {/* Gestión de categorías (solo profesor) */}
      {gestionCat && (
        <GestionCategorias claseId={claseId} categorias={categorias}
          onCerrar={() => { setGestionCat(false); cargar(); }} />
      )}

      {/* Editor de nueva duda */}
      <Dialog open={!!nuevoHilo} onClose={() => setNuevoHilo(null)} fullWidth maxWidth="sm">
        <DialogTitle>Nueva duda</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth label="Título de la duda" sx={{ mb: 2, mt: 1 }}
            value={nuevoHilo?.titulo || ""} onChange={(e) => setNuevoHilo((p) => ({ ...p, titulo: e.target.value }))} />
          <TextField fullWidth label="Explica tu duda" multiline minRows={4} sx={{ mb: 2 }}
            value={nuevoHilo?.cuerpo || ""} onChange={(e) => setNuevoHilo((p) => ({ ...p, cuerpo: e.target.value }))} />
          {categorias.length > 0 && (
            <TextField select fullWidth label="Categoría" value={nuevoHilo?.categoriaId || ""}
              onChange={(e) => setNuevoHilo((p) => ({ ...p, categoriaId: e.target.value }))}>
              {categorias.map((c) => <MenuItem key={c.id} value={c.id}>{c.nombre}</MenuItem>)}
            </TextField>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNuevoHilo(null)}>Cancelar</Button>
          <Button variant="contained" onClick={guardarHilo}>Publicar</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

// --- Detalle de un hilo con sus respuestas ---
function HiloDetalle({ hilo, onVolver, esProfesor, userId }) {
  const [respuestas, setRespuestas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  const cargar = async () => {
    setCargando(true);
    setRespuestas(await respuestasDeHilo(hilo.id));
    setCargando(false);
  };
  useEffect(() => { cargar(); /* eslint-disable-next-line */ }, [hilo.id]);

  const enviar = async () => {
    if (!texto.trim()) return;
    setEnviando(true);
    try {
      // Si responde el profesor, la respuesta es "oficial" (se destaca y se pinea)
      await responder({ hiloId: hilo.id, cuerpo: texto, esOficial: esProfesor });
      setTexto("");
      cargar();
    } catch (e) { alert("No se pudo enviar: " + (e?.message || e)); }
    finally { setEnviando(false); }
  };

  return (
    <Box sx={{ maxWidth: 800, mx: "auto", p: { xs: 2, md: 3 } }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
        <IconButton onClick={onVolver} sx={{ color: PALETTE.text }}><ArrowBackIcon /></IconButton>
        <Typography variant="h5" sx={{ flex: 1 }}>{hilo.titulo}</Typography>
      </Box>

      {/* La pregunta original */}
      <Paper elevation={0} sx={{ p: 2, mb: 2, border: `1px solid ${PALETTE.goldLine}` }}>
        <Typography variant="caption" color="text.secondary">
          {hilo.autor?.nombre || "Alumno"} pregunta:
        </Typography>
        <Typography sx={{ whiteSpace: "pre-wrap", mt: 0.5 }}>{hilo.cuerpo || "(sin detalles)"}</Typography>
      </Paper>

      <Typography variant="overline" sx={{ color: PALETTE.goldSoft }}>Respuestas</Typography>
      {cargando ? (
        <Box sx={{ display: "flex", justifyContent: "center", p: 3 }}><CircularProgress /></Box>
      ) : respuestas.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Todavía nadie ha respondido. ¡Sé el primero!</Typography>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1, mb: 2 }}>
          {respuestas.map((r) => (
            <Paper key={r.id} elevation={0} sx={{
              p: 2,
              border: r.es_oficial ? `2px solid ${PALETTE.lantern}` : `1px solid ${PALETTE.goldLine}`,
              background: r.es_oficial ? `${PALETTE.lantern}12` : "transparent",
            }}>
              {r.es_oficial && (
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 0.5 }}>
                  <PushPinIcon sx={{ color: PALETTE.lantern, fontSize: 18 }} />
                  <Typography variant="caption" sx={{ color: PALETTE.lantern, fontWeight: 700 }}>
                    RESPUESTA OFICIAL DEL PROFESOR
                  </Typography>
                </Box>
              )}
              <Typography sx={{ whiteSpace: "pre-wrap" }}>{r.cuerpo}</Typography>
              <Typography variant="caption" color="text.secondary">
                {r.autor?.nombre || "Alumno"}{r.autor?.esProfesor ? " (profesor)" : ""}
              </Typography>
            </Paper>
          ))}
        </Box>
      )}

      {/* Responder */}
      <Paper elevation={0} sx={{ p: 2, border: `1px solid ${PALETTE.goldLine}` }}>
        {esProfesor && (
          <Alert severity="info" sx={{ mb: 1.5 }}>Tu respuesta se marcará como <b>oficial</b> y quedará destacada arriba.</Alert>
        )}
        <TextField fullWidth multiline minRows={2} placeholder="Escribe tu respuesta..."
          value={texto} onChange={(e) => setTexto(e.target.value)} />
        <Button variant="contained" onClick={enviar} disabled={enviando || !texto.trim()} sx={{ mt: 1 }}>
          {enviando ? "Enviando..." : "Responder"}
        </Button>
      </Paper>
    </Box>
  );
}

// --- Gestión de categorías (solo profesor): añadir, renombrar, borrar ---
function GestionCategorias({ claseId, categorias, onCerrar }) {
  const [lista, setLista] = useState(categorias);
  const [nueva, setNueva] = useState("");
  const [guardando, setGuardando] = useState(false);

  const recargar = async () => setLista(await categoriasDeClase(claseId));

  const anadir = async () => {
    if (!nueva.trim()) return;
    setGuardando(true);
    try { await crearCategoria(claseId, nueva.trim(), lista.length + 1); setNueva(""); await recargar(); }
    catch (e) { alert("No se pudo crear: " + (e?.message || e)); }
    finally { setGuardando(false); }
  };

  const renombrar = async (id, nombreActual) => {
    const nombre = prompt("Nuevo nombre de la categoría:", nombreActual);
    if (!nombre || !nombre.trim()) return;
    try { await renombrarCategoria(id, nombre.trim()); await recargar(); }
    catch (e) { alert("No se pudo renombrar: " + (e?.message || e)); }
  };

  const eliminar = async (id) => {
    if (!confirm("¿Borrar esta categoría? Las dudas que tenía quedarán sin categoría (no se borran).")) return;
    try { await borrarCategoria(id); await recargar(); }
    catch (e) { alert("No se pudo borrar: " + (e?.message || e)); }
  };

  return (
    <Dialog open onClose={onCerrar} fullWidth maxWidth="xs">
      <DialogTitle>Categorías del foro</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Organiza el foro en secciones para que tus alumnos sepan dónde preguntar cada cosa.
        </Typography>

        <Box sx={{ display: "flex", flexDirection: "column", gap: 1, mb: 2 }}>
          {lista.length === 0 ? (
            <Typography variant="body2" color="text.secondary">Aún no hay categorías.</Typography>
          ) : lista.map((c) => (
            <Box key={c.id} sx={{ display: "flex", alignItems: "center", gap: 0.5, border: `1px solid ${PALETTE.goldLine}`, borderRadius: 1, px: 1, py: 0.5 }}>
              <Typography sx={{ flex: 1 }}>{c.nombre}</Typography>
              <Button size="small" onClick={() => renombrar(c.id, c.nombre)} sx={{ color: PALETTE.textMuted, minWidth: 0 }}>Renombrar</Button>
              <IconButton size="small" onClick={() => eliminar(c.id)} sx={{ color: PALETTE.textMuted }}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Box>
          ))}
        </Box>

        <Box sx={{ display: "flex", gap: 1 }}>
          <TextField size="small" fullWidth placeholder="Nueva categoría (ej. Tema 3)"
            value={nueva} onChange={(e) => setNueva(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") anadir(); }} />
          <Button variant="contained" onClick={anadir} disabled={guardando || !nueva.trim()}>Añadir</Button>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button variant="contained" onClick={onCerrar}>Hecho</Button>
      </DialogActions>
    </Dialog>
  );
}
