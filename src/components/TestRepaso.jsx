import { useState } from "react";
import {
  Box, Typography, Button, Paper, Radio, RadioGroup, FormControlLabel, LinearProgress,
  CircularProgress, Alert, Chip,
} from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircleRounded";
import CancelIcon from "@mui/icons-material/CancelRounded";
import QuizIcon from "@mui/icons-material/QuizRounded";
import ReplayIcon from "@mui/icons-material/ReplayRounded";
import WarningAmberIcon from "@mui/icons-material/WarningAmberRounded";
import ForumIcon from "@mui/icons-material/ForumRounded";
import { PALETTE } from "../designTokens";
import { generarTest, materialDeMisiones } from "../lib/test";

// Test de repaso de opción múltiple sobre lo estudiado en la aventura.
// misiones = las de la aventura (para sacar el material). onTerminar(aciertos, total) opcional.
// Arma un texto de "cita" de una pregunta del test para llevarla al foro.
function textoParaForo(p, respuestaDada) {
  const ops = p.opciones.map((o, k) => `${String.fromCharCode(65 + k)}) ${o}`).join("\n");
  const tuResp = (respuestaDada != null) ? `\nMi respuesta: ${p.opciones[respuestaDada]}` : "";
  return `Duda sobre esta pregunta del test:\n\n"${p.pregunta}"\n${ops}\n\nLa IA marca como correcta: ${p.opciones[p.correcta]}${tuResp}\n\nMi duda: `;
}

