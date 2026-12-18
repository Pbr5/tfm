import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box, Typography, Paper, Stack, LinearProgress, Chip, CircularProgress, Button, Snackbar, Alert, Tooltip,
} from "@mui/material";
import EmojiEventsIcon from "@mui/icons-material/EmojiEventsRounded";
import LocalFireDepartmentIcon from "@mui/icons-material/LocalFireDepartmentRounded";
import MonetizationOnIcon from "@mui/icons-material/MonetizationOnRounded";
import LockIcon from "@mui/icons-material/LockRounded";
import CheckIcon from "@mui/icons-material/CheckRounded";
import MilitaryTechIcon from "@mui/icons-material/MilitaryTechRounded";
import ExpandMoreIcon from "@mui/icons-material/ExpandMoreRounded";
import { Accordion, AccordionSummary, AccordionDetails } from "@mui/material";
import { useProgreso } from "../lib/progresoContext";
import { useAuth } from "../lib/auth";
import { LOGROS } from "../lib/logros";
import { nivelDeXP, xpEnNivel, NIVEL_XP } from "../lib/jugador";
import { PALETTE, BLOOM } from "../designTokens";
import { TITULOS, MARCOS } from "../temas";
import { equiparItem } from "../lib/tienda";
import { obtenerIA, guardarIA, borrarIA } from "../lib/iaConfig";
import { unirseAClase, misClasesComoAlumno, misClases } from "../lib/clases";
import GroupsIcon from "@mui/icons-material/GroupsRounded";
import ForumIcon from "@mui/icons-material/ForumRounded";
import { Divider, TextField, MenuItem } from "@mui/material";

function Stat({ icon, valor, etiqueta, color }) {
  return (
    <Paper elevation={0} sx={{ p: 2, flex: 1, textAlign: "center", border: `1px solid ${PALETTE.goldLine}` }}>
      <Box sx={{ color, mb: 0.5 }}>{icon}</Box>
      <Typography variant="h5" sx={{ fontFamily: '"Fraunces", serif' }}>{valor}</Typography>
      <Typography variant="caption" color="text.secondary">{etiqueta}</Typography>
    </Paper>
  );
}

