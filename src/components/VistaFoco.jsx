import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box, Typography, Button, Chip, Stack, IconButton, Tooltip, Paper, Alert,
  CircularProgress, TextField, Menu, MenuItem,
  Dialog, DialogTitle, DialogContent, DialogActions,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBackRounded";
import PlayArrowIcon from "@mui/icons-material/PlayArrowRounded";
import PauseIcon from "@mui/icons-material/PauseRounded";
import RestartAltIcon from "@mui/icons-material/RestartAltRounded";
import CheckIcon from "@mui/icons-material/CheckRounded";
import VolumeUpIcon from "@mui/icons-material/VolumeUpRounded";
import StopIcon from "@mui/icons-material/StopRounded";
import NavigateBeforeIcon from "@mui/icons-material/NavigateBeforeRounded";
import NavigateNextIcon from "@mui/icons-material/NavigateNextRounded";
import FileDownloadIcon from "@mui/icons-material/FileDownloadRounded";
import MenuBookIcon from "@mui/icons-material/MenuBookRounded";
import EditNoteIcon from "@mui/icons-material/EditNoteRounded";
import ForumIcon from "@mui/icons-material/ForumRounded";
import { PALETTE, BLOOM } from "../designTokens";
import Filigranas from "./Filigranas";
import PdfAnotable from "./PdfAnotable";
import PanelFlotante from "./PanelFlotante";
import CuadernoPanel from "./CuadernoPanel";
import Ejercicio from "./Ejercicio";
import { exportarPdfAnotado } from "../lib/exportarPdf";

