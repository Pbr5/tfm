import { useEffect, useState } from "react";
import {
  Box, Typography, IconButton, Checkbox, TextField, Button, ToggleButtonGroup, Stack,
  ToggleButton, Dialog, DialogTitle, DialogContent, DialogActions, MenuItem, CircularProgress,
} from "@mui/material";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightIcon from "@mui/icons-material/ChevronRightRounded";
import TodayIcon from "@mui/icons-material/TodayRounded";
import AddIcon from "@mui/icons-material/AddRounded";
import DeleteIcon from "@mui/icons-material/DeleteOutlineRounded";
import { Checkbox as MuiCheckbox } from "@mui/material";
import { PALETTE } from "../designTokens";
import { tareasDe, crearTarea, actualizarTarea, borrarTarea } from "../lib/tareas";
import { parsearICS, generarICS, descargarICS } from "../lib/ical";
import EventIcon from "@mui/icons-material/EventRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import VistaDia from "../components/VistaDia";
import { VistaSemana, VistaMes } from "../components/VistaSemanaMes";

// Fecha local YYYY-MM-DD (NO UTC: toISOString desplaza el dia segun la zona horaria)
const iso = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
};
const hoyISO = () => iso(new Date());
const COLORES = { lantern: PALETTE.lantern, sage: PALETTE.sage, cielo: "#7FB5E8", rosa: "#E88AB0", lila: "#B98AE0" };
const fmt = (isoStr, opts) => new Date(isoStr + "T00:00:00").toLocaleDateString("es-ES", opts);

