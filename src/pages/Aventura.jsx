import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Box, Button, Typography, CircularProgress, Dialog, DialogTitle, DialogContent, DialogActions, Alert, Snackbar, TextField } from "@mui/material";
import MapaAventura from "../components/MapaAventura";
import { obtenerAventura, guardarProgreso, guardarData } from "../lib/almacen";
import { useProgreso } from "../lib/progresoContext";
import { registrarEvento } from "../lib/analiticas";
import { generarTanda, planificarExamen } from "../lib/generar";
import { urlFirmadaPDF } from "../lib/pdfStorage";
import FranjasSemana from "../components/FranjasSemana";
import { volcarExamenAPlanificador, ocupadasPara } from "../lib/tareas";
import EventIcon from "@mui/icons-material/EventRounded";
import QuizIcon from "@mui/icons-material/QuizRounded";
import UploadFileIcon from "@mui/icons-material/UploadFileRounded";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdfRounded";
import TestRepaso from "../components/TestRepaso";
import { entregarSolucion, misEntregas, urlFirmadaPDF as urlEntrega } from "../lib/entregas";

const hayFranjas = (fpd) => Object.values(fpd || {}).some((a) => Array.isArray(a) && a.length);

export default function Aventura() {
  const { id } = useParams();
  const nav = useNavigate();
  const { otorgarPorMision, progreso } = useProgreso();
  const [av, setAv] = useState(undefined); // undefined = cargando, null = no existe
  const [pdfUrl, setPdfUrl] = useState(null);
  const [pdfsUrls, setPdfsUrls] = useState({}); // ruta -> url firmada
  const [planificar, setPlanificar] = useState(false); // dialogo de franjas
  const [franjasPorDia, setFranjasPorDia] = useState({}); // { getDay: [{inicio,fin}] }
  const hoyLocal = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
  const [diaPlan, setDiaPlan] = useState(hoyLocal); // dia elegido para plan/ejercicios
  const [aviso, setAviso] = useState("");
  const [volcando, setVolcando] = useState(false);
  const [verTest, setVerTest] = useState(false);
  const [minPlan, setMinPlan] = useState(50); // minutos/dia para asignadas de teoria/ejercicios
  const [nDias, setNDias] = useState(1);
  // Entregas de soluciones (solo aventuras de ejercicios asignadas por el profe)
  const [entregaOpen, setEntregaOpen] = useState(false);
  const [entregando, setEntregando] = useState(false);
  const [misE, setMisE] = useState([]);
  const [entregaMsg, setEntregaMsg] = useState("");

  useEffect(() => {
    let vivo = true;
    (async () => {
      const a = await obtenerAventura(id);
      if (vivo) setAv(a);
      if (vivo && a?.data?.pdf?.ruta) {
        setPdfUrl(await urlFirmadaPDF(a.data.pdf.ruta));
      }
      // Firmar todos los PDF (examen multi-tema o intercalado teoria+ejercicios): mapa ruta -> url
      {
        const mapa = {};
        const todos = [...(a?.data?.pdfs || [])];
        if (a?.data?.pdf?.ruta) todos.push(a.data.pdf); // el principal tambien
        for (const d of todos) {
          if (d?.ruta && !mapa[d.ruta]) mapa[d.ruta] = await urlFirmadaPDF(d.ruta);
        }
        if (vivo) setPdfsUrls(mapa);
      }
      // Cargar mis entregas si es una aventura asignada
      if (vivo && a?.data?.asignacion_id) {
        try { setMisE(await misEntregas(a.data.asignacion_id)); } catch { /* ignore */ }
      }
    })();
    return () => { vivo = false; };
  }, [id]);

  const subirEntrega = async (file) => {
    if (!file || !av?.data?.asignacion_id) return;
    setEntregando(true); setEntregaMsg("");
    try {
      await entregarSolucion({ file, asignacionId: av.data.asignacion_id, aventuraId: av.id });
      setMisE(await misEntregas(av.data.asignacion_id));
      setEntregaMsg("¡Entregado! Tu profesor ya puede verlo.");
    } catch (e) {
      setEntregaMsg("No se pudo entregar: " + (e?.message || e));
    } finally { setEntregando(false); }
  };
  const verEntrega = async (ruta) => { const u = await urlEntrega(ruta); if (u) window.open(u, "_blank"); };

  // Genera la siguiente tanda, la anade y guarda
  const continuarSiguienteTanda = async (onProgreso) => {
    const plan = av?.data?.plan;
    if (!plan || plan.tandasGeneradas >= plan.totalTandas) return;

    const res = await generarTanda(
      {
        texto: plan.fuente,
        tipo: plan.tipo,
        tiempo: plan.tiempo,
        fecha_examen: plan.fecha_examen,
        tanda: plan.tandasGeneradas + 1,
        idOffset: av.data.misiones.length,
      },
      onProgreso
    );

    const nuevaData = {
      ...av.data,
      misiones: [...av.data.misiones, ...(res.misiones || [])],
      plan: { ...plan, tandasGeneradas: plan.tandasGeneradas + 1 },
    };
    await guardarData(id, nuevaData);
    setAv((prev) => ({ ...prev, data: nuevaData }));
  };

  const guardarTest = (t) => setAv((prev) => {
    if (!prev) return prev;
    const nuevaData = { ...prev.data, test: t };
    guardarData(prev.id, nuevaData);
    return { ...prev, data: nuevaData };
  });

  const guardarAnotaciones = (anotaciones) => setAv((prev) => {
    if (!prev) return prev;
    const nuevaData = { ...prev.data, anotaciones };
    guardarData(id, nuevaData).catch((e) => console.warn("No se pudieron guardar las anotaciones:", e));
    return { ...prev, data: nuevaData };
  });
  const guardarCuaderno = (cuaderno) => setAv((prev) => {
    if (!prev) return prev;
    const nuevaData = { ...prev.data, cuaderno };
    guardarData(id, nuevaData).catch((e) => console.warn("No se pudo guardar el cuaderno:", e));
    return { ...prev, data: nuevaData };
  });
  const guardarPizarra = (pizarra) => setAv((prev) => {
    if (!prev) return prev;
    const nuevaData = { ...prev.data, pizarra };
    guardarData(id, nuevaData).catch((e) => console.warn("No se pudo guardar la pizarra:", e));
    return { ...prev, data: nuevaData };
  });

  if (av === undefined) {
    return <Box sx={{ display: "flex", justifyContent: "center", p: 8 }}><CircularProgress /></Box>;
  }

  if (!av) {
    return (
      <Box sx={{ p: 4 }}>
        <Typography sx={{ mb: 2 }}>Esta aventura no existe o no tienes acceso.</Typography>
        <Button variant="contained" onClick={() => nav("/")}>Volver a mis aventuras</Button>
      </Box>
    );
  }

  const plan = av.data?.plan;
  const hayMasTandas = plan && plan.tandasGeneradas < plan.totalTandas;

  const esExamen = av?.data?.plan?.tipo === "examen" || av?.tipo === "examen";

  const hacerPlan = async () => {
    setVolcando(true);
    try {
      const hoy = hoyLocal;
      const conFranjas = hayFranjas(franjasPorDia);
      let fecha_inicio = hoy, fecha_examen = hoy, franjasUsar = [], minutosDia = 0, misionesAPlanificar;
      let fpdUsar = conFranjas ? franjasPorDia : null;
      if (esExamen) {
        if (!conFranjas) { setAviso("Añade al menos una franja para el examen."); setVolcando(false); return; }
        fecha_inicio = av.data.plan?.fecha_inicio || hoy;
        fecha_examen = av.data.plan?.fecha_examen || null;
        misionesAPlanificar = av.data.misiones;
      } else {
        const ms = av.data.misiones || [];
        misionesAPlanificar = [...ms.filter((m) => !m.esExtra), ...ms.filter((m) => m.esExtra)];
        minutosDia = Number(minPlan) || 0;
        const nd = Math.max(1, Number(nDias) || 1);
        if (!conFranjas) {
          const now = new Date();
          const mm = Math.min(55, Math.ceil(now.getMinutes() / 5) * 5);
          franjasUsar = [{ inicio: `${String(now.getHours()).padStart(2, "0")}:${String(mm).padStart(2, "0")}`, fin: "23:30" }];
        } else if (nd > 1) {
          const f = new Date(); f.setDate(f.getDate() + (nd - 1));
          fecha_examen = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
        }
      }
      const ocupadas = await ocupadasPara({ desde: fecha_inicio, hasta: fecha_examen || undefined, exceptoAventura: av.id });
      const { colocadas, aviso } = await planificarExamen({
        misiones: misionesAPlanificar, fecha_inicio, fecha_examen, franjas: franjasUsar, franjasPorDia: fpdUsar, ocupadas, minutosDia,
      });
      await volcarExamenAPlanificador(av.id, colocadas || []);
      // marcar como planificada para no volver a preguntar
      const nuevaData = { ...av.data, plan: { ...(av.data.plan || {}), autoPlan: true } };
      guardarData(av.id, nuevaData).catch((e) => console.warn("No se pudo marcar autoPlan:", e));
      setAv((prev) => (prev ? { ...prev, data: nuevaData } : prev));
      setPlanificar(false);
      setAviso("¡Listo! Tus sesiones estan en el planificador." + (aviso ? " " + aviso : ""));
    } catch (e) { setAviso("No se pudo planificar: " + (e?.message || e)); }
    finally { setVolcando(false); }
  };

  return (
    <>
    <Box sx={{ position: "fixed", bottom: 20, right: 20, zIndex: 1200, display: "flex", flexDirection: "column", gap: 1, alignItems: "flex-end" }}>

      {(av?.progreso?.length > 0) && (
        <Button variant="contained" color="secondary" startIcon={<QuizIcon />} onClick={() => setVerTest(true)}
          sx={{ borderRadius: 6, boxShadow: 3 }}>
          Test de repaso
        </Button>
      )}
      {/* Entregar soluciones: solo en aventuras de ejercicios asignadas por el profe */}
      {!!av?.data?.asignacion_id &&
        (av?.tipo === "problemas" || av?.data?.aventura?.tipo === "problemas" || av?.data?.plan?.tipo === "problemas" || av?.data?.plan?.tipo === "mixto") && (
        <Button variant="contained" startIcon={<UploadFileIcon />} onClick={() => setEntregaOpen(true)}
          sx={{ borderRadius: 6, boxShadow: 3 }}>
          Entregar soluciones{misE.length ? ` (${misE.length})` : ""}
        </Button>
      )}
    </Box>

    <Dialog open={verTest} onClose={() => setVerTest(false)} fullWidth maxWidth="sm">
      <DialogTitle>Test de repaso</DialogTitle>
      <DialogContent>
        <TestRepaso misiones={av?.data?.misiones || []}
          guardado={av?.data?.test}
          testFijo={av?.data?.testFijo}
          onGuardar={guardarTest}
          onTerminar={(aciertos, total, fallos) => { otorgarPorMision({ xp: 10 + aciertos * 3 }); registrarEvento(av, "test", { aciertos, total, fallos }); }}
          onFeedback={(util) => registrarEvento(av, "feedback", { sobre: "test", util })}
          onLlevarAlForo={(texto) => {
            setVerTest(false);
            nav(`/foro?pregunta=${encodeURIComponent(texto)}&tema=${encodeURIComponent(av?.titulo || "")}&av=${av?.id || ""}`);
          }} />
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setVerTest(false)}>Cerrar</Button>
      </DialogActions>
    </Dialog>

    <Dialog open={planificar} onClose={() => setPlanificar(false)} fullWidth maxWidth="sm">
      <DialogTitle>Pon tus horas de estudio</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {esExamen
            ? "Elige tus franjas y repartiré las sesiones en tu planificador hasta el día del examen, con descansos."
            : "Dime cuánto quieres estudiar y, si quieres, tus horas. Lo coloco en tu planificador con lo más importante primero."}
        </Typography>
        {!esExamen && (
          <>
            <TextField type="number" fullWidth label="Minutos al día" value={minPlan}
              onChange={(e) => setMinPlan(e.target.value)} sx={{ mb: 2 }} />
            <TextField type="number" fullWidth label="¿En cuántos días?" value={nDias}
              onChange={(e) => setNDias(e.target.value)} inputProps={{ min: 1 }} helperText="1 = solo hoy" sx={{ mb: 2 }} />
          </>
        )}
        <Typography variant="body2" sx={{ mb: 0.5, color: "text.secondary", fontWeight: 600 }}>
          Tus horas de estudio {esExamen ? "" : "(opcional)"}
        </Typography>
        <FranjasSemana value={franjasPorDia} onChange={setFranjasPorDia} />
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setPlanificar(false)}>Ahora no</Button>
        <Button variant="contained" onClick={hacerPlan} disabled={volcando}>
          {volcando ? "Planificando..." : "Poner en mi planificador"}
        </Button>
      </DialogActions>
    </Dialog>

    <Dialog open={entregaOpen} onClose={() => setEntregaOpen(false)} fullWidth maxWidth="sm">
      <DialogTitle>Entregar mis soluciones</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Sube un PDF con tus soluciones de estos ejercicios. Tu profesor podrá verlo en el seguimiento de la clase.
        </Typography>
        <Button component="label" variant="contained" startIcon={<UploadFileIcon />} disabled={entregando}>
          {entregando ? "Subiendo..." : "Elegir PDF y entregar"}
          <input hidden type="file" accept="application/pdf"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) subirEntrega(f); e.target.value = ""; }} />
        </Button>
        {entregaMsg && <Alert severity={entregaMsg.startsWith("¡") ? "success" : "error"} sx={{ mt: 2 }}>{entregaMsg}</Alert>}

        {misE.length > 0 && (
          <Box sx={{ mt: 3 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Tus entregas</Typography>
            {misE.map((en) => (
              <Box key={en.id} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, py: 0.75, borderTop: "1px solid #ffffff14" }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                  <PictureAsPdfIcon fontSize="small" color="error" />
                  <Typography variant="body2" noWrap>{en.nombre || "soluciones.pdf"}</Typography>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>
                  <Typography variant="caption" color="text.secondary">
                    {new Date(en.creado).toLocaleDateString("es-ES", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </Typography>
                  <Button size="small" onClick={() => verEntrega(en.ruta)}>Ver</Button>
                </Box>
              </Box>
            ))}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setEntregaOpen(false)}>Cerrar</Button>
      </DialogActions>
    </Dialog>

    <Snackbar open={!!aviso} autoHideDuration={4000} onClose={() => setAviso("")}
      message={aviso} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} />

    <MapaAventura
      key={id}
      data={av.data}
      completadasIniciales={av.progreso || []}
      onProgreso={(c) => guardarProgreso(id, c)}
      onRecompensa={(m) => otorgarPorMision(m)}
      onEvento={(tipo, datos) => registrarEvento(av, tipo, datos)}
      onSalir={() => nav("/")}
      hayMasTandas={hayMasTandas}
      infoTandas={plan ? { actual: plan.tandasGeneradas, total: plan.totalTandas } : null}
      onContinuarTanda={continuarSiguienteTanda}
      pdfUrl={pdfUrl}
      anotaciones={av.data?.anotaciones || {}}
      onAnotar={guardarAnotaciones}
      cuaderno={av.data?.cuaderno || ""}
      onCuaderno={guardarCuaderno}
      pizarra={av.data?.pizarra || []}
      onPizarra={guardarPizarra}
      guia={progreso?.equipado?.guia || "mago"}
      fondoMapa={progreso?.equipado?.mapa || null}
      teoriaApoyo={av.data?.teoriaApoyo || ""}
      plan={av.data?.plan || null}
      pdfsUrls={pdfsUrls}
    />
    </>
  );
}
