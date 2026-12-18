import { useState, useMemo } from "react";
import {
  Box, Typography, Button, Stack, Paper, Alert, CircularProgress, Chip, TextField,
} from "@mui/material";
import LightbulbIcon from "@mui/icons-material/LightbulbRounded";
import WarningAmberIcon from "@mui/icons-material/WarningAmberRounded";
import ForumIcon from "@mui/icons-material/ForumRounded";
import { PALETTE } from "../designTokens";
import Pizarra from "./Pizarra";
import { pedirPista } from "../lib/ejercicios";
import { obtenerIA } from "../lib/iaConfig";

// Detecta los ejercicios numerados dentro del enunciado (Problema/Ejercicio/Cuestion N).
function detectarEjercicios(txt) {
  const re = /(?:^|\n)\s*(problema|ejercicio|cuesti[oó]n)\s*(?:n[.º°]?\s*)?(\d{1,3})/gi;
  const out = [];
  let m;
  while ((m = re.exec(txt || "")) !== null) {
    const etq = `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2]}`;
    if (!out.includes(etq)) out.push(etq);
  }
  return out;
}

/**
 * Pagina de ejercicios: pizarra para resolver + ayuda de la IA (pistas graduales, sin resolver).
 * Si el enunciado trae VARIOS ejercicios o apartados, puedes elegir para cual quieres la pista.
 */
