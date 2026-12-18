import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box, Typography, Button, TextField, ToggleButtonGroup, ToggleButton, Stack, Alert, Paper,
  CircularProgress, Switch, FormControlLabel,
  Dialog, DialogTitle, DialogContent, DialogActions,
} from "@mui/material";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import { crearAventura } from "../lib/almacen";
import { extraerTextoDeVarios, extraerConDocumentos } from "../lib/pdf";
import { generarTanda, generarAventura, planificarExamen, limpiarCache } from "../lib/generar";
import { subirPDF } from "../lib/pdfStorage";
import { useAuth } from "../lib/auth";
import { obtenerIA } from "../lib/iaConfig";
import OnboardingIA from "../components/OnboardingIA";
import { PALETTE } from "../designTokens";
import FranjasSemana from "../components/FranjasSemana";
import { intercalarMisiones, reencadenar, intercalarPorDia } from "../lib/intercalar";
import { volcarExamenAPlanificador, ocupadasPara } from "../lib/tareas";
import { clasificarDocumentos } from "../lib/clasificar";
import { ensamblarExamen } from "../lib/examen";
import DialogoClasificacion from "../components/DialogoClasificacion";

const hayFranjas = (fpd) => Object.values(fpd || {}).some((a) => Array.isArray(a) && a.length);

// URL del backend. En local es localhost:3001; al alojarlo, cambia esta linea.
const BACKEND = "http://localhost:3001";

function Seccion({ n, titulo, children }) {
  return (
    <Box>
      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1.5 }}>
        <Box sx={{
          width: 26, height: 26, borderRadius: "50%", flexShrink: 0,
          border: `1px solid ${PALETTE.lantern}`, color: PALETTE.lantern,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: '"Fraunces", serif', fontWeight: 600, fontSize: 14,
        }}>{n}</Box>
        <Typography variant="subtitle1" sx={{ fontFamily: '"Fraunces", serif', fontWeight: 600 }}>{titulo}</Typography>
      </Stack>
      <Box sx={{ pl: 5 }}>{children}</Box>
    </Box>
  );
}

const isoLocalHoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function NuevaAventura() {
  const nav = useNavigate();
  const { user } = useAuth();
  const [, setTick] = useState(0); // forzar re-render tras guardar la clave de IA
  const [tipo, setTipo] = useState("examen");
  const [ficheros, setFicheros] = useState([]);
  const [ficherosEj, setFicherosEj] = useState([]);  // solo para modo "mixto"
  const [tiempo, setTiempo] = useState(50);
  const [dias, setDias] = useState(1); // repartir teoria/ejercicios en N dias (1 = solo hoy)
  const [franjasPorDia, setFranjasPorDia] = useState({}); // { getDay: [{inicio,fin}] }
  const [fechaExamen, setFechaExamen] = useState("");
  const [intercalar, setIntercalar] = useState(false); // mezclar teoria+ejercicios
  const [titulo, setTitulo] = useState("");
  const [cargando, setCargando] = useState(false);
  const [estado, setEstado] = useState("");
  const [avisoPrevio, setAvisoPrevio] = useState(false);
  const [cacheMsg, setCacheMsg] = useState("");
  // Examen con ZIP unico: guardamos lo extraido para clasificar y confirmar antes de generar
  const [dlgClasificar, setDlgClasificar] = useState(false);
  const [docsExamen, setDocsExamen] = useState([]);
  const [textoExamen, setTextoExamen] = useState("");

  const vaciarCache = async () => {
    setCacheMsg("Vaciando...");
    try {
      const r = await limpiarCache();
      setCacheMsg(`Cache vaciada (${r.borrados || 0} aventuras). Listo para regenerar.`);
    } catch {
      setCacheMsg("No se pudo vaciar la cache (¿backend encendido?).");
    }
    setTimeout(() => setCacheMsg(""), 4000);
  };
  const [error, setError] = useState("");

  // Sube un PDF y devuelve { ruta, nombre } (o null si falla)
  const subir = async (fichero) => {
    if (!fichero || !user?.id) return null;
    try { return { ruta: await subirPDF(fichero, user.id), nombre: fichero.name }; }
    catch (e) { console.warn("No se pudo subir el PDF:", e.message); return null; }
  };

  // El examen ahora abre un dialogo de clasificacion tras leer los PDF, asi que no necesita
  // aviso previo aparte. Vamos directos.
  const alDarleGenerar = () => { generar(); };

  // Mete teoria/ejercicios en el planificador de HOY al crear (lo importante primero; extras si cabe).
  const autoPlanificar = async (aventuraId, misiones) => {
    try {
      const hoy = isoLocalHoy();
      const ms = misiones || [];
      const orden = [...ms.filter((m) => !m.esExtra), ...ms.filter((m) => m.esExtra)];
      const nd = Math.max(1, Number(dias) || 1);
      const conFranjas = hayFranjas(franjasPorDia);
      let franjasUsar = [];
      let fechaFin = hoy;
      if (!conFranjas) {
        // Sin franjas: desde AHORA, durante los minutos indicados (solo hoy).
        const now = new Date();
        const mm = Math.min(55, Math.ceil(now.getMinutes() / 5) * 5);
        franjasUsar = [{ inicio: `${String(now.getHours()).padStart(2, "0")}:${String(mm).padStart(2, "0")}`, fin: "23:30" }];
      } else if (nd > 1) {
        const f = new Date(); f.setDate(f.getDate() + (nd - 1));
        fechaFin = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
      }
      const ocupadas = await ocupadasPara({ desde: hoy, hasta: fechaFin, exceptoAventura: aventuraId });
      const { colocadas } = await planificarExamen({
        misiones: orden, fecha_inicio: hoy, fecha_examen: fechaFin,
        franjas: franjasUsar, franjasPorDia: conFranjas ? franjasPorDia : null, ocupadas, minutosDia: Number(tiempo) || 0,
      });
      await volcarExamenAPlanificador(aventuraId, colocadas || []);
    } catch (e) { console.warn("No se pudo auto-planificar:", e?.message); }
  };

  const generar = async () => {
    setAvisoPrevio(false);
    setError("");
    if (tipo === "mixto") {
      if (ficherosEj.length === 0) { setError("Sube el PDF de ejercicios."); return; }
    } else if (ficheros.length === 0) {
      setError("Sube al menos un PDF."); return;
    }
    setCargando(true);
    try {
      // ===== MODO EJERCICIOS CON TEORIA DE APOYO =====
      // La teoria NO genera aventura: se guarda su texto para que la IA base las pistas en ella
      // (estilo NotebookLM: solo usa la info de tus PDF, no se inventa nada).
      if (tipo === "mixto") {
        setEstado("Leyendo los ejercicios...");
        // varios PDF o un ZIP, con numeracion de pagina continua y rango por documento
        const { texto: textoEj, documentos: docsEj } = await extraerConDocumentos(ficherosEj, (p) => setEstado(p));

        let textoTeoria = "";
        let docsTeoria = [];
        if (ficheros.length > 0) {
          setEstado("Leyendo la teoria de apoyo...");
          const rT = await extraerConDocumentos(ficheros, (p) => setEstado(p));
          textoTeoria = rT.texto;
          docsTeoria = rT.documentos;
        }

        setEstado("Preparando los ejercicios...");
        const resEj = await generarAventura(
          { texto: textoEj, tipo: "problemas", tiempo: Number(tiempo), fecha_examen: null },
          (m) => setEstado(m)
        );

        // Subir TODOS los PDF de ejercicios y mapear cada mision a su documento por pagina
        setEstado("Guardando los PDF de ejercicios...");
        const pdfsEjercicios = [];
        for (const doc of docsEj) {
          const sub = await subir(doc.file);
          if (sub) pdfsEjercicios.push({ ...sub, desde: doc.desde, hasta: doc.hasta });
        }
        const misEj = (resEj.misiones || []).map((m) => {
          const d = pdfsEjercicios.find((x) => m.pagina_inicio >= x.desde && m.pagina_inicio <= x.hasta);
          return { ...m, fuente: "ejercicios", ...(d ? { pdfRuta: d.ruta, pdfOffset: d.desde - 1 } : {}) };
        });

        // Teoria opcional: si se pidio intercalar, generamos misiones de teoria y las mezclamos
        let misiones = misEj;
        let pdfsTeoria = [];
        if (textoTeoria && intercalar) {
          setEstado("Preparando la teoria...");
          const resT = await generarAventura(
            { texto: textoTeoria, tipo: "plan", tiempo: Number(tiempo), fecha_examen: null },
            (m) => setEstado(m)
          );
          setEstado("Guardando los PDF de teoria...");
          for (const doc of docsTeoria) {
            const sub = await subir(doc.file);
            if (sub) pdfsTeoria.push({ ...sub, desde: doc.desde, hasta: doc.hasta });
          }
          const misT = (resT.misiones || []).map((m) => {
            const d = pdfsTeoria.find((x) => m.pagina_inicio >= x.desde && m.pagina_inicio <= x.hasta);
            return { ...m, fuente: "teoria", ...(d ? { pdfRuta: d.ruta, pdfOffset: d.desde - 1 } : {}) };
          });
          misiones = reencadenar(intercalarMisiones(misT, misEj, "proporcional"));
        }

        const pdfs = [...pdfsEjercicios, ...pdfsTeoria];
        const misionesFin = marcarExtras(misiones, Number(tiempo) * Math.max(1, Number(dias) || 1));
        const data = {
          aventura: {
            ...(resEj.aventura || {}),
            tipo: "problemas",
            ficheros: docsEj.map((d) => d.nombre),
            ...(titulo ? { titulo } : {}),
          },
          misiones: misionesFin,
          pdf: pdfsEjercicios[0] || null, // PDF principal (compat)
          pdfs,                           // todos (ejercicios + teoria), con sus rangos
          teoriaApoyo: textoTeoria,       // texto de la teoria, para las pistas de la IA
          plan: { tipo: "problemas", tandasGeneradas: 1, totalTandas: 1, autoPlan: true },
        };
        const nueva = await crearAventura({ data, tipo: "problemas", titulo: data.aventura.titulo || "Aventura" });
        await autoPlanificar(nueva.id, data.misiones);
        nav(`/aventura/${nueva.id}`);
        return;
      }

      // ===== EXAMEN: un solo ZIP / varios PDF con teoria Y ejercicios mezclados =====
      // Extraemos, detectamos que es cada documento y abrimos el dialogo para que confirmes.
      // La generacion de verdad ocurre en confirmarExamen(), tras tu revision.
      if (tipo === "examen") {
        setEstado("Leyendo tus PDF...");
        const { texto, documentos } = await extraerConDocumentos(ficheros, (p) => setEstado(p));
        if (!texto || texto.length < 30) throw new Error("No pude extraer texto del PDF, ni siquiera con OCR.");
        const clasificados = clasificarDocumentos(texto, documentos);
        setTextoExamen(texto);
        setDocsExamen(clasificados);
        setDlgClasificar(true);
        setCargando(false);
        setEstado("");
        return;
      }

      // ===== PLAN de estudio (puede ir por tandas) =====
      setEstado("Leyendo tus PDF...");
      const { texto, documentos } = await extraerConDocumentos(ficheros, (p) => setEstado(p));
      if (!texto || texto.length < 30) throw new Error("No pude extraer texto del PDF, ni siquiera con OCR.");

      setEstado("La IA esta leyendo el material...");
      const res = await generarTanda(
        { texto, tipo: "plan", tiempo: Number(tiempo), fecha_examen: null, tanda: 1, idOffset: 0 },
        (mensaje) => setEstado(mensaje));

      setEstado("Guardando los PDF...");
      const pdfs = [];
      for (const doc of documentos) {
        const sub = await subir(doc.file);
        if (sub) pdfs.push({ ...sub, desde: doc.desde, hasta: doc.hasta });
      }
      const pdf = pdfs[0] || null;

      const misionesConPdf = (res.misiones || []).map((m) => {
        const doc = pdfs.find((d) => m.pagina_inicio >= d.desde && m.pagina_inicio <= d.hasta);
        return doc ? { ...m, pdfRuta: doc.ruta, pdfOffset: doc.desde - 1, fuente: "teoria" } : { ...m, fuente: "teoria" };
      });

      const misionesPlan = marcarExtras(misionesConPdf, Number(tiempo) * Math.max(1, Number(dias) || 1));
      const data = {
        aventura: { ...(res.aventura || {}), tipo: "plan", ficheros: documentos.map((d) => d.nombre) },
        misiones: misionesPlan,
        pdf,
        pdfs,
        plan: {
          fuente: texto, // el plan guarda el texto para poder continuar tandas
          tipo: "plan", tiempo: Number(tiempo), fecha_examen: null,
          fecha_inicio: isoLocalHoy(),
          tandasGeneradas: 1,
          totalTandas: res.totalTandas || 1,
          autoPlan: true,
        },
      };
      if (titulo) data.aventura.titulo = titulo;

      const nueva = await crearAventura({ data, tipo: "plan", titulo: data.aventura.titulo || "Aventura" });
      await autoPlanificar(nueva.id, data.misiones);
      nav(`/aventura/${nueva.id}`);
    } catch (e) {
      setError(e.message || "Algo fue mal generando la aventura.");
    } finally {
      setCargando(false);
      setEstado("");
    }
  };

  // Se ejecuta al confirmar el dialogo de clasificacion: genera teoria + ejercicios ya separados.
  const confirmarExamen = async () => {
    setError("");
    setCargando(true);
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
          fecha_inicio: isoLocalHoy(),
          tandasGeneradas: 1, totalTandas: 1, autoPlan: hayFranjas(franjasPorDia),
        },
      };

      const nueva = await crearAventura({ data, tipo: "examen", titulo: data.aventura.titulo || "Aventura" });

      if (hayFranjas(franjasPorDia)) {
        try {
          setEstado("Colocando las sesiones en tu horario...");
          // Leer lo que ya tienes en el planificador para colocar las sesiones en huecos libres
          const ocupadas = await ocupadasPara({ desde: data.plan.fecha_inicio, hasta: fechaExamen || undefined });
          const { colocadas } = await planificarExamen({
            misiones: data.misiones,
            fecha_inicio: data.plan.fecha_inicio,
            fecha_examen: fechaExamen || null,
            franjas: [],
            franjasPorDia,
            ocupadas,
          });
          await volcarExamenAPlanificador(nueva.id, colocadas || []);
        } catch (e) { console.warn("No se pudo volcar al planificador:", e.message); }
      }

      setDlgClasificar(false);
      nav(`/aventura/${nueva.id}`);
    } catch (e) {
      setError(e.message || "Algo fue mal generando la aventura.");
    } finally {
      setCargando(false);
      setEstado("");
    }
  };

  // Preparar examen propio usa IA: sin clave, mostramos el aviso para que la conecte.
  if (!obtenerIA()) return <OnboardingIA contexto="examen" onListo={() => setTick((t) => t + 1)} />;

  return (
    <Box sx={{ p: { xs: 3, md: 5 }, maxWidth: 820, mx: "auto" }}>
      <Typography variant="h3" sx={{ mb: 0.5 }}>Nueva aventura</Typography>
      <Typography color="text.secondary" sx={{ mb: 4 }}>
        Sube tus apuntes y elige como quieres afrontarlos.
      </Typography>

      <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, border: `1px solid #F2E9D814` }}>
        <Stack spacing={4}>
          <Seccion n={1} titulo="Preparar examen">
            <Typography variant="body2" color="text.secondary">
              Sube el material de tu examen y te preparo un plan de estudio con repaso, repartido hasta el día del examen.
            </Typography>
          </Seccion>


          <Seccion n={2} titulo={tipo === "mixto" ? "Sube ejercicios y teoría (la teoría ayudará con las pistas)" : "Sube tus apuntes (PDF)"}>
            {/* PDF de teoria (o el unico, en los otros modos) */}
            <Typography variant="body2" sx={{ mb: 0.75, color: PALETTE.textMuted }}>
              {tipo === "mixto" ? "PDF de teoría"
                : tipo === "examen" ? "PDF(s) del examen — puedes subir varios o un ZIP" : "PDF"}
            </Typography>
            <Button component="label" variant="outlined" startIcon={<UploadFileIcon />}
              sx={{ borderColor: `${PALETTE.lantern}55`, color: PALETTE.text }}>
              {tipo === "examen" ? "Elegir PDF(s) o ZIP" : "Elegir PDF"}
              <input hidden type="file" accept="application/pdf,.zip,application/zip" multiple
                onChange={(e) => setFicheros(Array.from(e.target.files))} />
            </Button>
            {tipo === "examen" && (
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>
                Sube TODO junto —teoría y ejercicios— en varios PDF o un solo ZIP. Yo separo qué es cada cosa
                y te lo enseño para que lo confirmes. Se reparte por días hasta el examen, con repaso.
              </Typography>
            )}
            {ficheros.length > 0 && (
              <Typography variant="body2" sx={{ mt: 1 }} color="text.secondary">
                {ficheros.map((f) => f.name).join(", ")}
              </Typography>
            )}

            {/* Segundo campo de ejercicios: SOLO en modo Ejercicios. En Examen va todo en el ZIP unico. */}
            {tipo === "mixto" && (
              <Box sx={{ mt: 2.5 }}>
                <Typography variant="body2" sx={{ mb: 0.75, color: PALETTE.textMuted }}>
                  PDF de ejercicios
                </Typography>
                <Button component="label" variant="outlined" startIcon={<UploadFileIcon />}
                  sx={{ borderColor: `${PALETTE.sage}55`, color: PALETTE.text }}>
                  Elegir PDF de ejercicios
                  <input hidden type="file" accept="application/pdf,.zip,application/zip" multiple
                    onChange={(e) => setFicherosEj(Array.from(e.target.files))} />
                </Button>
                {ficherosEj.length > 0 && (
                  <Typography variant="body2" sx={{ mt: 1 }} color="text.secondary">
                    {ficherosEj.map((f) => f.name).join(", ")}
                  </Typography>
                )}
              </Box>
            )}
          </Seccion>

          <Seccion n={3} titulo="Detalles">
            <TextField fullWidth label="Titulo (opcional)" value={titulo}
              onChange={(e) => setTitulo(e.target.value)} sx={{ mb: 2 }} />
            {(tipo === "plan" || tipo === "mixto") && (
              <Box>
                <TextField type="number" fullWidth label="¿Cuántos minutos quieres estudiar al día?" value={tiempo}
                  onChange={(e) => setTiempo(e.target.value)} sx={{ mb: 2 }} />
                <TextField type="number" fullWidth label="¿En cuántos días quieres repartirlo?" value={dias}
                  onChange={(e) => setDias(e.target.value)} inputProps={{ min: 1 }} helperText="Elegir solo uno implica solo estudiar hoy" sx={{ mb: 2 }} />
                <Typography variant="body2" sx={{ mb: 0.5, color: PALETTE.goldSoft, fontWeight: 600 }}>
                  Si quieres organizarlo en franjas horarias, elige tus franjas de estudio
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
                  Sin franjas horarias se colocara desde este momento durante los minutos que hayas indicado, con ellas se repartirá según tus preferencias
                </Typography>
                <FranjasSemana value={franjasPorDia} onChange={setFranjasPorDia} />
              </Box>
            )}
            {tipo === "examen" && (
              <Box>
                <Typography variant="body2" sx={{ mb: 0.75, color: PALETTE.textMuted }}>Fecha del examen</Typography>
                <TextField type="date" fullWidth
                  value={fechaExamen} onChange={(e) => setFechaExamen(e.target.value)} sx={{ mb: 3 }} />
                <Typography variant="body2" sx={{ mb: 1, color: PALETTE.goldSoft, fontWeight: 600 }}>
                  Tus horas de estudio (opcional)
                </Typography>
                <FranjasSemana value={franjasPorDia} onChange={setFranjasPorDia} />
                {hayFranjas(franjasPorDia) && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
                    El estudio del examen se repartirá en estas horas y aparecerá en tu planificador
                  </Typography>
                )}
              </Box>
            )}
            {tipo === "problemas" && (
              <Typography variant="body2" color="text.secondary">
                La IA se encargará de crear una misión con los problemas y dará pistas. Recuerda que las IAG pueden cometer errores y siempre debes comprobar estas pistas. Si algo no te cuadra no dudes en llevarlo al foro de dudas para que tus compañeros y profesores puedan ayudarte.
              </Typography>
            )}
            {tipo === "mixto" && (
              <Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                  Se crea una mision por ejercicio, con pizarra para resolver y pistas de la IA.
                  Si subes el PDF de teoria, la IA basara las pistas SOLO en tus apuntes (sin inventar).
                </Typography>
                {ficheros.length > 0 && (
                  <FormControlLabel
                    control={<Switch checked={intercalar} onChange={(e) => setIntercalar(e.target.checked)} />}
                    label="Intercalar teoría y ejercicios"
                    sx={{ color: PALETTE.text }}
                  />
                )}
              </Box>
            )}
          </Seccion>

          {error && <Alert severity="error">{error}</Alert>}

          <Button variant="contained" size="large" onClick={alDarleGenerar} disabled={cargando}
            startIcon={cargando ? <CircularProgress size={18} color="inherit" /> : <AutoAwesomeIcon />}>
            {cargando ? (estado || "Generando...") : "Generar aventura"}
          </Button>

          {/* Paso de revision: teoria vs ejercicios antes de generar el examen */}
          <DialogoClasificacion
            open={dlgClasificar}
            docs={docsExamen}
            cargando={cargando}
            estado={estado}
            onCambiar={(i, v) => setDocsExamen(docsExamen.map((d, k) => (k === i ? { ...d, tipo: v } : d)))}
            onBorrar={(i) => setDocsExamen(docsExamen.filter((_, k) => k !== i))}
            onConfirmar={confirmarExamen}
            onCancelar={() => { if (!cargando) setDlgClasificar(false); }}
          />

          <Button onClick={vaciarCache} disabled={cargando} size="small"
            sx={{ alignSelf: "center", color: PALETTE.textMuted, textTransform: "none" }}>
            {cacheMsg || "Vaciar cache (regenerar desde cero en la proxima)"}
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
}