const DESCANSO_MIN = 5;
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export default function VistaFoco({
  mision, lowStim, yaCompletada, onCompletar, onVolver,
  pdfUrl = null, pdfOffset = 0,
  anotaciones = {}, onAnotar,
  cuaderno = "", onCuaderno,
  pizarra = [], onPizarra,
  teoriaApoyo = "",
  onEvento,
  instruccion = "",
}) {
  const navegar = useNavigate();
  const [fbAbierto, setFbAbierto] = useState(false);
  const [fbDif, setFbDif] = useState("");
  const [fbPistas, setFbPistas] = useState("");
  const [fbComentario, setFbComentario] = useState("");
  const citaRef = useRef(null);
  const [cita, setCita] = useState(null);
  useEffect(() => {
    const onUp = (e) => {
      const sg = window.getSelection ? window.getSelection() : null;
      const texto = sg ? sg.toString().trim() : "";
      if (texto.length >= 8 && citaRef.current && sg.anchorNode && citaRef.current.contains(sg.anchorNode)) {
        const x = e.changedTouches ? e.changedTouches[0].clientX : e.clientX;
        const y = e.changedTouches ? e.changedTouches[0].clientY : e.clientY;
        setCita({ texto: texto.slice(0, 400), x, y });
      } else { setCita(null); }
    };
    document.addEventListener("mouseup", onUp);
    document.addEventListener("touchend", onUp);
    return () => { document.removeEventListener("mouseup", onUp); document.removeEventListener("touchend", onUp); };
  }, []);
  const esEjercicio = !!(mision.enunciado || mision.fuente === "ejercicios");

  // Analitica: tiempo ACTIVO del alumno en esta mision (no cuenta con la pestaña oculta). Se vuelca al salir.
  useEffect(() => {
    let acumulado = 0;
    let desde = document.visibilityState === "visible" ? Date.now() : null;
    const onVis = () => {
      if (document.visibilityState === "visible") desde = Date.now();
      else if (desde) { acumulado += Date.now() - desde; desde = null; }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      if (desde) acumulado += Date.now() - desde;
      const seg = Math.min(3600, Math.round(acumulado / 1000));
      if (seg >= 3 && onEvento) {
        onEvento("tiempo", { titulo: mision.titulo, paginas: [mision.pagina_inicio, mision.pagina_fin], segundos: seg });
      }
    };
  }, [mision?.id]);
  const [panelAbierto, setPanelAbierto] = useState(true); // cuaderno / espacio flotante
  const bloom = BLOOM[mision.habilidad_bloom] || { label: "", color: PALETTE.lantern };
  const focoMin = Math.min(Math.max(mision.minutos_estimados || 25, 1), 60);

  // Compatibilidad: aventuras nuevas traen extracto/flashcards; las viejas, resumen/tips
  const extracto = mision.extracto || mision.resumen || "";
  const flashcards = (mision.flashcards && mision.flashcards.length)
    ? mision.flashcards
    : (mision.tips_teoria || []).map((t, i) => ({ frente: `Idea ${i + 1}`, reverso: t }));

  // Paginas LOCALES del PDF de esta mision. Las misiones guardan paginas GLOBALES
  // (numeracion continua entre varios PDF); el PDF real empieza en 1, asi que restamos el offset.
  const offset = pdfOffset || 0;
  const pIni = Math.max(1, (mision.pagina_inicio || 1) - offset);
  const pFin = Math.max(pIni, (mision.pagina_fin || mision.pagina_inicio || 1) - offset);

  // --- Lector de voz ---
  const [leyendo, setLeyendo] = useState(false);
  const leer = (texto) => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    if (leyendo) { setLeyendo(false); return; }
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = "es-ES";
    u.onend = () => setLeyendo(false);
    setLeyendo(true);
    window.speechSynthesis.speak(u);
  };
  useEffect(() => () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }, []);

  // --- Cuaderno (apuntes de la aventura; se guardan con un pequeno retardo) ---
  const [notas, setNotas] = useState(cuaderno || "");
  const notasRef = useRef(cuaderno || "");
  const guardarNotas = useRef(null);
  const cambiarNotas = (v) => {
    setNotas(v); notasRef.current = v;
    if (guardarNotas.current) clearTimeout(guardarNotas.current);
    guardarNotas.current = setTimeout(() => onCuaderno?.(v), 1000);
  };
  useEffect(() => () => {
    if (guardarNotas.current) clearTimeout(guardarNotas.current);
    onCuaderno?.(notasRef.current);
    // eslint-disable-next-line
  }, []);

  // --- Exportar el PDF con mis anotaciones + cuaderno + pizarra ---
  const [exportando, setExportando] = useState(false);
  const [menuExp, setMenuExp] = useState(null);
  const exportar = async (modo) => {
    setMenuExp(null);
    if (!pdfUrl) return;
    setExportando(true);
    try {
      await exportarPdfAnotado({
        url: pdfUrl, paginaInicio: pIni, paginaFin: pFin,
        anotaciones, cuaderno: notasRef.current, pizarra,
        titulo: mision.titulo || "mis-apuntes", modo,
      });
    } catch (e) {
      alert(e?.message || "No se pudo exportar el PDF.");
    } finally {
      setExportando(false);
    }
  };

  // --- Pomodoro ---
  const [fase, setFase] = useState("foco");
  const [segundos, setSegundos] = useState(focoMin * 60);
  const [corriendo, setCorriendo] = useState(false);
  const totalFase = (fase === "foco" ? focoMin : DESCANSO_MIN) * 60;
  useEffect(() => {
    if (!corriendo) return;
    const id = setInterval(() => {
      setSegundos((s) => {
        if (s <= 1) { clearInterval(id); setCorriendo(false); setFase((f) => (f === "foco" ? "descanso" : "foco")); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [corriendo]);
  useEffect(() => { setSegundos((fase === "foco" ? focoMin : DESCANSO_MIN) * 60); }, [fase, focoMin]);
  const colorFase = fase === "foco" ? PALETTE.lantern : PALETTE.sage;
  const progreso = totalFase > 0 ? (1 - segundos / totalFase) * 100 : 0;

  // --- Flashcards ---
  const [idx, setIdx] = useState(0);
  const [volteada, setVolteada] = useState(false);
  const fc = flashcards[Math.min(idx, flashcards.length - 1)] || null;
  const irA = (n) => { setIdx(n); setVolteada(false); };

  // --- Celebracion ---
  const [celebrando, setCelebrando] = useState(false);
  const completar = () => {
    if (lowStim) { onCompletar(); return; }
    setCelebrando(true);
    setTimeout(() => onCompletar(), 950);
  };

  const cerrarFbYCompletar = () => { setFbAbierto(false); completar(); };
  const enviarFeedback = () => {
    const datos = { titulo: mision.titulo };
    if (fbDif) datos.dificultad = fbDif;
    if (esEjercicio && fbPistas) datos.pistasUtiles = fbPistas;
    if (fbComentario.trim()) datos.comentario = fbComentario.trim().slice(0, 500);
    if (Object.keys(datos).length > 1) onEvento?.("feedback", datos);
    cerrarFbYCompletar();
  };

  // Alto del area de estudio (PDF y cuaderno a juego) en escritorio
  const ALTO_ESTUDIO = { xs: 460, md: "74vh" };

  const botonExportar = pdfUrl && (
    <>
      <Button size="small" variant="outlined" disabled={exportando}
        startIcon={exportando ? <CircularProgress size={14} color="inherit" /> : <FileDownloadIcon />}
        onClick={(e) => setMenuExp(e.currentTarget)}
        sx={{ borderColor: `${PALETTE.sage}66`, color: PALETTE.text }}>
        {exportando ? "Exportando..." : "Exportar con mis apuntes"}
      </Button>
      <Menu anchorEl={menuExp} open={!!menuExp} onClose={() => setMenuExp(null)}>
        <MenuItem onClick={() => exportar("mision")}>Solo las paginas de esta mision</MenuItem>
        <MenuItem onClick={() => exportar("anotadas")}>Solo las paginas que anote</MenuItem>
        <MenuItem onClick={() => exportar("todo")}>El PDF entero</MenuItem>
      </Menu>
    </>
  );

  // Panel de apuntes: texto O dibujo (pizarra). El texto lo controla VistaFoco (para exportarlo).
  const panelContenido = (
    <CuadernoPanel
      modoInicial={esEjercicio ? "dibujar" : "texto"}
      texto={notas}
      onTexto={cambiarNotas}
      pizarra={pizarra}
      onPizarra={onPizarra}
    />
  );

  // El PDF fluye dentro de la pagina (sin scroll propio): se lee scrolleando la pagina entera.
  const pdfBox = pdfUrl && (
    <Box sx={{ width: "100%", border: `1px solid ${PALETTE.goldLine}`, borderRadius: 2, background: PALETTE.dusk, p: 0.5 }}>
      <PdfAnotable
        url={pdfUrl}
        paginaInicio={pIni}
        paginaFin={pFin}
        anotaciones={anotaciones}
        onAnotar={onAnotar}
      />
    </Box>
  );

  return (
    <Box ref={citaRef} sx={{ position: "absolute", inset: 0, zIndex: 20, display: "flex", flexDirection: "column", background: PALETTE.twilight, color: PALETTE.text }}>
      {cita && (
        <Box sx={{ position: "fixed", left: cita.x, top: cita.y + 14, zIndex: 1600, transform: "translateX(-50%)" }}>
          <Button size="small" variant="contained" startIcon={<ForumIcon />}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const t = cita.texto; setCita(null);
              const cuerpo = `Sobre esto: "${t}"\n\nMi duda: `;
              navegar(`/foro?pregunta=${encodeURIComponent(cuerpo)}&tema=${encodeURIComponent(mision.titulo || "")}`);
            }}>
            Preguntar sobre esto
          </Button>
        </Box>
      )}
      {/* Cabecera fija: volver + reloj constante */}
      <Box sx={{
        flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between",
        px: 2, py: 1, borderBottom: "1px solid #ffffff14", background: `${PALETTE.twilight}EE`,
      }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Button onClick={onVolver} startIcon={<ArrowBackIcon />} sx={{ color: PALETTE.textMuted }}>Volver</Button>
          <Button size="small" onClick={() => setPanelAbierto((v) => !v)}
            startIcon={esEjercicio ? <EditNoteIcon /> : <MenuBookIcon />}
            sx={{ color: panelAbierto ? PALETTE.lantern : PALETTE.textMuted, textTransform: "none" }}>
            {esEjercicio ? "Tu espacio" : "Cuaderno"}
          </Button>
        </Stack>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <Box sx={{ width: 8, height: 8, borderRadius: "50%", background: colorFase }} />
          <Typography variant="caption" sx={{ color: colorFase, textTransform: "uppercase", letterSpacing: 1 }}>
            {fase === "foco" ? "Foco" : "Descanso"}
          </Typography>
          <Typography sx={{ fontFamily: '"Fraunces", serif', fontSize: 20, minWidth: 58, textAlign: "center" }}>{mmss(segundos)}</Typography>
        </Stack>
      </Box>

      {/* Cuerpo con scroll */}
      <Box sx={{ flex: 1, overflowY: "auto" }}>
        <Box sx={{ maxWidth: 1320, mx: "auto", px: { xs: 2, md: 4 }, pt: 2, pb: 6, display: "flex", flexDirection: "column", gap: 3 }}>

          {/* Cabecera de la mision */}
          <Box>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
              <Chip size="small" label={bloom.label} sx={{ background: `${bloom.color}22`, border: `1px solid ${bloom.color}66` }} />
              {mision.dia ? <Chip size="small" label={`Dia ${mision.dia}`} sx={{ background: `${PALETTE.lantern}22`, border: `1px solid ${PALETTE.lantern}55` }} /> : null}
              {mision.esExtra ? <Chip size="small" label="Extra opcional" sx={{ background: "#ffffff14", border: "1px solid #ffffff33", color: PALETTE.textMuted }} /> : null}
              <Typography variant="caption" color="text.secondary">{mision.minutos_estimados} min · {mision.xp} XP</Typography>
            </Stack>
            <Typography variant="h4" sx={{ lineHeight: 1.15 }}>{mision.titulo}</Typography>
          </Box>

          {esEjercicio ? (
            /* ===== MISION DE EJERCICIO: enunciado a lo grande; tu espacio FLOTA; pistas debajo ===== */
            <>
              {pdfUrl && (
                <Box>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1, flexWrap: "wrap", gap: 1 }}>
                    <Typography variant="overline" sx={{ color: PALETTE.lantern }}>El enunciado. Puedes escribir encima como una pizarra o en el cuaderno y guardarlo como pdf editado</Typography>
                    {botonExportar}
                  </Stack>
                  {pdfBox}
                </Box>
              )}
              <Box sx={{ width: "100%", maxWidth: 980, mx: "auto" }}>
                <Ejercicio enunciado={mision.enunciado || mision.resumen || mision.titulo} teoria={teoriaApoyo} instruccion={instruccion} pistasPre={mision.pistasPre || []} onIrAlForo={() => navegar("/foro?tema=" + encodeURIComponent(mision.titulo || ""))}
                  onPista={(d) => onEvento?.("pista", { titulo: mision.titulo, ...d })} />
              </Box>
            </>
          ) : (
            /* ===== MISION DE TEORIA: PDF grande + cuaderno; debajo conceptos + flashcards ===== */
            <>
              {pdfUrl && (
                <Box>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1, flexWrap: "wrap", gap: 1 }}>
                    <Typography variant="overline" sx={{ color: PALETTE.lantern }}>Tu material. Puedes escribir encima como una pizarra o en el cuaderno y guardarlo como pdf editado</Typography>
                    {botonExportar}
                  </Stack>
                  {pdfBox}
                </Box>
              )}

              {/* Conceptos principales (resumen) */}
              <Box sx={{ width: "100%", maxWidth: 880, mx: "auto" }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="overline" sx={{ color: PALETTE.lantern }}>Conceptos principales</Typography>
                  <Tooltip title={leyendo ? "Parar" : "Escuchar"}>
                    <IconButton size="small" onClick={() => leer(extracto)} sx={{ color: PALETTE.textMuted }}>
                      {leyendo ? <StopIcon fontSize="small" /> : <VolumeUpIcon fontSize="small" />}
                    </IconButton>
                  </Tooltip>
                </Stack>
                <Paper elevation={0} sx={{ position: "relative", overflow: "hidden", p: 3, px: 4, border: `1px solid ${PALETTE.goldLine}`, background: PALETTE.panel }}>
                  <Filigranas />
                  <Typography sx={{ lineHeight: 1.75, fontSize: 16.5, whiteSpace: "pre-line" }}>
                    {extracto || "Parte del material para estudiar"}
                  </Typography>
                </Paper>
              </Box>

              {/* Repaso: flashcards girables */}
              {fc && (
                <Box sx={{ width: "100%", maxWidth: 880, mx: "auto" }}>
                  <Typography variant="overline" sx={{ color: PALETTE.sage }}>Repaso · toca la tarjeta para girarla</Typography>
                  <Paper elevation={0} onClick={() => setVolteada((v) => !v)} sx={{
                    mt: 1, p: 3, minHeight: 130, cursor: "pointer", textAlign: "center",
                    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                    border: `1px solid ${volteada ? PALETTE.sage + "66" : "#F2E9D814"}`,
                    background: PALETTE.panel, transition: "border-color .2s ease",
                  }}>
                    <Typography variant="caption" color="text.secondary" sx={{ mb: 1 }}>
                      {volteada ? "Respuesta" : "Pregunta"}
                    </Typography>
                    <Typography sx={{ fontSize: 17, lineHeight: 1.5 }}>
                      {volteada ? fc.reverso : fc.frente}
                    </Typography>
                  </Paper>
                  {flashcards.length > 1 && (
                    <Stack direction="row" spacing={2} alignItems="center" justifyContent="center" sx={{ mt: 1.5, width: "100%" }}>
                      <IconButton size="small" onClick={() => irA(Math.max(0, idx - 1))} disabled={idx === 0} sx={{ color: PALETTE.text }}><NavigateBeforeIcon /></IconButton>
                      <Typography variant="body2" color="text.secondary" sx={{ minWidth: 48, textAlign: "center" }}>{idx + 1} / {flashcards.length}</Typography>
                      <IconButton size="small" onClick={() => irA(Math.min(flashcards.length - 1, idx + 1))} disabled={idx === flashcards.length - 1} sx={{ color: PALETTE.text }}><NavigateNextIcon /></IconButton>
                    </Stack>
                  )}
                </Box>
              )}
            </>
          )}

          {/* Temporizador (mas compacto) + completar */}
          <Box sx={{ width: "100%", maxWidth: 880, mx: "auto", display: "flex", flexDirection: "column", alignItems: "center", gap: 1.5, mt: 1 }}>
            <Box sx={{ position: "relative", display: "inline-flex" }}>
              <CircularProgress variant="determinate" value={progreso} size={112} thickness={3} sx={{ color: colorFase }} />
              <Box sx={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <Typography variant="caption" sx={{ color: colorFase, textTransform: "uppercase", letterSpacing: 1, fontSize: 10 }}>
                  {fase === "foco" ? "Foco" : "Descanso"}
                </Typography>
                <Typography sx={{ fontFamily: '"Fraunces", serif', fontSize: 26, lineHeight: 1 }}>{mmss(segundos)}</Typography>
              </Box>
            </Box>
            <Stack direction="row" spacing={1} alignItems="center">
              <Button variant="contained" onClick={() => setCorriendo((c) => !c)} startIcon={corriendo ? <PauseIcon /> : <PlayArrowIcon />}>
                {corriendo ? "Pausar" : "Empezar"}
              </Button>
              <Tooltip title="Reiniciar">
                <IconButton onClick={() => { setCorriendo(false); setSegundos(totalFase); }} sx={{ color: PALETTE.textMuted }} aria-label="Reiniciar">
                  <RestartAltIcon />
                </IconButton>
              </Tooltip>
            </Stack>

            {!corriendo && segundos === 0 && (
              <Alert severity="success" sx={{ width: "100%" }}>{fase === "descanso" ? "¡Foco completado! Toca un descanso." : "Descanso terminado. ¿Otra ronda?"}</Alert>
            )}

            {yaCompletada ? (
              <Chip icon={<CheckIcon />} label="Mision completada" color="secondary" variant="outlined" sx={{ alignSelf: "center", mt: 1 }} />
            ) : (
              <Button fullWidth variant="contained" color="secondary" size="large" startIcon={<CheckIcon />} onClick={() => setFbAbierto(true)} sx={{ mt: 1 }}>
                Completar mision
              </Button>
            )}

            <Dialog open={fbAbierto} onClose={cerrarFbYCompletar} fullWidth maxWidth="xs">
              <DialogTitle sx={{ fontFamily: '"Fraunces", serif' }}>¿Cómo ha ido?</DialogTitle>
              <DialogContent>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Es opcional y ayuda a tu profe a saber qué ajustar. Puedes saltarlo.
                </Typography>
                <Typography variant="body2" sx={{ mb: 0.5, fontWeight: 600 }}>¿Qué tal esta parte?</Typography>
                <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: "wrap", gap: 1 }}>
                  {[["facil", "😌 Fácil"], ["normal", "😐 Normal"], ["dificil", "😓 Difícil"]].map(([v, l]) => (
                    <Button key={v} size="small" variant={fbDif === v ? "contained" : "outlined"}
                      onClick={() => setFbDif(fbDif === v ? "" : v)}
                      sx={fbDif === v ? {} : { color: PALETTE.text, borderColor: PALETTE.goldLine }}>{l}</Button>
                  ))}
                </Stack>
                {esEjercicio && (
                  <>
                    <Typography variant="body2" sx={{ mb: 0.5, fontWeight: 600 }}>¿Te ayudaron las pistas?</Typography>
                    <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: "wrap", gap: 1 }}>
                      {[["si", "👍 Sí"], ["no", "👎 No"], ["nouse", "No usé"]].map(([v, l]) => (
                        <Button key={v} size="small" variant={fbPistas === v ? "contained" : "outlined"}
                          onClick={() => setFbPistas(fbPistas === v ? "" : v)}
                          sx={fbPistas === v ? {} : { color: PALETTE.text, borderColor: PALETTE.goldLine }}>{l}</Button>
                      ))}
                    </Stack>
                  </>
                )}
                <TextField fullWidth multiline minRows={2} size="small" label="¿Algo para tu profe? (opcional)"
                  placeholder="Ej.: lo que más me costó fue..."
                  value={fbComentario} onChange={(e) => setFbComentario(e.target.value)} />
              </DialogContent>
              <DialogActions>
                <Button onClick={cerrarFbYCompletar}>Saltar</Button>
                <Button variant="contained" onClick={enviarFeedback}>Enviar y completar</Button>
              </DialogActions>
            </Dialog>
          </Box>

        </Box>
      </Box>

      {/* Panel flotante: cuaderno (teoria) o tu espacio para resolver (ejercicio) */}
      {panelAbierto && (
        <PanelFlotante
          titulo={esEjercicio ? "Tu espacio para resolver" : "Cuaderno"}
          tamInicial={esEjercicio ? { w: 480, h: 520 } : { w: 380, h: 460 }}
        >
          {panelContenido}
        </PanelFlotante>
      )}

      {celebrando && (
        <Box sx={{
          position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none", zIndex: 30,
          "@keyframes pop": { "0%": { transform: "scale(0.6)", opacity: 0 }, "40%": { transform: "scale(1.1)", opacity: 1 }, "100%": { transform: "scale(1)", opacity: 0 } },
        }}>
          <Box sx={{ textAlign: "center", animation: "pop .95s ease-out forwards" }}>
            <Box component="svg" width={90} height={90} viewBox="0 0 24 24" sx={{ color: PALETTE.lantern, filter: `drop-shadow(0 0 16px ${PALETTE.lantern})` }}>
              <path d="M12 1l2.3 7.7L22 11l-7.7 2.3L12 21l-2.3-7.7L2 11l7.7-2.3z" fill="currentColor" />
            </Box>
            <Typography variant="h5" sx={{ fontFamily: '"Fraunces", serif', color: PALETTE.lantern }}>+{mision.xp} XP</Typography>
          </Box>
        </Box>
      )}
    </Box>
  );
}