export default function Ejercicio({ enunciado = "", teoria = "", pizarra = [[]], onPizarra, onIrAlForo, onPista, instruccion = "", pistasPre = [] }) {
  const [pistas, setPistas] = useState([]);      // [{ pista, siguiente_paso_sugerido, foco }]
  const [cargandoPista, setCargandoPista] = useState(false);
  const [error, setError] = useState("");
  const [foco, setFoco] = useState("");          // "" = todo el enunciado
  const [apartado, setApartado] = useState("");

  const ejercicios = useMemo(() => detectarEjercicios(enunciado), [enunciado]);
  const hayApartados = /apartado|(?:^|\n)\s*[a-h]\)/i.test(enunciado || "");
  // El selector de foco solo aplica al modo en vivo; con pistas pregeneradas no se usa.
  const mostrarFoco = (ejercicios.length >= 2 || hayApartados) && !(pistasPre && pistasPre.length);

  const focoTexto = [foco, apartado.trim() && `apartado ${apartado.trim()}`].filter(Boolean).join(", ");

  // Cambiar de ejercicio reinicia las pistas (las anteriores eran de otro ejercicio)
  const elegirEjercicio = (e) => { setFoco(e); setPistas([]); setError(""); };

  // ¿Quedan pistas pregeneradas por el profe sin revelar?
  const quedanPre = pistasPre && pistas.length < pistasPre.length;
  const sinMasPistas = !quedanPre && !obtenerIA();

  const nuevaPista = async () => {
    setError("");
    // 1) Si el profe dejó pistas pregeneradas, las revelamos sin llamar a la IA (sin clave del alumno).
    if (quedanPre) {
      const r = pistasPre[pistas.length];
      setPistas((p) => [...p, { pista: r.pista, siguiente_paso_sugerido: r.siguiente_paso_sugerido || "", foco: "" }]);
      onPista?.({ foco: "", n: pistas.length + 1 });
      return;
    }
    // 2) Respaldo en vivo: solo si el alumno tiene su propia clave de IA.
    if (!obtenerIA()) { setError("No hay más pistas disponibles para este ejercicio."); return; }
    setCargandoPista(true);
    try {
      const r = await pedirPista({ enunciado, pistasDadas: pistas.length, teoria, foco: focoTexto });
      setPistas((p) => [...p, { ...r, foco: focoTexto }]);
      onPista?.({ foco: focoTexto, n: pistas.length + 1 });
    } catch (e) { setError(e.message); }
    finally { setCargandoPista(false); }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {instruccion && (
        <Paper elevation={0} sx={{ p: 1.5, border: `1px solid ${PALETTE.lantern}66`, background: `${PALETTE.lantern}12`, borderLeft: `4px solid ${PALETTE.lantern}` }}>
          <Typography variant="caption" sx={{ color: PALETTE.lantern, fontWeight: 700, display: "block" }}>Consigna de tu profesor</Typography>
          <Typography variant="body2">{instruccion}</Typography>
        </Paper>
      )}
      {/* Ayuda de la IA (la pizarra para resolver va en su panel flotante aparte) */}
      <Paper elevation={0} sx={{ p: 2, border: `1px solid ${PALETTE.goldLine}` }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mb: 1.5 }}>
          <Typography variant="subtitle2" sx={{ color: PALETTE.goldSoft }}>¿Te atascas? Pide ayuda</Typography>
          <Stack direction="row" spacing={1}>
            <Button size="small" variant="outlined" startIcon={cargandoPista ? <CircularProgress size={15} /> : <LightbulbIcon />}
              onClick={nuevaPista} disabled={cargandoPista || !enunciado || sinMasPistas}>
              {sinMasPistas ? "No hay más pistas" : pistas.length ? "Otra pista" : "Dame una pista"}
            </Button>
            {onIrAlForo && (
              <Button size="small" startIcon={<ForumIcon />} onClick={onIrAlForo} sx={{ color: PALETTE.textMuted }}>
                Foro de dudas
              </Button>
            )}
          </Stack>
        </Box>

        {/* Elegir para que ejercicio/apartado quieres la pista (solo si hay varios) */}
        {mostrarFoco && (
          <Box sx={{ mb: 1.5 }}>
            {ejercicios.length >= 2 && (
              <>
                <Typography variant="caption" color="text.secondary">¿Sobre qué ejercicio quieres la pista?</Typography>
                <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.5, mt: 0.5 }}>
                  <Chip size="small" label="Todos" color={foco === "" ? "primary" : "default"}
                    variant={foco === "" ? "filled" : "outlined"} onClick={() => elegirEjercicio("")} />
                  {ejercicios.map((e) => (
                    <Chip key={e} size="small" label={e} color={foco === e ? "primary" : "default"}
                      variant={foco === e ? "filled" : "outlined"} onClick={() => elegirEjercicio(e)} />
                  ))}
                </Stack>
              </>
            )}
            <TextField size="small" placeholder="Apartado (opcional): a, b, 1..."
              value={apartado} onChange={(e) => setApartado(e.target.value)}
              sx={{ mt: ejercicios.length >= 2 ? 1 : 0, maxWidth: 240 }} />
            {focoTexto && (
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                La pista se centrará en: <b>{focoTexto}</b>
              </Typography>
            )}
          </Box>
        )}

        {/* Aviso PERMANENTE de que la IA puede fallar */}
        <Alert severity="warning" icon={<WarningAmberIcon />} sx={{ mb: 2, background: "#3a2e12", color: PALETTE.trail, border: `1px solid ${PALETTE.goldLine}` }}>
          Esta ayuda la genera una IA y <b>puede equivocarse</b>. No la tomes como solución oficial ni como
          sustituto de las soluciones del profesor. Ante la duda, pregunta a tu profesor.
        </Alert>

        {/* Pistas dadas (en cascada) */}
        {pistas.map((p, i) => (
          <Box key={i} sx={{ mb: 1.5, pl: 1.5, borderLeft: `3px solid ${PALETTE.lantern}` }}>
            <Typography variant="caption" sx={{ color: PALETTE.lantern }}>
              Pista {i + 1}{p.foco ? ` · ${p.foco}` : ""}
            </Typography>
            <Typography variant="body2" sx={{ color: PALETTE.text }}>{p.pista}</Typography>
            {p.siguiente_paso_sugerido && (
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                Siguiente paso: {p.siguiente_paso_sugerido}
              </Typography>
            )}
          </Box>
        ))}

        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </Paper>
    </Box>
  );
}
