import { useState } from "react";
import {
  Box, Paper, Typography, Button, TextField, MenuItem, Stack, Alert, Divider,
} from "@mui/material";
import KeyIcon from "@mui/icons-material/VpnKeyRounded";
import LockIcon from "@mui/icons-material/LockRounded";
import WarningIcon from "@mui/icons-material/WarningAmberRounded";
import { PALETTE } from "../designTokens";
import { guardarIA } from "../lib/iaConfig";

const MODELOS = { mistral: "mistral-small-latest", groq: "openai/gpt-oss-20b", gemini: "gemini-3.8-flash" };

// Pasos e info por proveedor (cifras del plan gratis a oct 2026; pueden cambiar)
const GUIA = {
  mistral: {
    nombre: "Mistral",
    web: "console.mistral.ai",
    pasos: [
      'Entra en console.mistral.ai y crea una cuenta gratis (con tu correo).',
      'En el menú de la izquierda, abre "API Keys".',
      'Pulsa "Create new key", ponle un nombre y créala.',
      'Copia la clave (empieza por letras y números) y pégala abajo.',
    ],
    limite: "Gratis sin tarjeta. Aprox. 1 petición/segundo y ~1.000 millones de tokens al MES (de sobra para muchísimas aventuras).",
  },
  groq: {
    nombre: "Groq",
    web: "console.groq.com",
    pasos: [
      'Entra en console.groq.com y crea una cuenta gratis.',
      'Abre "API Keys" en el menú.',
      'Pulsa "Create API Key", dale un nombre y créala.',
      'Copia la clave (empieza por "gsk_...") y pégala abajo.',
    ],
    limite: "Gratis. Aprox. 30 peticiones/minuto y ~1.000 peticiones al DÍA (varias aventuras al día, no infinitas).",
  },
  gemini: {
    nombre: "Gemini (Google)",
    web: "aistudio.google.com/apikey",
    pasos: [
      'Entra en aistudio.google.com/apikey con tu cuenta de Google.',
      'Pulsa "Create API key" (puedes crearla en un proyecto nuevo).',
      'Copia la clave (empieza por "AIza...") y pégala abajo.',
    ],
    limite: "Gratis. Tier amplio (en el modelo Flash, hasta ~1 millón de tokens/minuto y varios cientos de peticiones al día).",
  },
};