export default function Perfil() {
  const nav = useNavigate();
  const { user, nombre, apellidos, nia, esProfesor, signOut } = useAuth();
  const { progreso, refrescar } = useProgreso();
  const [codigo, setCodigo] = useState("");
  const [clases, setClases] = useState([]);
  const [msgClase, setMsgClase] = useState("");
  const [errClase, setErrClase] = useState("");
  // El profe ve SUS clases (las que imparte); el alumno, en las que está matriculado.
  const cargarClases = async () => setClases(esProfesor ? await misClases() : await misClasesComoAlumno());
  useEffect(() => { cargarClases(); }, [esProfesor]);
  const unirse = async () => {
    setErrClase(""); setMsgClase("");
    try { const c = await unirseAClase(codigo); setMsgClase(`Te has unido a "${c.nombre}".`); setCodigo(""); await cargarClases(); }
    catch (e) { setErrClase(e.message || "No se pudo unir."); }
  };
  const salir = async () => { await signOut(); nav("/login"); };
  const [aviso, setAviso] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  // --- Config de IA (BYOK: tu propia clave) ---
  const MODELOS_IA = { mistral: "mistral-small-latest", groq: "openai/gpt-oss-20b", gemini: "gemini-3.8-flash" };
  const iaGuardada = obtenerIA();
  const [iaProv, setIaProv] = useState(iaGuardada?.proveedor || "mistral");
  const [iaKey, setIaKey] = useState(iaGuardada?.apiKey || "");
  const [iaModelo, setIaModelo] = useState(iaGuardada?.modelo || MODELOS_IA[iaGuardada?.proveedor || "mistral"]);
  const [iaMsg, setIaMsg] = useState("");
  const [iaPuesta, setIaPuesta] = useState(!!iaGuardada);
  const cambiarProv = (v) => { setIaProv(v); setIaModelo(MODELOS_IA[v] || ""); };
  const guardarConfigIA = () => {
    if (!iaKey.trim()) { setIaMsg("Pega tu API key primero."); return; }
    guardarIA({ proveedor: iaProv, apiKey: iaKey.trim(), modelo: (iaModelo || MODELOS_IA[iaProv]).trim() });
    setIaPuesta(true);
    setIaMsg("Guardado. A partir de ahora se usa TU clave.");
  };
  const quitarConfigIA = () => { borrarIA(); setIaKey(""); setIaPuesta(false); setIaMsg("Quitada. Se usará la del servidor (compartida)."); };

  if (!progreso) {
    return <Box sx={{ display: "flex", justifyContent: "center", p: 8 }}><CircularProgress /></Box>;
  }

  const nivel = nivelDeXP(progreso.xp);
  const enNivel = xpEnNivel(progreso.xp);
  const desbloqueados = new Set(progreso.logros || []);
  const habilidades = progreso.habilidades || {};
  const equipado = progreso.equipado || {};

  const marco = MARCOS[equipado.marco] || MARCOS.simple;
  const tituloActual = TITULOS[equipado.titulo];

  // Pase de titulos ordenado por nivel
  const pase = Object.entries(TITULOS).sort((a, b) => (a[1].nivel || 1) - (b[1].nivel || 1));
  const nivelMax = pase[pase.length - 1][1].nivel || 20;

  const usarTitulo = async (id) => {
    if (!user) return;
    setOcupado(true);
    const r = await equiparItem(user.id, progreso, "titulo", id, nivel);
    setOcupado(false);
    if (!r.ok) { setAviso({ tipo: "error", texto: r.error }); return; }
    refrescar?.(r.progreso);
    setAviso({ tipo: "success", texto: `Ahora eres "${TITULOS[id].nombre}".` });
  };

  const bordeMarco = `${marco.borde || "1px solid"} ${marco.color || PALETTE.goldLine}`;
  const brilloMarco = marco.glow ? `0 0 18px ${marco.color}44` : "none";

  return (
    <Box sx={{ p: { xs: 2.5, md: 4 }, px: { xs: 2.5, md: 6 }, width: "100%", mx: "auto" }}>
      <Box sx={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: 1.5, mb: 3 }}>
        <Typography variant="h3">Tu perfil</Typography>
        {tituloActual && (
          <Chip icon={<MilitaryTechIcon />} label={tituloActual.nombre}
            sx={{ background: `${PALETTE.lantern}22`, border: `1px solid ${PALETTE.lantern}66`,
              fontFamily: '"Fraunces", serif', fontWeight: 600 }} />
        )}
      </Box>

      {/* ===== TU IA (trae tu propia clave) ===== */}
      <Paper elevation={0} sx={{ p: 3, mb: 4, border: `1px solid ${PALETTE.lantern}55`, background: `${PALETTE.lantern}0d` }}>
        <Typography variant="h6" sx={{ mb: 0.5 }}>Tu IA (tu propia clave)</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Pon tu propia clave <b>gratis</b> para que las generaciones usen TU cuenta y no se compartan los límites.
          Si no pones nada, se usa la del servidor.{iaPuesta ? " Ahora mismo estás usando tu propia clave." : ""}
        </Typography>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "180px 1fr" }, gap: 2, mb: 2 }}>
          <TextField select size="small" label="Proveedor" value={iaProv} onChange={(e) => cambiarProv(e.target.value)}>
            <MenuItem value="mistral">Mistral</MenuItem>
            <MenuItem value="groq">Groq</MenuItem>
            <MenuItem value="gemini">Gemini (Google)</MenuItem>
          </TextField>
          <TextField size="small" type="password" label="Tu API key" value={iaKey}
            onChange={(e) => setIaKey(e.target.value)} placeholder="Pega aquí tu clave" />
        </Box>
        <TextField size="small" fullWidth label="Modelo" value={iaModelo}
          onChange={(e) => setIaModelo(e.target.value)} helperText="Dejamos uno gratis por defecto; puedes cambiarlo." sx={{ mb: 2 }} />
        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: "wrap", gap: 1 }}>
          <Button variant="contained" onClick={guardarConfigIA}>Guardar mi clave</Button>
          <Button variant="outlined" onClick={quitarConfigIA} sx={{ borderColor: `${PALETTE.lantern}55`, color: PALETTE.text }}>Quitar</Button>
          {iaMsg && <Typography variant="caption" color="text.secondary">{iaMsg}</Typography>}
        </Stack>
        <Accordion sx={{ mt: 2, background: "transparent", boxShadow: "none", "&:before": { display: "none" } }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="body2" sx={{ color: PALETTE.lantern }}>¿Cómo consigo una clave gratis?</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>Mistral</Typography>
            <Typography variant="body2" color="text.secondary">1) Entra en console.mistral.ai y crea una cuenta gratis. 2) Menú "API Keys" → "Create new key". 3) Copia la clave y pégala arriba (proveedor: Mistral).</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700, mt: 1.5 }}>Groq</Typography>
            <Typography variant="body2" color="text.secondary">1) Entra en console.groq.com (cuenta gratis). 2) "API Keys" → "Create API Key". 3) Copia y pega aquí (proveedor: Groq).</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700, mt: 1.5 }}>Gemini (Google)</Typography>
            <Typography variant="body2" color="text.secondary">1) Entra en aistudio.google.com/apikey con tu cuenta de Google. 2) "Create API key". 3) Copia y pega aquí (proveedor: Gemini).</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>
              Tu clave se guarda solo en tu navegador y se usa para tus propias generaciones.
            </Typography>
          </AccordionDetails>
        </Accordion>
      </Paper>

      {/* ===== CUENTA + CLASES (arriba, en dos columnas) ===== */}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2, mb: 4 }}>
        {/* Cuenta */}
        <Paper elevation={0} sx={{ p: 3, border: `1px solid ${PALETTE.goldLine}` }}>
          <Typography variant="h6" sx={{ mb: 2 }}>Cuenta</Typography>
          <Stack spacing={2}>
            <Box>
              <Typography variant="caption" color="text.secondary">Nombre</Typography>
              <Typography>{[nombre, apellidos].filter(Boolean).join(" ") || "-"}</Typography>
            </Box>
            <Divider sx={{ borderColor: PALETTE.goldLine }} />
            <Box>
              <Typography variant="caption" color="text.secondary">Tu NIA (para iniciar sesion)</Typography>
              <Typography sx={{ fontFamily: '"Cinzel", serif', fontSize: 22, letterSpacing: 3, color: PALETTE.goldSoft }}>
                {nia || "-"}
              </Typography>
            </Box>
            <Divider sx={{ borderColor: PALETTE.goldLine }} />
            <Box>
              <Typography variant="caption" color="text.secondary">Rol</Typography>
              <Box><Chip size="small" label={esProfesor ? "Profesor" : "Alumno"}
                sx={{ mt: 0.5, background: `${PALETTE.lantern}22`, border: `1px solid ${PALETTE.lantern}66` }} /></Box>
            </Box>
            <Divider sx={{ borderColor: PALETTE.goldLine }} />
            <Button variant="outlined" onClick={salir}
              sx={{ alignSelf: "flex-start", borderColor: `${PALETTE.lantern}55`, color: PALETTE.text }}>
              Cerrar sesion
            </Button>
          </Stack>
        </Paper>

        {/* Mis clases */}
        <Paper elevation={0} sx={{ p: 3, border: `1px solid ${PALETTE.goldLine}` }}>
          <Typography variant="h6" sx={{ mb: 2 }}>Mis clases</Typography>
          {errClase && <Alert severity="error" sx={{ mb: 2 }}>{errClase}</Alert>}
          {msgClase && <Alert severity="success" sx={{ mb: 2 }}>{msgClase}</Alert>}
          <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
            <TextField size="small" label="Codigo de clase" value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
              slotProps={{ htmlInput: { maxLength: 12, style: { letterSpacing: 3, fontWeight: 700 } } }}
              onKeyDown={(e) => { if (e.key === "Enter") unirse(); }} />
            <Button variant="contained" onClick={unirse} disabled={codigo.length < 4}>Unirme</Button>
          </Stack>
          {clases.length === 0 ? (
            <Typography variant="body2" color="text.secondary">No estas en ninguna clase. Pide el codigo a tu profesor.</Typography>
          ) : (
            <Stack spacing={1}>
              {clases.map((c) => (
                <Stack key={c.id} direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <GroupsIcon sx={{ color: PALETTE.sage, fontSize: 20 }} />
                  <Typography variant="body2" sx={{ flex: 1 }}>{c.nombre}</Typography>
                  <Chip size="small" label={c.codigo} sx={{ fontFamily: '"Cinzel", serif', letterSpacing: 1 }} />
                  <Button size="small" startIcon={<ForumIcon />} onClick={() => nav(`/foro/${c.id}`)}
                    sx={{ color: PALETTE.lantern }}>Foro</Button>
                </Stack>
              ))}
            </Stack>
          )}
        </Paper>
      </Box>

      {/* Nivel, XP y PASE DE TITULOS (el marco equipado enmarca esta tarjeta) */}
      <Paper elevation={0} sx={{ p: 3, mb: 2, border: bordeMarco, boxShadow: brilloMarco }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", mb: 1 }}>
          <Typography variant="h5" sx={{ fontFamily: '"Fraunces", serif' }}>Nivel {nivel}</Typography>
          <Typography variant="caption" color="text.secondary">{enNivel} / {NIVEL_XP} XP</Typography>
        </Box>
        <LinearProgress variant="determinate" value={(enNivel / NIVEL_XP) * 100} sx={{
          height: 10, borderRadius: 5, backgroundColor: `${PALETTE.text}14`,
          "& .MuiLinearProgress-bar": { borderRadius: 5, backgroundColor: PALETTE.lantern },
        }} />

        <Typography variant="overline" sx={{ color: PALETTE.goldSoft, display: "block", mt: 3, mb: 1 }}>
          Titulos por nivel
        </Typography>

        {/* Raíl del pase: los titulos se ganan estudiando, no se compran */}
        <Box sx={{ position: "relative", overflowX: "auto", pb: 1 }}>
          {/* linea de fondo + progreso */}
          <Box sx={{ position: "absolute", left: 0, right: 0, top: 26, height: 4, borderRadius: 2, background: `${PALETTE.text}14` }} />
          <Box sx={{ position: "absolute", left: 0, top: 26, height: 4, borderRadius: 2,
            width: `${Math.min(100, (nivel / nivelMax) * 100)}%`, background: PALETTE.lantern }} />

          <Box sx={{ display: "flex", gap: 2, minWidth: "min-content", position: "relative" }}>
            {pase.map(([id, t]) => {
              const logrado = nivel >= (t.nivel || 1);
              const puesto = equipado.titulo === id;
              return (
                <Box key={id} sx={{ width: 132, flexShrink: 0, textAlign: "center" }}>
                  <Box sx={{
                    width: 40, height: 40, borderRadius: "50%", mx: "auto", mb: 1,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    background: logrado ? PALETTE.lantern : PALETTE.panel,
                    color: logrado ? PALETTE.twilight : PALETTE.textMuted,
                    border: `2px solid ${puesto ? PALETTE.sage : logrado ? PALETTE.lantern : PALETTE.goldLine}`,
                    boxShadow: puesto ? `0 0 12px ${PALETTE.sage}88` : "none",
                  }}>
                    {logrado ? <MilitaryTechIcon fontSize="small" /> : <LockIcon fontSize="small" />}
                  </Box>
                  <Typography variant="caption" sx={{ display: "block", color: PALETTE.textMuted }}>
                    Nivel {t.nivel}
                  </Typography>
                  <Typography variant="body2" sx={{
                    fontFamily: '"Fraunces", serif', lineHeight: 1.2, mb: 0.75,
                    color: logrado ? PALETTE.text : PALETTE.textMuted, opacity: logrado ? 1 : 0.6,
                  }}>
                    {t.nombre}
                  </Typography>
                  {puesto ? (
                    <Chip size="small" icon={<CheckIcon />} label="En uso"
                      sx={{ background: `${PALETTE.sage}22`, border: `1px solid ${PALETTE.sage}` }} />
                  ) : logrado ? (
                    <Button size="small" disabled={ocupado} onClick={() => usarTitulo(id)}>Usar</Button>
                  ) : (
                    <Tooltip title={`Te faltan ${t.nivel - nivel} nivel(es)`}>
                      <Typography variant="caption" color="text.secondary">Bloqueado</Typography>
                    </Tooltip>
                  )}
                </Box>
              );
            })}
          </Box>
        </Box>
      </Paper>

      {/* Stats rapidas */}
      <Stack direction="row" spacing={2} sx={{ mb: 3 }}>
        <Stat icon={<MonetizationOnIcon />} valor={progreso.monedas} etiqueta="Gemas" color={PALETTE.lantern} />
        <Stat icon={<LocalFireDepartmentIcon />} valor={progreso.racha} etiqueta="Racha (dias)" color="#E88A5A" />
        <Stat icon={<EmojiEventsIcon />} valor={`${desbloqueados.size}/${LOGROS.length}`} etiqueta="Logros" color={PALETTE.sage} />
      </Stack>

      {/* Habilidades Bloom */}
      <Typography variant="h6" sx={{ mb: 1.5 }}>Habilidades</Typography>
      <Paper elevation={0} sx={{ p: 3, mb: 3, border: `1px solid ${PALETTE.goldLine}` }}>
        <Stack spacing={1.5}>
          {Object.entries(BLOOM).map(([k, v]) => {
            const n = habilidades[k] || 0;
            return (
              <Box key={k}>
                <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.5 }}>
                  <Typography variant="body2">{v.label}</Typography>
                  <Typography variant="body2" color="text.secondary">{n}</Typography>
                </Box>
                <LinearProgress variant="determinate" value={Math.min(n * 10, 100)} sx={{
                  height: 6, borderRadius: 3, backgroundColor: `${PALETTE.text}14`,
                  "& .MuiLinearProgress-bar": { borderRadius: 3, backgroundColor: v.color },
                }} />
              </Box>
            );
          })}
        </Stack>
      </Paper>

      {/* Logros (desplegable, para no ocupar tanto) */}
      <Accordion sx={{ background: PALETTE.panel, border: `1px solid ${PALETTE.goldLine}`, "&:before": { display: "none" } }}>
        <AccordionSummary expandIcon={<ExpandMoreIcon sx={{ color: PALETTE.textMuted }} />}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <EmojiEventsIcon sx={{ color: PALETTE.lantern }} />
            <Typography variant="h6">Logros</Typography>
            <Chip size="small" label={`${desbloqueados.size}/${LOGROS.length}`}
              sx={{ background: `${PALETTE.lantern}18`, border: `1px solid ${PALETTE.goldLine}` }} />
          </Box>
        </AccordionSummary>
        <AccordionDetails>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
            {LOGROS.map((l) => {
              const hecho = desbloqueados.has(l.id);
              return (
                <Paper key={l.id} elevation={0} sx={{
                  p: 2, display: "flex", gap: 1.5, alignItems: "center",
                  border: `1px solid ${hecho ? PALETTE.lantern + "55" : PALETTE.goldLine}`,
                  opacity: hecho ? 1 : 0.5,
                }}>
                  <Box sx={{ color: hecho ? PALETTE.lantern : PALETTE.textMuted }}>
                    {hecho ? <EmojiEventsIcon /> : <LockIcon />}
                  </Box>
                  <Box>
                    <Typography variant="subtitle2" sx={{ fontFamily: '"Fraunces", serif' }}>{l.titulo}</Typography>
                    <Typography variant="caption" color="text.secondary">{l.desc}</Typography>
                  </Box>
                </Paper>
              );
            })}
          </Box>
        </AccordionDetails>
      </Accordion>


      <Snackbar open={!!aviso} autoHideDuration={3000} onClose={() => setAviso(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity={aviso?.tipo || "info"} variant="filled" onClose={() => setAviso(null)}>{aviso?.texto}</Alert>
      </Snackbar>
    </Box>
  );
}