export default function Planificador() {
  const [vista, setVista] = useState("semana");
  const [dia, setDia] = useState(hoyISO());
  const [tareas, setTareas] = useState([]);
  const [calAbierto, setCalAbierto] = useState(false);
  const [calMsg, setCalMsg] = useState("");
  const [importando, setImportando] = useState(false);
  const [bannerCal, setBannerCal] = useState(true);

  const importarICS = async (file) => {
    if (!file) return;
    setImportando(true); setCalMsg("Leyendo tu calendario...");
    try {
      const texto = await file.text();
      const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
      // Importamos TODOS los eventos de hoy en adelante (los recurrentes ya vienen expandidos)
      const evs = parsearICS(texto).filter((e) => new Date(e.fecha + "T00:00:00") >= hoy);
      // Evitar duplicados: no volvemos a meter lo que ya esta (mismo titulo + dia + hora)
      const clave = (x) => `${(x.titulo || "").trim().toLowerCase()}|${x.fecha}|${(x.hora_inicio || "").slice(0, 5)}`;
      const yaHay = new Set(tareas.map(clave));
      const nuevas = [];
      let repetidos = 0;
      for (const ev of evs) {
        if (yaHay.has(clave(ev))) { repetidos++; continue; }
        yaHay.add(clave(ev));
        try {
          nuevas.push(await crearTarea({ titulo: ev.titulo, fecha: ev.fecha, hora_inicio: ev.hora_inicio, hora_fin: ev.hora_fin, color: "slate", origen: "calendario" }));
        } catch (e) { /* ignora el evento que falle */ }
      }
      setTareas((prev) => [...prev, ...nuevas]);
      if (nuevas.length) setBannerCal(false);
      setCalMsg(
        nuevas.length
          ? `Importados ${nuevas.length} eventos.${repetidos ? ` (${repetidos} ya estaban, no se repiten.)` : ""} Tus sesiones de estudio se repartirán respetando tu horario.`
          : (repetidos ? "Ya tenías esos eventos importados; no he duplicado nada." : "No encontré eventos con hora de hoy en adelante.")
      );
    } catch (e) { setCalMsg("No pude leer el archivo. Asegúrate de que es un .ics."); }
    finally { setImportando(false); }
  };
  const exportarICS = () => {
    descargarICS(generarICS(tareas), "estudio-rpg.ics");
    setCalMsg("Descargado. En Google Calendar: Configuración → Importar y exportar → Importar.");
  };
  const [cargando, setCargando] = useState(true);
  const [editar, setEditar] = useState(null);

  const cargar = async () => {
    setCargando(true);
    let desde = dia, hasta = dia;
    if (vista !== "dia") {
      const d = new Date(dia + "T00:00:00");
      desde = iso(new Date(d.getFullYear(), d.getMonth() - 1, 1));
      hasta = iso(new Date(d.getFullYear(), d.getMonth() + 2, 0));
    }
    setTareas(await tareasDe({ desde, hasta }));
    setCargando(false);
  };
  useEffect(() => { cargar(); /* eslint-disable-next-line */ }, [dia, vista]);

  // Navegación: usa el valor previo con función, para que nunca se quede "pillada"
  const mover = (delta) => {
    setDia((prev) => {
      const d = new Date(prev + "T00:00:00");
      if (vista === "dia") d.setDate(d.getDate() + delta);
      else if (vista === "semana") d.setDate(d.getDate() + delta * 7);
      else d.setMonth(d.getMonth() + delta);
      return iso(d);
    });
  };

  const guardar = async (t) => {
    try {
      if (t.id) {
        const act = await actualizarTarea(t.id, t);
        setTareas((prev) => prev.map((x) => x.id === t.id ? act : x));
      } else {
        const n = Math.max(1, Number(t.repetirDias) || 1);
        const base = new Date((t.fecha || dia) + "T00:00:00");
        const creadas = [];
        for (let i = 0; i < n; i++) {
          const f = new Date(base); f.setDate(f.getDate() + i);
          const { repetirDias, ...limpia } = t;
          creadas.push(await crearTarea({ ...limpia, fecha: iso(f) }));
        }
        setTareas((prev) => [...prev, ...creadas]);
      }
      setEditar(null);
    } catch (e) { alert("No se pudo guardar: " + (e?.message || e)); }
  };
  const marcarTarea = async (t) => {
    setTareas((prev) => prev.map((x) => x.id === t.id ? { ...x, hecha: !x.hecha } : x));
    try { await actualizarTarea(t.id, { hecha: !t.hecha }); } catch { cargar(); }
  };

  const moverTarea = async (t, hora_inicio, hora_fin, fecha) => {
    const campos = fecha ? { hora_inicio, hora_fin, fecha } : { hora_inicio, hora_fin };
    setTareas((prev) => prev.map((x) => x.id === t.id ? { ...x, ...campos } : x));
    try { await actualizarTarea(t.id, campos); } catch { cargar(); }
  };
  const marcarPaso = async (t, i) => {
    const subs = (t.subtareas || []).map((s, k) => k === i ? { ...s, hecha: !s.hecha } : s);
    setTareas((prev) => prev.map((x) => x.id === t.id ? { ...x, subtareas: subs } : x));
    try { await actualizarTarea(t.id, { subtareas: subs }); } catch { cargar(); }
  };

  const eliminar = async (id) => {
    setTareas((prev) => prev.filter((t) => t.id !== id));
    setEditar(null);
    try { await borrarTarea(id); } catch { cargar(); }
  };

  const titulo = vista === "dia"
    ? (dia === hoyISO() ? "Hoy" : fmt(dia, { weekday: "long", day: "numeric", month: "long" }))
    : vista === "semana" ? `Semana del ${fmt(dia, { day: "numeric", month: "short" })}`
    : fmt(dia, { month: "long", year: "numeric" });

  return (
    // Ocupa toda la ventana disponible (descontando la barra superior)
    <Box sx={{ p: { xs: 1.5, md: 2.5 }, boxSizing: "border-box",
      ...(vista === "dia" ? {} : { height: { xs: "calc(100vh - 64px)", md: "calc(100vh - 76px)" }, display: "flex", flexDirection: "column" }) }}>
      {/* Cabecera */}
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mb: 1.5, flexShrink: 0 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          <IconButton onClick={() => mover(-1)} sx={{ color: PALETTE.text }}><ChevronLeftIcon /></IconButton>
          <IconButton onClick={() => mover(1)} sx={{ color: PALETTE.text }}><ChevronRightIcon /></IconButton>
          <Button size="small" startIcon={<TodayIcon />} onClick={() => setDia(hoyISO())} sx={{ color: PALETTE.lantern }}>Hoy</Button>
          <Typography variant="h6" sx={{ ml: 1, fontFamily: '"Fraunces", serif', textTransform: "capitalize" }}>{titulo}</Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
          <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => setEditar({ fecha: dia, color: "lantern" })}>Nueva</Button>
          <Button size="small" variant="outlined" startIcon={<EventIcon />} onClick={() => { setCalMsg(""); setCalAbierto(true); }} sx={{ color: PALETTE.text, borderColor: `${PALETTE.lantern}66` }}>Mi calendario</Button>
          <ToggleButtonGroup exclusive size="small" value={vista} onChange={(e, v) => v && setVista(v)}
            sx={{ "& .MuiToggleButton-root": { color: PALETTE.textMuted, textTransform: "none" },
              "& .Mui-selected": { color: `${PALETTE.lantern} !important`, background: `${PALETTE.lantern}18 !important` } }}>
            <ToggleButton value="dia">Día</ToggleButton>
            <ToggleButton value="semana">Semana</ToggleButton>
            <ToggleButton value="mes">Mes</ToggleButton>
          </ToggleButtonGroup>
        </Box>
      </Box>

      {bannerCal && (
        <Box sx={{
          display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap",
          p: 1.5, mb: 1.5, borderRadius: 2, border: `1px solid ${PALETTE.lantern}55`, background: `${PALETTE.lantern}14`,
        }}>
          <EventIcon sx={{ color: PALETTE.lantern }} />
          <Typography variant="body2" sx={{ flex: 1, minWidth: 200, color: PALETTE.text }}>
            Importa tu calendario y <b>tus sesiones de estudio se repartirán respetando tu horario</b>.
          </Typography>
          <Button size="small" variant="contained" startIcon={<EventIcon />} onClick={() => { setCalMsg(""); setCalAbierto(true); }}>
            Importar mi calendario
          </Button>
          <IconButton size="small" onClick={() => setBannerCal(false)} sx={{ color: PALETTE.textMuted }} aria-label="Cerrar aviso">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      )}

      {/* Cuerpo: ocupa el resto de la altura */}
      <Box sx={vista === "dia" ? {} : { flex: 1, minHeight: 0 }}>
        {cargando ? (
          <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100%" }}><CircularProgress /></Box>
        ) : vista === "dia" ? (
          <VistaDia dia={dia} tareas={tareas} onAbrir={setEditar}
            onCrearEnHora={(hora) => setEditar({ fecha: dia, hora_inicio: hora, color: "lantern" })}
            onMarcar={marcarTarea} onMarcarPaso={marcarPaso} onMover={moverTarea} />
        ) : vista === "semana" ? (
          <VistaSemana dia={dia} tareas={tareas} onMover={moverTarea}
            onIrADia={(k) => { setDia(k); setVista("dia"); }}
            onAbrir={setEditar}
            onCrearEnHora={(k, hora) => setEditar({ fecha: k, hora_inicio: hora, color: "lantern" })} />
        ) : (
          <VistaMes dia={dia} tareas={tareas} onIrADia={(k) => { setDia(k); setVista("dia"); }} />
        )}
      </Box>

      {editar && <EditorTarea tarea={editar} onGuardar={guardar} onBorrar={eliminar} onCerrar={() => setEditar(null)} />}

      <Dialog open={calAbierto} onClose={() => setCalAbierto(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontFamily: '"Fraunces", serif' }}>Tu calendario (Google Calendar)</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Importa tu calendario y tus sesiones de estudio se repartirán <b>respetando tu horario</b>.
          </Typography>
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Cómo traer tu Google Calendar</Typography>
          <Box component="ol" sx={{ pl: 2.5, m: 0, mb: 2, color: "text.secondary", fontSize: 14, "& li": { mb: 0.5 } }}>
            <li>En el ordenador, abre Google Calendar → ⚙️ Configuración → <b>Importar y exportar</b>.</li>
            <li>Pulsa <b>Exportar</b>: se descarga un .zip. Descomprímelo (dentro hay un archivo <b>.ics</b>).</li>
            <li>Sube aquí ese .ics con el botón de abajo.</li>
          </Box>
          <Stack direction="row" spacing={1} sx={{ mb: 1, flexWrap: "wrap", gap: 1 }}>
            <Button component="label" variant="contained" disabled={importando}>
              {importando ? "Importando..." : "Importar .ics"}
              <input hidden type="file" accept=".ics,text/calendar" onChange={(e) => importarICS(e.target.files?.[0])} />
            </Button>
            <Button variant="outlined" onClick={exportarICS}>Exportar mi planificador (.ics)</Button>
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
            Para meterlo en Google Calendar: descarga el .ics con "Exportar", y en Google Calendar → ⚙️ Configuración → Importar y exportar → <b>Importar</b>, elige el archivo y tu calendario.
          </Typography>
          {calMsg && <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>{calMsg}</Typography>}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCalAbierto(false)}>Cerrar</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function EditorTarea({ tarea, onGuardar, onBorrar, onCerrar }) {
  const [t, setT] = useState({ titulo: "", nota: "", hora_inicio: "", hora_fin: "", color: "lantern", subtareas: [], ...tarea });
  const [nuevoPaso, setNuevoPaso] = useState("");
  const set = (k, v) => setT((p) => ({ ...p, [k]: v }));
  const subs = t.subtareas || [];
  const addPaso = () => { if (nuevoPaso.trim()) { set("subtareas", [...subs, { texto: nuevoPaso.trim(), hecha: false }]); setNuevoPaso(""); } };
  const togglePaso = (i) => set("subtareas", subs.map((x, k) => k === i ? { ...x, hecha: !x.hecha } : x));
  const delPaso = (i) => set("subtareas", subs.filter((_, k) => k !== i));
  return (
    <Dialog open onClose={onCerrar} fullWidth maxWidth="xs">
      <DialogTitle>{t.id ? "Editar tarea" : "Nueva tarea"}</DialogTitle>
      <DialogContent>
        <TextField autoFocus fullWidth label="Título" value={t.titulo} onChange={(e) => set("titulo", e.target.value)} sx={{ mb: 2, mt: 1 }} />
        <TextField fullWidth label="Nota (opcional)" value={t.nota || ""} onChange={(e) => set("nota", e.target.value)} multiline sx={{ mb: 2 }} />
        <TextField fullWidth type="date" label="Fecha" InputLabelProps={{ shrink: true }}
          value={t.fecha || ""} onChange={(e) => set("fecha", e.target.value)} sx={{ mb: 2 }} />
        <Box sx={{ display: "flex", gap: 1, mb: 2 }}>
          <TextField fullWidth type="time" label="Desde" InputLabelProps={{ shrink: true }}
            value={t.hora_inicio || ""} onChange={(e) => set("hora_inicio", e.target.value)} />
          <TextField fullWidth type="time" label="Hasta" InputLabelProps={{ shrink: true }}
            value={t.hora_fin || ""} onChange={(e) => set("hora_fin", e.target.value)} />
        </Box>
        {!t.id && (
          <TextField fullWidth type="number" label="Repetir durante (dias)" value={t.repetirDias || 1}
            onChange={(e) => set("repetirDias", e.target.value)} sx={{ mb: 2 }}
            slotProps={{ htmlInput: { min: 1, max: 60 } }}
            helperText="Crea la tarea a la misma hora varios dias seguidos (ej. estudiar 7 dias)." />
        )}
        {/* Micro-pasos (ayuda TDAH: partir la tarea en trocitos con checks) */}
        <Box sx={{ mb: 2 }}>
          <Typography variant="body2" sx={{ mb: 1, color: PALETTE.goldSoft }}>
            Pasos {subs.length > 0 && `(${subs.filter((x) => x.hecha).length}/${subs.length})`}
          </Typography>
          {subs.map((x, i) => (
            <Box key={i} sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
              <MuiCheckbox size="small" checked={x.hecha} onChange={() => togglePaso(i)}
                sx={{ color: PALETTE.textMuted, "&.Mui-checked": { color: PALETTE.sage }, p: 0.5 }} />
              <Typography variant="body2" sx={{ flex: 1, textDecoration: x.hecha ? "line-through" : "none", opacity: x.hecha ? 0.6 : 1 }}>
                {x.texto}
              </Typography>
              <IconButton size="small" onClick={() => delPaso(i)} sx={{ color: PALETTE.textMuted }}>
                <DeleteIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </Box>
          ))}
          <Box sx={{ display: "flex", gap: 1, mt: 0.5 }}>
            <TextField size="small" fullWidth variant="standard" placeholder="Añadir un paso pequeño..."
              value={nuevoPaso} onChange={(e) => setNuevoPaso(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") addPaso(); }}
              slotProps={{ input: { disableUnderline: false } }} />
          </Box>
        </Box>

        <TextField select fullWidth label="Color" value={t.color || "lantern"} onChange={(e) => set("color", e.target.value)}>
          {Object.entries(COLORES).map(([k, c]) => (
            <MenuItem key={k} value={k}>
              <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
                <Box sx={{ width: 14, height: 14, borderRadius: "50%", background: c }} /> {k}
              </Box>
            </MenuItem>
          ))}
        </TextField>
      </DialogContent>
      <DialogActions sx={{ justifyContent: "space-between", px: 3, pb: 2 }}>
        {t.id ? <Button color="error" startIcon={<DeleteIcon />} onClick={() => onBorrar(t.id)}>Borrar</Button> : <Box />}
        <Box>
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button variant="contained" onClick={() => t.titulo.trim() && onGuardar(t)}>Guardar</Button>
        </Box>
      </DialogActions>
    </Dialog>
  );
}