export default function TestRepaso({ misiones = [], onTerminar, onLlevarAlForo, guardado = null, onGuardar, onFeedback, testFijo = null }) {
  const [estado, setEstado] = useState(guardado?.estado || "inicio"); // inicio | cargando | test | resultado
  const [fbTestDado, setFbTestDado] = useState(false);
  const [preguntas, setPreguntas] = useState(guardado?.preguntas || []);
  const [i, setI] = useState(guardado?.i || 0);
  const [respuestas, setRespuestas] = useState(guardado?.respuestas || []); // índice elegido por pregunta
  const [sel, setSel] = useState(null);
  const [error, setError] = useState("");

  const empezar = async () => {
    setError(""); setEstado("cargando");
    try {
      let ps;
      if (testFijo?.preguntas?.length) {
        ps = testFijo.preguntas; // test del profesor, igual para toda la clase
      } else {
        const material = materialDeMisiones(misiones);
        if (material.length < 40) throw new Error("Aún no hay suficiente material estudiado para un test.");
        ps = await generarTest(material, 8);
      }
      setPreguntas(ps); setRespuestas([]); setI(0); setSel(null); setEstado("test");
      onGuardar?.({ estado: "test", preguntas: ps, i: 0, respuestas: [] });
    } catch (e) { setError(e.message); setEstado("inicio"); }
  };

  const responder = () => {
    if (sel == null) return;
    const nuevas = [...respuestas, sel];
    setRespuestas(nuevas);
    setSel(null);
    if (i + 1 < preguntas.length) {
      const ni = i + 1; setI(ni);
      onGuardar?.({ estado: "test", preguntas, i: ni, respuestas: nuevas });
    } else {
      setEstado("resultado");
      const aciertos = nuevas.filter((r, k) => r === preguntas[k].correcta).length;
      const fallos = nuevas.map((r, k) => (r !== preguntas[k].correcta ? k : -1)).filter((x) => x >= 0);
      onTerminar?.(aciertos, preguntas.length, fallos);
      onGuardar?.({ estado: "resultado", preguntas, i, respuestas: nuevas });
    }
  };

  if (estado === "inicio") {
    return (
      <Paper elevation={0} sx={{ p: 3, border: `1px solid ${PALETTE.goldLine}`, textAlign: "center" }}>
        <QuizIcon sx={{ fontSize: 48, color: PALETTE.lantern, mb: 1 }} />
        <Typography variant="h6" sx={{ mb: 1 }}>Test de repaso</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Pon a prueba lo que has estudiado. Responder preguntas fija mucho mejor el conocimiento
          que releer (es la práctica de recuperación).
        </Typography>
        <Alert severity="warning" icon={<WarningAmberIcon />} sx={{ mb: 2, textAlign: "left" }}>
          Las preguntas las genera una IA y <b>pueden tener errores</b>. No las tomes como verdad
          absoluta ni como sustituto de los materiales o del criterio de tu profesor. Si algo no te
          cuadra, <b>llévalo al foro de dudas</b> de tu clase.
        </Alert>
        {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}
        <Button variant="contained" startIcon={<QuizIcon />} onClick={empezar}>Empezar test</Button>
      </Paper>
    );
  }

  if (estado === "cargando") {
    return (
      <Paper elevation={0} sx={{ p: 4, border: `1px solid ${PALETTE.goldLine}`, textAlign: "center" }}>
        <CircularProgress sx={{ mb: 2 }} />
        <Typography variant="body2" color="text.secondary">Creando tus preguntas...</Typography>
      </Paper>
    );
  }

  if (estado === "resultado") {
    const aciertos = respuestas.filter((r, k) => r === preguntas[k].correcta).length;
    const pct = Math.round((aciertos / preguntas.length) * 100);
    const bien = pct >= 70;
    return (
      <Box>
        <Paper elevation={0} sx={{ p: 3, border: `1px solid ${bien ? PALETTE.sage : "#E8A85A"}`, textAlign: "center", mb: 2 }}>
          <Typography variant="h4" sx={{ fontFamily: '"Fraunces", serif', color: bien ? PALETTE.sage : "#E8A85A" }}>
            {aciertos} / {preguntas.length}
          </Typography>
          <Typography variant="body1" sx={{ mt: 1 }}>
            {bien ? "¡Muy bien! Dominas el material. 🎉" : "Buen intento. Repasa lo que falló y vuelve a intentarlo. 💪"}
          </Typography>
          <Button variant="outlined" startIcon={<ReplayIcon />} onClick={empezar} sx={{ mt: 2 }}>Otro test</Button>
          {!fbTestDado ? (
            <Box sx={{ mt: 2 }}>
              <Typography variant="body2" sx={{ mb: 0.5 }}>¿Te ha ayudado el test?</Typography>
              <Box sx={{ display: "flex", gap: 1, justifyContent: "center" }}>
                <Button size="small" variant="outlined" onClick={() => { onFeedback?.("si"); setFbTestDado(true); }}>👍 Sí</Button>
                <Button size="small" variant="outlined" onClick={() => { onFeedback?.("no"); setFbTestDado(true); }}>👎 No</Button>
              </Box>
            </Box>
          ) : (
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>¡Gracias por tu opinión!</Typography>
          )}
        </Paper>

        {/* Aviso permanente de IA + invitacion al foro */}
        <Alert severity="warning" icon={<WarningAmberIcon />} sx={{ mb: 2 }}>
          Recuerda: estas respuestas las genera una IA y pueden equivocarse. Ante cualquier duda o algo
          que no te cuadre, llévalo al <b>foro de dudas</b> de tu clase. Puedes enviar cualquier pregunta
          directamente desde aquí.
        </Alert>

        {/* Repaso de las respuestas */}
        <Typography variant="overline" sx={{ color: PALETTE.goldSoft }}>Revisa tus respuestas</Typography>
        {preguntas.map((p, k) => {
          const acerto = respuestas[k] === p.correcta;
          return (
            <Paper key={k} elevation={0} sx={{ p: 2, mb: 1, border: `1px solid ${PALETTE.goldLine}`, borderLeft: `4px solid ${acerto ? PALETTE.sage : "#E8563F"}` }}>
              <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start" }}>
                {acerto ? <CheckCircleIcon sx={{ color: PALETTE.sage }} /> : <CancelIcon sx={{ color: "#E8563F" }} />}
                <Box sx={{ flex: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{p.pregunta}</Typography>
                  <Typography variant="body2" sx={{ color: PALETTE.sage, mt: 0.5 }}>
                    Correcta: {p.opciones[p.correcta]}
                  </Typography>
                  {!acerto && respuestas[k] != null && (
                    <Typography variant="body2" sx={{ color: PALETTE.textMuted }}>
                      Tú: {p.opciones[respuestas[k]]}
                    </Typography>
                  )}
                  {p.explicacion && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>{p.explicacion}</Typography>}
                  {onLlevarAlForo && (
                    <Button size="small" startIcon={<ForumIcon />} sx={{ mt: 1, color: PALETTE.textMuted }}
                      onClick={() => onLlevarAlForo(textoParaForo(p, respuestas[k]))}>
                      Preguntar esto en el foro
                    </Button>
                  )}
                </Box>
              </Box>
            </Paper>
          );
        })}
      </Box>
    );
  }

  // estado === "test"
  const p = preguntas[i];
  return (
    <Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", mb: 1 }}>
        <Typography variant="caption" color="text.secondary">Pregunta {i + 1} de {preguntas.length}</Typography>
      </Box>
      <LinearProgress variant="determinate" value={(i / preguntas.length) * 100}
        sx={{ height: 6, borderRadius: 3, mb: 2, backgroundColor: `${PALETTE.text}14`,
          "& .MuiLinearProgress-bar": { borderRadius: 3, backgroundColor: PALETTE.lantern } }} />

      <Paper elevation={0} sx={{ p: 3, border: `1px solid ${PALETTE.goldLine}` }}>
        <Typography variant="h6" sx={{ mb: 2 }}>{p.pregunta}</Typography>
        <RadioGroup value={sel} onChange={(e) => setSel(Number(e.target.value))}>
          {p.opciones.map((op, k) => (
            <FormControlLabel key={k} value={k} control={<Radio />} label={op}
              sx={{ mb: 0.5, border: `1px solid ${sel === k ? PALETTE.lantern : PALETTE.goldLine}`,
                borderRadius: 2, mx: 0, px: 1, py: 0.5 }} />
          ))}
        </RadioGroup>
        <Button variant="contained" onClick={responder} disabled={sel == null} sx={{ mt: 2 }}>
          {i + 1 < preguntas.length ? "Siguiente" : "Ver resultado"}
        </Button>
      </Paper>
    </Box>
  );
}
