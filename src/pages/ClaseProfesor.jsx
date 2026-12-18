import { useEffect, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  Box, Typography, Stack, Chip, Card, CardContent, CircularProgress, Button, Alert,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, ToggleButtonGroup,
  ToggleButton, Tabs, Tab, IconButton, Tooltip, LinearProgress, Accordion, Checkbox,
  AccordionSummary, AccordionDetails,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBackRounded";
import PersonIcon from "@mui/icons-material/PersonRounded";
import AddIcon from "@mui/icons-material/Add";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import ContentCopyIcon from "@mui/icons-material/ContentCopyRounded";
import EditIcon from "@mui/icons-material/EditRounded";
import DeleteIcon from "@mui/icons-material/Delete";
import ExpandMoreIcon from "@mui/icons-material/ExpandMoreRounded";
import ForumIcon from "@mui/icons-material/ForumRounded";
import QuizIcon from "@mui/icons-material/QuizRounded";
import {
  obtenerClase, alumnosDeClase, asignarAventura, asignacionesDeClase,
  actualizarAsignacion, borrarAsignacion, aventurasDeAlumnos, actualizarAventuraAlumno,
} from "../lib/clases";
import { extraerTextoDeVarios, extraerConDocumentos } from "../lib/pdf";
import { generarAventura, marcarExtras, limpiarCache, detectarEjercicios } from "../lib/generar";
import { pedirPista } from "../lib/ejercicios";
import { entregasDeAsignaciones, urlFirmadaPDF as urlEntrega } from "../lib/entregas";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdfRounded";
import { intercalarPorDia } from "../lib/intercalar";
import { materialDeMisiones, generarTest } from "../lib/test";
import { subirPDF } from "../lib/pdfStorage";
import { clasificarDocumentos } from "../lib/clasificar";
import { ensamblarExamen } from "../lib/examen";
import DialogoClasificacion from "../components/DialogoClasificacion";
import { useAuth } from "../lib/auth";
import EditorAventura from "../components/EditorAventura";
import EditorTest from "../components/EditorTest";
import { PALETTE, BLOOM } from "../designTokens";
import Filigranas from "../components/Filigranas";
import AnaliticasClase from "../components/AnaliticasClase";

export default function ClaseProfesor() {
  const { user } = useAuth();
  const { id } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [clase, setClase] = useState(null);
  const [alumnos, setAlumnos] = useState([]);
  const [asignaciones, setAsignaciones] = useState([]);
  const [seguimiento, setSeguimiento] = useState([]);
  const [entregas, setEntregas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [tab, setTab] = useState(0);

  // dialogo de nueva asignacion
  const [abrir, setAbrir] = useState(false);
  useEffect(() => { if (params.get("crear") === "1") setAbrir(true); }, []); // abrir crear al llegar del "+ Nueva"
  const [ficheros, setFicheros] = useState([]);
  const [ficherosEj, setFicherosEj] = useState([]);  // modo ejercicios
  const [tipo, setTipo] = useState("plan");
  const [tiempo, setTiempo] = useState(50);
  const [fechaExamen, setFechaExamen] = useState("");
  const [titulo, setTitulo] = useState("");
  const [generando, setGenerando] = useState(false);
  const [pickerAbierto, setPickerAbierto] = useState(false);
  const [pickerLista, setPickerLista] = useState([]);
  const [pickerSel, setPickerSel] = useState(() => new Set());
  const [pickerInstruccion, setPickerInstruccion] = useState("");
  const [ctxEj, setCtxEj] = useState(null);
  const [cacheMsg, setCacheMsg] = useState("");
  const [estado, setEstado] = useState("");
  const [error, setError] = useState("");
  // Examen con ZIP unico: guardamos lo extraido para clasificar y confirmar antes de generar
  const [dlgClasificar, setDlgClasificar] = useState(false);
  const [docsExamen, setDocsExamen] = useState([]);
  const [textoExamen, setTextoExamen] = useState("");

  // edicion: { modo:'asignacion'|'alumno', id, data, titulo }
  const [editando, setEditando] = useState(null);
  const [editTest, setEditTest] = useState(null);
  const [creandoTest, setCreandoTest] = useState(null); // id de la asignacion cuyo test se esta generando

  const recargar = async () => {
    const [al, asigs, seg] = await Promise.all([
      alumnosDeClase(id), asignacionesDeClase(id), aventurasDeAlumnos(id),
    ]);
    setAlumnos(al);
    setAsignaciones(asigs);
    setSeguimiento(seg);
    try { setEntregas(await entregasDeAsignaciones(asigs.map((a) => a.id))); } catch { setEntregas([]); }
  };
  const verEntrega = async (ruta) => { const u = await urlEntrega(ruta); if (u) window.open(u, "_blank"); };

  useEffect(() => {
    (async () => {
      setClase(await obtenerClase(id));
      await recargar();
      setCargando(false);
    })();
  }, [id]);

  const vaciarCache = async () => {
    setCacheMsg("Vaciando...");
    try {
      const r = await limpiarCache();
      setCacheMsg(`Cache vaciada (${r.borrados || 0} aventuras). Lista para regenerar.`);
    } catch {
      setCacheMsg("No se pudo vaciar la cache (¿backend encendido?).");
    }
    setTimeout(() => setCacheMsg(""), 4000);
  };

  // Genera la aventura de ejercicios con los que el profesor eligio (o IA si elegidos=null).
  const generarMixto = async (ctx, ejerciciosElegidos, instruccion) => {
    const { textoEj, docsEj, textoTeoria } = ctx;
    setError(""); setGenerando(true);
    try {
      setEstado("Preparando los ejercicios...");
      const resEj = await generarAventura(
        { texto: textoEj, tipo: "problemas", tiempo: Number(tiempo), fecha_examen: null, ejerciciosElegidos },
        (m) => setEstado(m)
      );
      setEstado("Guardando los PDF de ejercicios...");
      const pdfsEjercicios = [];
      for (const doc of docsEj) {
        try { if (user?.id) pdfsEjercicios.push({ ruta: await subirPDF(doc.file, user.id), nombre: doc.nombre, desde: doc.desde, hasta: doc.hasta }); }
        catch (e) { console.warn("PDF de ejercicios no subido:", e?.message); }
      }
      const misiones = (resEj.misiones || []).map((m) => {
        const d = pdfsEjercicios.find((x) => m.pagina_inicio >= x.desde && m.pagina_inicio <= x.hasta);
        return { ...m, fuente: "ejercicios", ...(d ? { pdfRuta: d.ruta, pdfOffset: d.desde - 1 } : {}) };
      });
      const misionesFin = marcarExtras(misiones, Number(tiempo));

      // Pregenerar las pistas de cada ejercicio CON LA CLAVE DEL PROFESOR, para que el
      // alumno pueda pedirlas sin meter su propia clave. Best-effort: si falla, se deja
      // el modo en vivo como respaldo. Cap de misiones para no eternizar la generacion.
      const paraPistas = misionesFin.filter((m) => !m.extra).slice(0, 8);
      let hechas = 0;
      for (const m of paraPistas) {
        const enun = m.enunciado || m.resumen || m.titulo || "";
        if (!enun) continue;
        setEstado(`Preparando pistas (${++hechas}/${paraPistas.length})...`);
        const pre = [];
        try {
          for (let k = 0; k < 3; k++) {
            const r = await pedirPista({ enunciado: enun, pistasDadas: pre.length, teoria: textoTeoria || "", foco: "" });
            if (r?.pista) pre.push({ pista: r.pista, siguiente_paso_sugerido: r.siguiente_paso_sugerido || "" });
            if (r?.aviso) break; // la IA avisa de que ya no hay mas pasos utiles
          }
          if (pre.length) m.pistasPre = pre;
        } catch (e) { console.warn("Pistas no pregeneradas:", m.titulo, e?.message); }
      }

      const data = {
        aventura: { ...(resEj.aventura || {}), tipo: "problemas", ficheros: docsEj.map((d) => d.nombre), ...(titulo ? { titulo } : {}) },
        misiones: misionesFin,
        pdf: pdfsEjercicios[0] || null,
        pdfs: pdfsEjercicios,
        teoriaApoyo: textoTeoria,
        plan: { tipo: "problemas", tandasGeneradas: 1, totalTandas: 1, fecha_examen: fechaExamen || null, ...(instruccion ? { instruccionProfesor: instruccion } : {}) },
      };
      await asignarAventura(id, data, data.aventura.titulo || "Aventura");
      setAbrir(false); setFicheros([]); setFicherosEj([]); setTitulo("");
      setCtxEj(null); setPickerLista([]); setPickerSel(new Set());
      await recargar(); setTab(1);
    } catch (e) {
      setError("No se pudo crear la aventura. " + (e?.message || e));
    } finally { setGenerando(false); setEstado(""); }
  };

  const crearYAsignar = async () => {
    setError("");
    if (tipo === "mixto") {
      if (ficherosEj.length === 0) { setError("Sube el PDF de ejercicios."); return; }
    } else if (ficheros.length === 0) {
      setError("Sube al menos un PDF."); return;
    }
    setGenerando(true);
    try {
      // ===== EJERCICIOS (con teoria opcional de apoyo) =====
      if (tipo === "mixto") {
        setEstado("Leyendo los ejercicios...");
        const { texto: textoEj, documentos: docsEj } = await extraerConDocumentos(ficherosEj, (p) => setEstado(p));
        let textoTeoria = "";
        if (ficheros.length > 0) {
          setEstado("Leyendo la teoria de apoyo...");
          textoTeoria = (await extraerConDocumentos(ficheros, (p) => setEstado(p))).texto;
        }
        setEstado("Detectando ejercicios...");
        const lista = await detectarEjercicios(textoEj);
        setGenerando(false); setEstado("");
        setCtxEj({ textoEj, docsEj, textoTeoria });
        if (lista.length) {
          setPickerLista(lista);
          setPickerSel(new Set(lista.map((e) => e.idx)));
          setPickerInstruccion("");
          setPickerAbierto(true);
          return; // el profesor elige que ejercicios mandar
        }
        await generarMixto({ textoEj, docsEj, textoTeoria }, null, ""); // sin deteccion: IA elige
        return;
      }

      // ===== EXAMEN: un solo ZIP / varios PDF con teoria Y ejercicios mezclados =====
      // Extraemos, detectamos que es cada documento y abrimos el dialogo para confirmar.
      // La generacion ocurre en confirmarExamen(), tras la revision.
      if (tipo === "examen") {
        setEstado("Leyendo los PDF...");
        const { texto, documentos } = await extraerConDocumentos(ficheros, (p) => setEstado(p));
        if (!texto || texto.length < 30) throw new Error("No pude extraer texto del PDF, ni siquiera con OCR.");
        const clasificados = clasificarDocumentos(texto, documentos);
        setTextoExamen(texto);
        setDocsExamen(clasificados);
        setDlgClasificar(true);
        setGenerando(false);
        setEstado("");
        return;
      }

      // ===== PLAN de estudio =====
      setEstado("Leyendo los PDF...");
      const texto = await extraerTextoDeVarios(ficheros, (p) => setEstado(p));

      // El profesor genera la aventura COMPLETA de una vez (aunque tarde mas): asi puede
      // revisar y editar todas las misiones antes de asignarlas a los alumnos.
      const res = await generarAventura(
        { texto, tipo, tiempo: tipo === "plan" ? 50 : Number(tiempo), fecha_examen: fechaExamen || null },
        (mensaje) => setEstado(mensaje)
      );

      // Subir el primer PDF a Storage para que el visor muestre las paginas
      let pdf = null;
      try {
        if (ficheros[0] && user?.id) {
          setEstado("Guardando el PDF...");
          const ruta = await subirPDF(ficheros[0], user.id);
          pdf = { ruta, nombre: ficheros[0].name };
        }
      } catch (e) {
        console.warn("No se pudo subir el PDF:", e);
        setError("La aventura se creo, pero el PDF no se pudo guardar (" + (e?.message || e) + "). Los alumnos no veran las paginas. Suele ser un permiso del bucket 'pdfs' en Supabase.");
      }

      setEstado("Preparando el test de repaso...");
      let testFijo = null;
      try {
        const matTest = materialDeMisiones(res.misiones || []);
        if (matTest.length > 40) testFijo = await generarTest(matTest, 8);
      } catch (e) { console.warn("Test no generado:", e?.message); }

      const data = {
        aventura: {
          ...(res.aventura || {}),
          tipo,
          ficheros: ficheros.map((f) => f.name),
          ...(titulo ? { titulo } : {}),
        },
        misiones: marcarExtras(res.misiones || [], Number(tiempo)),
        testFijo: testFijo ? { preguntas: testFijo } : null, // test igual para toda la clase
        pdf, // { ruta, nombre } o null
        // Aventura completa: sin tandas pendientes. Guardamos el plan como cerrado
        // para que el alumno no vea "continuar" ni el nodo de mas capitulos.
        plan: {
          fuente: texto,
          tipo,
          tiempo: Number(tiempo),
          fecha_examen: fechaExamen || null,
          tandasGeneradas: 1,
          totalTandas: 1,
        },
      };

      await asignarAventura(id, data, data.aventura.titulo || "Aventura");
      setAbrir(false);
      setFicheros([]); setTitulo("");
      await recargar();
      setTab(1);
    } catch (e) {
      setError(e.message || "No se pudo crear la aventura.");
    } finally {
      setGenerando(false);
      setEstado("");
    }
  };

  // Al confirmar el dialogo de clasificacion: genera teoria + ejercicios ya separados y asigna.
  const confirmarExamen = async () => {
    setError("");
    setGenerando(true);
    try {
      const { aventura, misiones, pdf, pdfs } = await ensamblarExamen({
        texto: textoExamen,
        clasificados: docsExamen,
        tiempo,
        fecha_examen: fechaExamen || null,
        userId: user?.id,
        onEstado: (m) => setEstado(m),
      });

      const data = {
        aventura: { ...aventura, tipo: "examen", ficheros: docsExamen.map((d) => d.nombre), ...(titulo ? { titulo } : {}) },
        misiones,
        pdf,
        pdfs,
        plan: {
          tipo: "examen", tiempo: Number(tiempo), fecha_examen: fechaExamen || null,
          tandasGeneradas: 1, totalTandas: 1,
        },
      };

      await asignarAventura(id, data, data.aventura.titulo || "Aventura");
      setDlgClasificar(false);
      setAbrir(false); setFicheros([]); setFicherosEj([]); setTitulo("");
      await recargar(); setTab(1);
    } catch (e) {
      setError(e.message || "No se pudo crear la aventura.");
    } finally {
      setGenerando(false);
      setEstado("");
    }
  };

  const guardarEdicion = async (nuevoData) => {
    if (!editando) return;
    if (editando.modo === "asignacion") {
      await actualizarAsignacion(editando.id, nuevoData, nuevoData.aventura?.titulo || editando.titulo);
    } else {
      await actualizarAventuraAlumno(editando.id, nuevoData);
    }
    await recargar();
    setEditando(null);
  };

  // Generar el test a posteriori (si no se creo al montar la aventura, p.ej. por un fallo de la IA).
  const crearTestPara = async (a) => {
    setCreandoTest(a.id); setError("");
    try {
      const mat = materialDeMisiones(a.data?.misiones || []);
      if (mat.length < 40) throw new Error("No hay suficiente material en las misiones para un test.");
      const preguntas = await generarTest(mat, 8);
      const nuevoData = { ...a.data, testFijo: { preguntas } };
      await actualizarAsignacion(a.id, nuevoData, a.titulo);
      await recargar();
      setEditTest({ id: a.id, data: nuevoData, titulo: a.titulo }); // abrimos el editor para revisarlo
    } catch (e) {
      setError("No se pudo crear el test: " + (e?.message || e));
    } finally { setCreandoTest(null); }
  };

  const eliminarAsignacion = async (asigId) => {
    try {
      await borrarAsignacion(asigId);
    } catch (e) {
      setError(e?.message || "No se pudo borrar la aventura.");
    }
    await recargar();
  };

  if (cargando) return <Box sx={{ display: "flex", justifyContent: "center", p: 8 }}><CircularProgress /></Box>;
  if (!clase) return (
    <Box sx={{ p: 4 }}>
      <Typography sx={{ mb: 2 }}>Esta clase no existe o no tienes acceso.</Typography>
      <Button variant="contained" onClick={() => nav("/profesor")}>Volver</Button>
    </Box>
  );

  return (
    <Box sx={{ p: { xs: 2.5, md: 4 }, px: { xs: 2.5, md: 6 }, width: "100%", mx: "auto" }}>
      <Button onClick={() => nav("/profesor")} startIcon={<ArrowBackIcon />} sx={{ color: PALETTE.textMuted, mb: 2 }}>
        Mis clases
      </Button>

      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2, flexWrap: "wrap", mb: 3 }}>
        <Stack direction="row" spacing={2} alignItems="center">
          <Typography variant="h3">{clase.nombre}</Typography>
          <Chip label={clase.codigo}
            sx={{ fontFamily: '"Cinzel", serif', letterSpacing: 2, fontWeight: 700,
                  background: `${PALETTE.lantern}22`, border: `1px solid ${PALETTE.lantern}66` }} />
          <Tooltip title="Copiar codigo">
            <IconButton size="small" onClick={() => navigator.clipboard?.writeText(clase.codigo)} sx={{ color: PALETTE.textMuted }}>
              <ContentCopyIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Button variant="outlined" startIcon={<ForumIcon />} onClick={() => nav(`/foro/${id}`)}
            sx={{ borderColor: `${PALETTE.lantern}55`, color: PALETTE.text }}>Foro de dudas</Button>
        </Stack>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAbrir(true)}
          sx={{ height: 44, alignSelf: "center", whiteSpace: "nowrap" }}>
          Asignar aventura
        </Button>
      </Box>

      <Tabs value={tab} onChange={(e, v) => setTab(v)} sx={{ mb: 3, borderBottom: `1px solid ${PALETTE.goldLine}` }}>
        <Tab label={`Alumnos (${alumnos.length})`} />
        <Tab label={`Aventuras asignadas (${asignaciones.length})`} />
        <Tab label="Seguimiento" />
        <Tab label="Analíticas" />
      </Tabs>

      {/* --- TAB 0: Alumnos --- */}
      {tab === 0 && (
        alumnos.length === 0 ? (
          <Alert severity="info">
            Todavia no se ha unido nadie. Comparte el codigo <b>{clase.codigo}</b> con tus alumnos.
          </Alert>
        ) : (
          <Stack spacing={1.5}>
            {alumnos.map((a) => (
              <Card key={a.id} sx={{ position: "relative" }}>
                <Filigranas />
                <CardContent sx={{ py: 2 }}>
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <PersonIcon sx={{ color: PALETTE.sage }} />
                    <Typography>{a.completo || a.email || a.id.slice(0, 8)}</Typography>
                  </Stack>
                </CardContent>
              </Card>
            ))}
          </Stack>
        )
      )}

      {/* --- TAB 1: Aventuras asignadas (editar/borrar) --- */}
      {tab === 1 && (
        asignaciones.length === 0 ? (
          <Alert severity="info">
            No has asignado ninguna aventura todavia. Pulsa "Asignar aventura" para crear una con IA.
          </Alert>
        ) : (
          <Stack spacing={2}>
            {asignaciones.map((a) => (
              <Card key={a.id} sx={{ position: "relative" }}>
                <Filigranas />
                <CardContent>
                  <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                    <Typography variant="h6">{a.titulo}</Typography>
                    <Stack direction="row" spacing={0.5}>
                      <Tooltip title="Editar aventura">
                        <IconButton size="small" onClick={() => setEditando({ modo: "asignacion", id: a.id, data: a.data, titulo: a.titulo })}
                          sx={{ color: PALETTE.lantern }}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      {a.data?.testFijo?.preguntas?.length ? (
                        <Tooltip title="Revisar/editar el test">
                          <IconButton size="small" onClick={() => setEditTest({ id: a.id, data: a.data, titulo: a.titulo })}
                            sx={{ color: PALETTE.goldSoft }}>
                            <QuizIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      ) : (
                        <Tooltip title="No se generó test. Crear ahora">
                          <span>
                            <IconButton size="small" onClick={() => crearTestPara(a)} disabled={creandoTest === a.id}
                              sx={{ color: PALETTE.textMuted }}>
                              {creandoTest === a.id ? <CircularProgress size={16} /> : <QuizIcon fontSize="small" />}
                            </IconButton>
                          </span>
                        </Tooltip>
                      )}
                      <Tooltip title="Borrar asignacion">
                        <IconButton size="small" onClick={() => eliminarAsignacion(a.id)} sx={{ color: PALETTE.textMuted }}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Stack>
                  <Stack spacing={0.5} sx={{ mt: 1 }}>
                    {(a.data?.misiones || []).map((m, i) => (
                      <Typography key={m.id} variant="body2" color="text.secondary">
                        {i + 1}. {m.titulo} — {BLOOM[m.habilidad_bloom]?.label || m.habilidad_bloom} · {m.minutos_estimados} min
                      </Typography>
                    ))}
                  </Stack>
                </CardContent>
              </Card>
            ))}
          </Stack>
        )
      )}

      {/* --- TAB 2: Seguimiento (progreso por alumno + editar sus aventuras) --- */}
      {tab === 2 && (
        alumnos.length === 0 ? (
          <Alert severity="info">Cuando se unan alumnos, aqui veras su avance.</Alert>
        ) : (
          <Stack spacing={2}>
            {seguimiento.map((al) => (
              <Accordion key={al.id} sx={{ background: PALETTE.panel, border: `1px solid ${PALETTE.goldLine}` }}>
                <AccordionSummary expandIcon={<ExpandMoreIcon sx={{ color: PALETTE.textMuted }} />}>
                  <Stack direction="row" spacing={1.5} alignItems="center" sx={{ width: "100%", pr: 1 }}>
                    <PersonIcon sx={{ color: PALETTE.sage }} />
                    <Typography sx={{ flex: 1 }}>{al.completo || al.email || al.id.slice(0, 8)}</Typography>
                    <Typography variant="caption" color="text.secondary">{al.aventuras.length} aventuras</Typography>
                  </Stack>
                </AccordionSummary>
                <AccordionDetails>
                  {al.aventuras.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">Aun no ha empezado ninguna aventura.</Typography>
                  ) : (
                    <Stack spacing={2}>
                      {al.aventuras.map((av) => {
                        const total = av.data?.misiones?.length || 0;
                        const hechas = av.progreso?.length || 0;
                        const pct = total ? Math.round((hechas / total) * 100) : 0;
                        // "en que se atasca": primera mision no completada
                        const hechasSet = new Set(av.progreso || []);
                        const atasco = (av.data?.misiones || []).find((m) => !hechasSet.has(m.id));
                        return (
                          <Box key={av.id} sx={{ borderLeft: `3px solid ${PALETTE.lantern}`, pl: 2 }}>
                            <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                              <Typography variant="subtitle2">{av.titulo || "Aventura"}</Typography>
                              <Tooltip title="Editar la aventura de este alumno">
                                <IconButton size="small" onClick={() => setEditando({ modo: "alumno", id: av.id, data: av.data, titulo: av.titulo })}
                                  sx={{ color: PALETTE.lantern }}>
                                  <EditIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </Stack>
                            <Typography variant="caption" color="text.secondary">{hechas}/{total} misiones ({pct}%)</Typography>
                            <LinearProgress variant="determinate" value={pct} sx={{
                              my: 0.5, height: 6, borderRadius: 3, backgroundColor: "#ffffff14",
                              "& .MuiLinearProgress-bar": { borderRadius: 3, backgroundColor: pct === 100 ? PALETTE.sage : PALETTE.lantern },
                            }} />
                            {atasco && (
                              <Typography variant="caption" sx={{ color: PALETTE.textMuted }}>
                                Se ha quedado en: <b>{atasco.titulo}</b>
                              </Typography>
                            )}
                          </Box>
                        );
                      })}
                    </Stack>
                  )}

                  {/* Entregas de soluciones (PDF) de este alumno */}
                  {entregas.filter((e) => e.alumno_id === al.id).length > 0 && (
                    <Box sx={{ mt: 2, pt: 1.5, borderTop: `1px solid ${PALETTE.goldLine}` }}>
                      <Typography variant="overline" sx={{ color: PALETTE.goldSoft }}>Entregas (PDF)</Typography>
                      {entregas.filter((e) => e.alumno_id === al.id).map((en) => (
                        <Box key={en.id} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, py: 0.5 }}>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                            <PictureAsPdfIcon fontSize="small" sx={{ color: "#E8563F" }} />
                            <Typography variant="body2" noWrap>{en.nombre || "soluciones.pdf"}</Typography>
                          </Box>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>
                            <Typography variant="caption" color="text.secondary">
                              {new Date(en.creado).toLocaleDateString("es-ES", { day: "2-digit", month: "short" })}
                            </Typography>
                            <Button size="small" onClick={() => verEntrega(en.ruta)}>Ver</Button>
                          </Box>
                        </Box>
                      ))}
                    </Box>
                  )}
                </AccordionDetails>
              </Accordion>
            ))}
          </Stack>
        )
      )}

      {/* Dialogo: crear y asignar aventura */}
      <Dialog open={abrir} onClose={() => !generando && setAbrir(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: '"Fraunces", serif' }}>Asignar aventura a {clase.nombre}</DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ mt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                {tipo === "mixto" ? "1. PDF de teoria (opcional, apoya las pistas)"
                  : tipo === "examen" ? "1. PDF(s) del examen — puedes subir varios o un ZIP"
                  : "1. Material (PDF)"}
              </Typography>
              <Button component="label" variant="outlined" startIcon={<UploadFileIcon />}
                sx={{ borderColor: `${PALETTE.lantern}55`, color: PALETTE.text }}>
                {tipo === "examen" ? "Elegir PDF(s) o ZIP" : "Elegir PDF"}
                <input hidden type="file" accept={tipo === "examen" ? "application/pdf,.zip,application/zip" : "application/pdf"} multiple
                  onChange={(e) => setFicheros(Array.from(e.target.files))} />
              </Button>
              {tipo === "examen" && (
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>
                  Sube TODO junto —teoría y ejercicios— en varios PDF o un solo ZIP. Yo separo qué es cada cosa
                  y te lo enseño para que lo confirmes. Se reparte por días hasta el examen, con repaso.
                </Typography>
              )}
              {ficheros.length > 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  {ficheros.map((f) => f.name).join(", ")}
                </Typography>
              )}

              {/* Segundo campo de ejercicios: SOLO en modo Ejercicios. En Examen va todo en el ZIP unico. */}
              {tipo === "mixto" && (
                <Box sx={{ mt: 2 }}>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>PDF de ejercicios (lo que resuelven)</Typography>
                  <Button component="label" variant="outlined" startIcon={<UploadFileIcon />}
                    sx={{ borderColor: `${PALETTE.sage}55`, color: PALETTE.text }}>
                    Elegir PDF de ejercicios
                    <input hidden type="file" accept="application/pdf,.zip,application/zip" multiple
                      onChange={(e) => setFicherosEj(Array.from(e.target.files))} />
                  </Button>
                  {ficherosEj.length > 0 && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                      {ficherosEj.map((f) => f.name).join(", ")}
                    </Typography>
                  )}
                </Box>
              )}
            </Box>
            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>2. Tipo</Typography>
              <ToggleButtonGroup exclusive value={tipo} onChange={(e, v) => v && setTipo(v)} size="small" color="primary">
                <ToggleButton value="plan">Teoría</ToggleButton>
                <ToggleButton value="mixto">Ejercicios</ToggleButton>
              </ToggleButtonGroup>
            </Box>
            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>3. Detalles</Typography>
              <TextField fullWidth size="small" label="Titulo (opcional)" value={titulo}
                onChange={(e) => setTitulo(e.target.value)} sx={{ mb: 2 }} />

              <Box sx={{ mt: 2 }}>
                <Typography variant="body2" sx={{ mb: 0.75, color: PALETTE.textMuted }}>
                  {tipo === "examen" ? "Fecha del examen" : "Fecha límite (¿para cuándo debe estar hecho?)"}
                </Typography>
                <TextField type="date" size="small" fullWidth value={fechaExamen}
                  onChange={(e) => setFechaExamen(e.target.value)} />
                {tipo !== "examen" && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                    El alumno repartirá el estudio en sus horas hasta esta fecha.
                  </Typography>
                )}
              </Box>
            </Box>
            {generando && (
              <Box>
                <LinearProgress sx={{ mb: 1 }} />
                <Typography variant="caption" color="text.secondary">{estado}</Typography>
              </Box>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, justifyContent: "space-between" }}>
          <Button size="small" onClick={vaciarCache} disabled={generando}
            sx={{ color: PALETTE.textMuted, textTransform: "none" }}>
            {cacheMsg || "Vaciar caché (regenerar desde cero)"}
          </Button>
          <Box>
            <Button onClick={() => setAbrir(false)} disabled={generando}>Cancelar</Button>
            <Button variant="contained" onClick={crearYAsignar} disabled={generando} startIcon={<AutoAwesomeIcon />} sx={{ ml: 1 }}>
              {generando ? "Generando..." : "Crear y asignar"}
            </Button>
          </Box>
        </DialogActions>
      </Dialog>

      {/* Paso de revision: teoria vs ejercicios antes de generar el examen */}
      {tab === 3 && <AnaliticasClase claseId={id} />}

      <Dialog open={pickerAbierto} onClose={() => setPickerAbierto(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontFamily: '"Fraunces", serif' }}>¿Qué ejercicios mandas?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Detecté {pickerLista.length} ejercicio(s). Marca los que quieres poner de tarea.
          </Typography>
          <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
            <Button size="small" onClick={() => setPickerSel(new Set(pickerLista.map((e) => e.idx)))}>Todos</Button>
            <Button size="small" onClick={() => setPickerSel(new Set())}>Ninguno</Button>
          </Stack>
          <Box sx={{ maxHeight: 300, overflowY: "auto", mb: 2 }}>
            {pickerLista.map((e) => (
              <Box key={e.idx} sx={{ display: "flex", alignItems: "flex-start", gap: 1, py: 0.5, borderBottom: `1px solid ${PALETTE.goldLine}` }}>
                <Checkbox size="small" checked={pickerSel.has(e.idx)}
                  onChange={(ev) => setPickerSel((prev) => { const n = new Set(prev); ev.target.checked ? n.add(e.idx) : n.delete(e.idx); return n; })} />
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Ejercicio {e.num} <span style={{ opacity: 0.6, fontWeight: 400 }}>· págs {e.desde}–{e.hasta}</span>
                  </Typography>
                  <Typography variant="caption" color="text.secondary">{e.muestra}…</Typography>
                </Box>
              </Box>
            ))}
          </Box>
          <TextField fullWidth multiline minRows={2} size="small" label="Instrucción para los alumnos (opcional)"
            placeholder='Ej.: "Resolved solo el apartado A" o "céntrate en parámetros S"'
            value={pickerInstruccion} onChange={(e) => setPickerInstruccion(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPickerAbierto(false)}>Cancelar</Button>
          <Button variant="contained" disabled={pickerSel.size === 0}
            onClick={() => { setPickerAbierto(false); generarMixto(ctxEj, [...pickerSel], pickerInstruccion.trim()); }}>
            Generar con {pickerSel.size} ejercicio(s)
          </Button>
        </DialogActions>
      </Dialog>

      <DialogoClasificacion
        open={dlgClasificar}
        docs={docsExamen}
        cargando={generando}
        estado={estado}
        onCambiar={(i, v) => setDocsExamen(docsExamen.map((d, k) => (k === i ? { ...d, tipo: v } : d)))}
            onBorrar={(i) => setDocsExamen(docsExamen.filter((_, k) => k !== i))}
        onConfirmar={confirmarExamen}
        onCancelar={() => { if (!generando) setDlgClasificar(false); }}
      />

      {/* Dialogo: editar aventura (asignacion o de un alumno) */}
      {editTest && (
        <EditorTest abierto={!!editTest} preguntas={editTest.data?.testFijo?.preguntas || []}
          onCancelar={() => setEditTest(null)}
          onGuardar={async (preguntas) => {
            const nuevoData = { ...editTest.data, testFijo: { preguntas } };
            try { await actualizarAsignacion(editTest.id, nuevoData, editTest.titulo); }
            catch (e) { setError(e?.message || "No se pudo guardar el test."); }
            setEditTest(null);
            await recargar();
          }} />
      )}

      <Dialog open={!!editando} onClose={() => setEditando(null)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontFamily: '"Fraunces", serif' }}>
          {editando?.modo === "alumno" ? "Editar aventura del alumno" : "Editar aventura asignada"}
        </DialogTitle>
        <DialogContent>
          {editando && (
            <EditorAventura data={editando.data} onGuardar={guardarEdicion} onCancelar={() => setEditando(null)} />
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