// contexto: "inicio" (pantalla obligatoria del profe) | "examen" (aviso opcional para el alumno).
// embebido: true cuando va dentro de un diálogo (no ocupa toda la pantalla).
// onCancelar: si se pasa, muestra un botón "Ahora no" para cerrar sin guardar.
export default function OnboardingIA({ onListo, onCancelar, embebido = false, contexto = "inicio" }) {
  const [prov, setProv] = useState("mistral");
  const [apiKey, setApiKey] = useState("");
  const [modelo, setModelo] = useState(MODELOS.mistral);
  const [error, setError] = useState("");

  const esExamen = contexto === "examen";
  const cambiarProv = (v) => { setProv(v); setModelo(MODELOS[v] || ""); setError(""); };
  const guardar = () => {
    if (!apiKey.trim()) { setError("Pega tu clave para continuar."); return; }
    guardarIA({ proveedor: prov, apiKey: apiKey.trim(), modelo: (modelo || MODELOS[prov]).trim() });
    onListo?.();
  };

  const g = GUIA[prov];

  const contenido = (
      <Paper elevation={0} sx={{ maxWidth: 720, mx: "auto", p: { xs: 3, md: 4 }, border: embebido ? "none" : `1px solid ${PALETTE.goldLine}` }}>
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1 }}>
          <KeyIcon sx={{ color: PALETTE.lantern }} />
          <Typography variant="h5" sx={{ fontFamily: '"Fraunces", serif' }}>
            {esExamen ? "Conecta tu IA para preparar tu examen" : "Conecta tu IA para empezar"}
          </Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {esExamen ? (
            <>Para <b>estudiar las aventuras de tu profesor no necesitas nada</b>: ya vienen listas, con sus pistas y su
            test. Esta función —<b>prepararte tú un examen</b> a partir de tus apuntes— usa IA, así que necesita tu
            <b> propia cuenta gratuita</b> para que uses tu propia cuota.</>
          ) : (
            <>Estudio RPG funciona con tu <b>propia cuenta de IA gratuita</b>. Así cada persona usa su propia cuota y
            nadie comparte límites. Es <b>obligatorio</b> y gratis: sin clave, la app no puede generar nada.</>
          )}
        </Typography>

        <Alert icon={<LockIcon fontSize="inherit" />} severity="info"
          sx={{ mb: 2, background: `${PALETTE.lantern}14`, color: PALETTE.text, border: `1px solid ${PALETTE.lantern}44` }}>
          Tu clave se guarda <b>solo en tu navegador</b>, no en nuestra base de datos ni en nuestros servidores.
          Viaja <b>cifrada (HTTPS)</b> y se usa únicamente para <b>tus</b> generaciones. Puedes borrarla cuando quieras desde Perfil.
        </Alert>

        <Alert icon={<WarningIcon fontSize="inherit" />} severity="warning"
          sx={{ mb: 3, background: "#4a3a0f55", color: PALETTE.text, border: "1px solid #8a6d1f" }}>
          Esto es inteligencia artificial: tiene <b>límites</b> y puede <b>equivocarse</b>. No genera exámenes infinitos
          —tu plan gratuito tiene un tope diario/mensual— y conviene revisar siempre lo que te dé.
        </Alert>

        <Typography variant="subtitle2" sx={{ mb: 1 }}>1. Elige un proveedor (cualquiera vale, todos gratis)</Typography>
        <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: "wrap", gap: 1 }}>
          {Object.keys(GUIA).map((k) => (
            <Button key={k} size="small" variant={prov === k ? "contained" : "outlined"}
              onClick={() => cambiarProv(k)}
              sx={prov === k ? {} : { color: PALETTE.text, borderColor: PALETTE.goldLine }}>
              {GUIA[k].nombre}
            </Button>
          ))}
        </Stack>

        <Typography variant="subtitle2" sx={{ mb: 0.5 }}>2. Saca tu clave en {g.web}</Typography>
        <Box component="ol" sx={{ pl: 2.5, m: 0, mb: 1, color: "text.secondary", fontSize: 14, "& li": { mb: 0.5 } }}>
          {g.pasos.map((p, i) => <li key={i}>{p}</li>)}
        </Box>
        <Typography variant="caption" sx={{ display: "block", mb: 2, color: PALETTE.goldSoft }}>
          Cuánto tendrás: {g.limite}
        </Typography>

        <Divider sx={{ borderColor: PALETTE.goldLine, mb: 2 }} />

        <Typography variant="subtitle2" sx={{ mb: 1 }}>3. Pega tu clave</Typography>
        <TextField fullWidth size="small" type="password" label="Tu API key" value={apiKey}
          onChange={(e) => { setApiKey(e.target.value); setError(""); }} placeholder="Pega aquí tu clave" sx={{ mb: 2 }} />
        <TextField select fullWidth size="small" label="Modelo" value={modelo} onChange={(e) => setModelo(e.target.value)}
          helperText="Dejamos uno gratis por defecto; normalmente no hay que cambiarlo." sx={{ mb: 2 }}>
          <MenuItem value={MODELOS[prov]}>{MODELOS[prov]} (recomendado)</MenuItem>
        </TextField>

        {error && <Typography variant="body2" sx={{ color: "#E8563F", mb: 1 }}>{error}</Typography>}

        <Button fullWidth variant="contained" size="large" onClick={guardar} disabled={!apiKey.trim()}>
          {esExamen ? "Guardar y preparar mi examen" : "Guardar y empezar"}
        </Button>
        {onCancelar && (
          <Button fullWidth size="small" onClick={onCancelar} sx={{ mt: 1, color: PALETTE.textMuted }}>
            Ahora no
          </Button>
        )}
      </Paper>
  );

  if (embebido) return contenido;
  return (
    <Box sx={{ minHeight: "100vh", background: PALETTE.twilight, py: { xs: 3, md: 6 }, px: 2, overflowY: "auto" }}>
      {contenido}
    </Box>
  );
}
