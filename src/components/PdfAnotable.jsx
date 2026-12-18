import { useEffect, useMemo, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Box, Typography, CircularProgress, IconButton, Tooltip, Stack, InputBase, ToggleButton, ToggleButtonGroup } from "@mui/material";
import PanToolIcon from "@mui/icons-material/PanToolAltRounded";
import CreateIcon from "@mui/icons-material/CreateRounded";
import BorderColorIcon from "@mui/icons-material/BorderColorRounded";
import AutoFixNormalIcon from "@mui/icons-material/AutoFixNormalRounded";
import StickyNote2Icon from "@mui/icons-material/StickyNote2Rounded";
import UndoIcon from "@mui/icons-material/UndoRounded";
import DeleteSweepIcon from "@mui/icons-material/DeleteSweepRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import DragIndicatorIcon from "@mui/icons-material/DragIndicatorRounded";
import SearchIcon from "@mui/icons-material/SearchRounded";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdfRounded";
import NotesIcon from "@mui/icons-material/NotesRounded";
import TextIncreaseIcon from "@mui/icons-material/TextIncreaseRounded";
import TextDecreaseIcon from "@mui/icons-material/TextDecreaseRounded";
import FormatLineSpacingIcon from "@mui/icons-material/FormatLineSpacingRounded";
import FunctionsIcon from "@mui/icons-material/FunctionsRounded";
const FILTRO_PDF = {
  normal: "none",
  atenuado: "brightness(0.82)",
  calido: "sepia(0.35) brightness(0.9) contrast(0.98)",
  nocturno: "invert(0.9) hue-rotate(180deg) brightness(0.95)",
};
import { PALETTE } from "../designTokens";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const COLORES = ["#E23D3D", "#D9A441", "#6FB58C", "#5B8DEF", "#B884E0", "#1C1020"];
const COLORES_MARCADOR = ["#F2E85C", "#7BE3A0", "#7FB2F0", "#E79ED8", "#F0A85C"];

const ANCHO_LAPIZ = 0.004;
const ANCHO_MARCADOR = 0.030;
const RADIO_GOMA = 0.022;

// Temas de lectura. Basados en Rello & Bigham (ASSETS 2017): los fondos CALIDOS mejoran la
// velocidad lectora frente a los frios, y la British Dyslexia Association desaconseja el blanco
// puro por el deslumbramiento. Como el color optimo varia por persona, se puede elegir.
const TEMAS_LECTURA = [
  { id: "crema",     nombre: "Crema",     bg: "#FBF3E2", fg: "#2A2118" },
  { id: "melocoton", nombre: "Melocoton", bg: "#FCE8D8", fg: "#2E1F16" },
  { id: "amarillo",  nombre: "Amarillo",  bg: "#FCF3C9", fg: "#2C2711" },
  { id: "gris",      nombre: "Gris",      bg: "#EDEAE4", fg: "#22242A" },
  { id: "noche",     nombre: "Noche",     bg: "#20222A", fg: "#DCD9D2" },
];

const clon = (o) => JSON.parse(JSON.stringify(o || {}));
const uid = () => Math.random().toString(36).slice(2, 9);

export default function PdfAnotable({ url, paginaInicio = 1, paginaFin = paginaInicio, anotaciones = {}, onAnotar }) {
  const contRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [comodidad, setComodidad] = useState("normal");
  const pdfCanvas = useRef({});
  const drawCanvas = useRef({});
  const pageBox = useRef({});
  const pdfRef = useRef(null);

  const [numPaginas, setNumPaginas] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [ancho, setAncho] = useState(0);
  const [docListo, setDocListo] = useState(false);

  const [vista, setVista] = useState("pdf");  // "pdf" (anotar) | "texto" (leer)
  const [tool, setTool] = useState("scroll"); // scroll | pen | marker | eraser | note
  const [color, setColor] = useState(COLORES[1]);
  const [colorMarcador, setColorMarcador] = useState(COLORES_MARCADOR[0]);
  const [tamLapiz, setTamLapiz] = useState(1);
  const [tamMarcador, setTamMarcador] = useState(1);
  const [busqueda, setBusqueda] = useState("");

  // Modo lectura
  const [textoPaginas, setTextoPaginas] = useState(null); // [{num, bloques:[]}]
  const [tamTexto, setTamTexto] = useState(() => Number(localStorage.getItem("lectura_tam")) || 19);
  const [interlineado, setInterlineado] = useState(() => Number(localStorage.getItem("lectura_lh")) || 1.8);
  const [temaId, setTemaId] = useState(() => localStorage.getItem("lectura_tema") || "crema");
  const tema = TEMAS_LECTURA.find((t) => t.id === temaId) || TEMAS_LECTURA[0];
  useEffect(() => { localStorage.setItem("lectura_tam", String(tamTexto)); }, [tamTexto]);
  useEffect(() => { localStorage.setItem("lectura_lh", String(interlineado)); }, [interlineado]);
  useEffect(() => { localStorage.setItem("lectura_tema", temaId); }, [temaId]);

  const [anot, setAnot] = useState(() => clon(anotaciones));
  const anotRef = useRef(anot);
  useEffect(() => { anotRef.current = anot; }, [anot]);

  const historia = useRef([]);
  const guardarPendiente = useRef(null);

  const lista = useMemo(() => {
    const ini = Math.max(1, Math.min(paginaInicio || 1, numPaginas || paginaInicio || 1));
    const fin = Math.max(ini, Math.min(paginaFin || ini, numPaginas || paginaFin || ini));
    const out = [];
    for (let p = ini; p <= fin; p++) out.push(p);
    return out;
  }, [paginaInicio, paginaFin, numPaginas]);

  const pagOf = (pag) => anotRef.current[pag] || { strokes: [], notes: [] };

  const programarGuardado = () => {
    if (guardarPendiente.current) clearTimeout(guardarPendiente.current);
    guardarPendiente.current = setTimeout(() => { onAnotar?.(clon(anotRef.current)); }, 1200);
  };
  useEffect(() => () => {
    if (guardarPendiente.current) { clearTimeout(guardarPendiente.current); onAnotar?.(clon(anotRef.current)); }
    // eslint-disable-next-line
  }, []);

  const empujarHistoria = () => {
    historia.current.push(clon(anotRef.current));
    if (historia.current.length > 25) historia.current.shift();
  };
  const aplicar = (nuevo) => { setAnot(nuevo); anotRef.current = nuevo; programarGuardado(); };

  const deshacer = () => {
    if (!historia.current.length) return;
    const prev = historia.current.pop();
    setAnot(prev); anotRef.current = prev; programarGuardado();
    lista.forEach(repintar);
  };
  const limpiarPagina = (pag) => {
    empujarHistoria();
    const nuevo = clon(anotRef.current);
    nuevo[pag] = { strokes: [], notes: [] };
    aplicar(nuevo);
    repintar(pag);
  };

  useEffect(() => {
    const medir = () => { if (contRef.current) setAncho(contRef.current.clientWidth); };
    medir();
    // Medimos tambien cuando cambia el ANCHO del contenedor (p. ej. al arrastrar el separador),
    // no solo al redimensionar la ventana. Asi el PDF se redibuja grande al darle mas sitio.
    let ro;
    if (typeof ResizeObserver !== "undefined" && contRef.current) {
      ro = new ResizeObserver(medir);
      ro.observe(contRef.current);
    }
    window.addEventListener("resize", medir);
    return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", medir); };
  }, []);

  useEffect(() => {
    let cancelado = false;
    setCargando(true); setError(""); setDocListo(false);
    (async () => {
      try {
        if (!url) throw new Error("No hay URL del PDF.");
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`El servidor devolvio ${resp.status} al pedir el PDF.`);
        const buffer = await resp.arrayBuffer();
        if (cancelado) return;
        const doc = await pdfjsLib.getDocument({ data: buffer }).promise;
        if (cancelado) return;
        pdfRef.current = doc;
        setNumPaginas(doc.numPages);
        setDocListo(true);
      } catch (e) {
        console.error("PdfAnotable - no se pudo cargar el PDF:", e);
        if (!cancelado) { setError(e?.message || "No se pudo cargar el PDF."); setCargando(false); }
      }
    })();
    return () => { cancelado = true; };
  }, [url]);

  useEffect(() => { const c = clon(anotaciones); setAnot(c); anotRef.current = c; historia.current = []; setTextoPaginas(null); }, [url]);

  // --- Render del PDF (modo anotar) ---
  useEffect(() => {
    if (vista !== "pdf" || !docListo || !ancho || !lista.length) return;
    let cancelado = false;
    (async () => {
      setCargando(true);
      const doc = pdfRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      try {
        for (const num of lista) {
          if (cancelado) return;
          const canvas = pdfCanvas.current[num];
          if (!canvas) continue;
          const page = await doc.getPage(num);
          const vp1 = page.getViewport({ scale: 1 });
          const escala = (ancho * dpr) / vp1.width;
          const vp = page.getViewport({ scale: escala });
          canvas.width = vp.width; canvas.height = vp.height;
          canvas.style.width = "100%"; canvas.style.height = "auto";
          await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
          const dc = drawCanvas.current[num];
          if (dc) { dc.width = vp.width; dc.height = vp.height; dc.style.width = "100%"; dc.style.height = "auto"; }
          repintar(num);
        }
      } catch (e) {
        console.error("PdfAnotable - error dibujando:", e);
        if (!cancelado) setError(e?.message || "No se pudieron dibujar las paginas.");
      } finally {
        if (!cancelado) setCargando(false);
      }
    })();
    return () => { cancelado = true; };
    // eslint-disable-next-line
  }, [vista, docListo, ancho, lista.join(",")]);

  // --- Extraccion de texto limpio (modo lectura) ---
  useEffect(() => {
    if (vista !== "texto" || !docListo || textoPaginas) return;
    let cancelado = false;
    (async () => {
      setCargando(true);
      try {
        const doc = pdfRef.current;
        const out = [];
        for (const num of lista) {
          if (cancelado) return;
          const page = await doc.getPage(num);
          const tc = await page.getTextContent();
          const anchoPag = page.getViewport({ scale: 1 }).width;

          const items = tc.items
            .filter((i) => i.str && i.str.trim())
            .map((i) => ({
              str: i.str, x: i.transform[4], y: Math.round(i.transform[5]),
              w: i.width || 0, h: Math.hypot(i.transform[2], i.transform[3]) || 10,
            }));

          // 1) ¿Esta a DOS COLUMNAS? (pocos elementos cruzan el centro de la pagina)
          const mid = anchoPag / 2;
          const margen = anchoPag * 0.02;
          const cruzan = items.filter((i) => i.x < mid - margen && (i.x + i.w) > mid + margen).length;
          const nIzq = items.filter((i) => (i.x + i.w / 2) < mid).length;
          const nDer = items.length - nIzq;
          const dosColumnas = items.length > 20 && (cruzan / items.length) < 0.12 &&
            nIzq > items.length * 0.25 && nDer > items.length * 0.25;

          const grupos = dosColumnas
            ? [items.filter((i) => (i.x + i.w / 2) < mid), items.filter((i) => (i.x + i.w / 2) >= mid)]
            : [items];

          // Recoger las lineas de cada columna, marcando cuales son prosa util
          const todas = [];
          for (const g of grupos) {
            const orden = [...g].sort((a, b) => (b.y - a.y) || (a.x - b.x));
            const lineas = [];
            let act = null;
            for (const i of orden) {
              if (!act || Math.abs(act.y - i.y) > Math.max(3, i.h * 0.5)) {
                act = { y: i.y, h: i.h, piezas: [i] }; lineas.push(act);
              } else act.piezas.push(i);
            }
            lineas.forEach((l) => {
              // Unir los fragmentos mirando el HUECO entre ellos: si hay separacion real,
              // es un espacio; si van pegados, es la misma palabra partida en trozos.
              const ord = [...l.piezas].sort((a, b) => a.x - b.x);
              let texto = "";
              ord.forEach((pz, k) => {
                if (k === 0) { texto = pz.str; return; }
                const ant = ord[k - 1];
                const hueco = pz.x - (ant.x + ant.w);
                const yaEspacio = /\s$/.test(texto) || /^\s/.test(pz.str);
                const umbral = Math.max(ant.h, pz.h, 1) * 0.15;
                texto += (!yaEspacio && hueco > umbral ? " " : "") + pz.str;
              });
              texto = texto.replace(/\s+/g, " ").trim();
              if (!texto) return;
              // ¿es prosa legible o basura de formula/figura?
              const letras = (texto.match(/[a-zA-Z\u00C0-\u024F]/g) || []).length;
              const raros = (texto.match(/[^\w\s.,;:()\u00bf?\u00a1!%\-\u00C0-\u024F]/g) || []).length;
              const util = texto.length >= 3 && (letras / texto.length) >= 0.55 &&
                /[aeiou\u00e1\u00e9\u00ed\u00f3\u00fa]/i.test(texto) && raros <= texto.length * 0.12;
              todas.push({ texto, h: l.h, y: l.y, util });
            });
          }

          // Convertir las lineas en BLOQUES con estructura
          const alturas = todas.filter((l) => l.util).map((l) => l.h).sort((a, b) => a - b);
          const cuerpo = alturas.length ? alturas[Math.floor(alturas.length / 2)] : 10;
          const bloques = [];
          let buf = null, basura = 0;
          const cerrar = () => { if (buf && buf.texto.trim()) bloques.push(buf); buf = null; };
          const marcarFormula = () => { if (basura >= 2) { cerrar(); bloques.push({ tipo: "formula" }); } basura = 0; };

          todas.forEach((l, i) => {
            if (!l.util) { basura++; return; }
            if (basura) marcarFormula();
            const t = l.texto;
            const esFigura = /^(fig(ure|ura|\.)?|table|tabla|cuadro|graf(ico|\.)?)\s*\.?\s*\d+/i.test(t);
            const esLista = /^([\u2022\u00b7\u25aa\u2013-]|\(?\d{1,2}[.)])\s+/.test(t);
            const numerado = /^\d+(\.\d+){0,2}\.?\s+[A-Z\u00C1\u00C9\u00CD\u00D3\u00DA]/.test(t);
            const grande = l.h > cuerpo * 1.14;
            const cortoSinPunto = t.length < 80 && !/[.;,]$/.test(t);
            const esTitulo = !esFigura && !esLista && ((grande && cortoSinPunto) || (numerado && t.length < 80));

            if (esTitulo) { cerrar(); bloques.push({ tipo: "titulo", texto: t }); return; }
            if (esFigura) { cerrar(); bloques.push({ tipo: "figura", texto: t }); return; }
            if (esLista) { cerrar(); bloques.push({ tipo: "lista", texto: t.replace(/^([\u2022\u00b7\u25aa\u2013-]|\(?\d{1,2}[.)])\s+/, "") }); return; }

            const prev = todas.slice(0, i).reverse().find((x) => x.util);
            const salto = prev ? Math.abs(prev.y - l.y) : 0;
            const nuevoP = !buf || salto > (l.h || 10) * 2.0 || (prev && /[.:!?]$/.test(prev.texto));
            if (nuevoP) { cerrar(); buf = { tipo: "parrafo", texto: t }; }
            else if (buf.texto.endsWith("-")) buf.texto += t;  // palabra cortada: sin espacio, conservando el guion
            else buf.texto += " " + t;
          });
          if (basura) marcarFormula();
          cerrar();

          out.push({ num, bloques: bloques.filter((b) => b.tipo !== "parrafo" || b.texto.length > 25) });
        }
        if (!cancelado) setTextoPaginas(out);
      } catch (e) {
        console.error("PdfAnotable - error extrayendo texto:", e);
        if (!cancelado) setError("No se pudo extraer el texto de estas paginas.");
      } finally {
        if (!cancelado) setCargando(false);
      }
    })();
    return () => { cancelado = true; };
    // eslint-disable-next-line
  }, [vista, docListo, lista.join(",")]);

  const pintarTrazo = (ctx, s, w, h) => {
    if (!s.points || s.points.length === 0) return;
    ctx.save();
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.strokeStyle = s.color;
    ctx.lineWidth = (s.width || ANCHO_LAPIZ) * w;
    if (s.tool === "marker") { ctx.globalAlpha = 0.35; ctx.globalCompositeOperation = "multiply"; }
    ctx.beginPath();
    s.points.forEach(([nx, ny], i) => {
      const x = nx * w, y = ny * h;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    if (s.points.length === 1) { const [nx, ny] = s.points[0]; ctx.lineTo(nx * w + 0.1, ny * h + 0.1); }
    ctx.stroke();
    ctx.restore();
  };

  const repintar = (pag) => {
    const dc = drawCanvas.current[pag];
    if (!dc) return;
    const ctx = dc.getContext("2d");
    ctx.clearRect(0, 0, dc.width, dc.height);
    (pagOf(pag).strokes || []).forEach((s) => pintarTrazo(ctx, s, dc.width, dc.height));
  };

  const normDe = (e, pag) => {
    const dc = drawCanvas.current[pag];
    const r = dc.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };

  const trazoActivo = useRef(null);
  const onPointerDownDibujo = (e, pag) => {
    if (!["pen", "marker", "eraser"].includes(tool)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = normDe(e, pag);
    if (tool === "eraser") { empujarHistoria(); borrarEn(pag, p); return; }
    empujarHistoria();
    trazoActivo.current = {
      pag,
      stroke: { tool, color: tool === "marker" ? colorMarcador : color, width: tool === "marker" ? ANCHO_MARCADOR * tamMarcador : ANCHO_LAPIZ * tamLapiz, points: [p] },
    };
  };
  const onPointerMoveDibujo = (e, pag) => {
    if (tool === "eraser" && e.buttons) { borrarEn(pag, normDe(e, pag)); return; }
    const t = trazoActivo.current;
    if (!t || t.pag !== pag) return;
    const p = normDe(e, pag);
    t.stroke.points.push(p);
    const dc = drawCanvas.current[pag];
    const ctx = dc.getContext("2d");
    const n = t.stroke.points.length;
    if (n >= 2) pintarTrazo(ctx, { ...t.stroke, points: [t.stroke.points[n - 2], t.stroke.points[n - 1]] }, dc.width, dc.height);
  };
  const onPointerUpDibujo = (pag) => {
    const t = trazoActivo.current; trazoActivo.current = null;
    if (!t || t.pag !== pag) return;
    const nuevo = clon(anotRef.current);
    if (!nuevo[pag]) nuevo[pag] = { strokes: [], notes: [] };
    nuevo[pag].strokes = [...(nuevo[pag].strokes || []), t.stroke];
    aplicar(nuevo); repintar(pag);
  };
  const borrarEn = (pag, [nx, ny]) => {
    const strokes = pagOf(pag).strokes || [];
    const quedan = strokes.filter((s) => !(s.points || []).some(([x, y]) => Math.hypot(x - nx, y - ny) < RADIO_GOMA));
    if (quedan.length !== strokes.length) {
      const nuevo = clon(anotRef.current);
      nuevo[pag] = { ...(nuevo[pag] || { notes: [] }), strokes: quedan };
      aplicar(nuevo); repintar(pag);
    }
  };

  // --- Notas ---
  const crearNota = (pag, [nx, ny]) => {
    empujarHistoria();
    const nuevo = clon(anotRef.current);
    if (!nuevo[pag]) nuevo[pag] = { strokes: [], notes: [] };
    nuevo[pag].notes = [...(nuevo[pag].notes || []), { id: uid(), x: nx, y: ny, text: "", color }];
    aplicar(nuevo);
  };
  const editarNota = (pag, id, campo, valor) => {
    const nuevo = clon(anotRef.current);
    nuevo[pag].notes = (nuevo[pag].notes || []).map((n) => (n.id === id ? { ...n, [campo]: valor } : n));
    aplicar(nuevo);
  };
  const borrarNota = (pag, id) => {
    empujarHistoria();
    const nuevo = clon(anotRef.current);
    nuevo[pag].notes = (nuevo[pag].notes || []).filter((n) => n.id !== id);
    aplicar(nuevo);
  };
  const arrastre = useRef(null);
  const onGripDown = (e, pag, id) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); arrastre.current = { pag, id }; };
  const onGripMove = (e, pag) => {
    if (!arrastre.current || arrastre.current.pag !== pag) return;
    const r = pageBox.current[pag].getBoundingClientRect();
    const nx = Math.min(0.98, Math.max(0, (e.clientX - r.left) / r.width));
    const ny = Math.min(0.98, Math.max(0, (e.clientY - r.top) / r.height));
    const nuevo = clon(anotRef.current);
    nuevo[pag].notes = (nuevo[pag].notes || []).map((n) => (n.id === arrastre.current.id ? { ...n, x: nx, y: ny } : n));
    setAnot(nuevo); anotRef.current = nuevo;
  };
  const onGripUp = () => { if (arrastre.current) { arrastre.current = null; programarGuardado(); } };
  const tapRef = useRef(null);
  const onNotaLayerDown = (e) => { tapRef.current = { x: e.clientX, y: e.clientY, t: Date.now() }; };
  const onNotaLayerUp = (e, pag) => {
    const s = tapRef.current; tapRef.current = null;
    if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 10 && Date.now() - s.t < 600) crearNota(pag, normDe(e, pag));
  };

  // Resalta el termino buscado dentro de un parrafo (modo lectura)
  const resaltar = (texto, term) => {
    if (!term) return texto;
    const t = term.trim();
    if (!t) return texto;
    const partes = texto.split(new RegExp(`(${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
    return partes.map((p, i) =>
      p.toLowerCase() === t.toLowerCase()
        ? <Box key={i} component="mark" sx={{ background: "#F5C542", color: "#2A2118", borderRadius: "3px", px: "2px" }}>{p}</Box>
        : <span key={i}>{p}</span>
    );
  };

  const dibujando = ["pen", "marker", "eraser"].includes(tool);
  const swatches = tool === "marker" ? COLORES_MARCADOR : COLORES;
  const colorActual = tool === "marker" ? colorMarcador : color;
  const setColorActual = (c) => (tool === "marker" ? setColorMarcador(c) : setColor(c));

  const BotonTool = ({ valor, icono, titulo }) => (
    <Tooltip title={titulo}>
      <IconButton size="small" onClick={() => setTool(valor)}
        sx={{ color: tool === valor ? PALETTE.twilight : PALETTE.text, background: tool === valor ? PALETTE.lantern : "transparent",
          "&:hover": { background: tool === valor ? PALETTE.goldSoft : "#ffffff14" } }}>
        {icono}
      </IconButton>
    </Tooltip>
  );

  if (error) {
    return (
      <Box sx={{ p: 3, border: `1px solid ${PALETTE.goldLine}`, borderRadius: 2, background: PALETTE.panel }}>
        <Typography sx={{ color: PALETTE.textMuted }}>No se pudo cargar el PDF: {error}</Typography>
      </Box>
    );
  }

  return (
    <Box ref={contRef} sx={{ width: "100%", position: "relative" }}>
      {/* Barra superior (sticky) */}
      <Box sx={{
        position: "sticky", top: 8, zIndex: 6, mb: 1.5,
        display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.5,
        p: 0.75, borderRadius: 2, border: `1px solid ${PALETTE.goldLine}`,
        background: `${PALETTE.dusk}F2`, backdropFilter: "blur(6px)",
      }}>
        {/* Selector de vista */}
        <ToggleButtonGroup size="small" exclusive value={vista}
          onChange={(_e, v) => { if (v) setVista(v); }}
          sx={{
            "& .MuiToggleButton-root": { color: PALETTE.textMuted, border: `1px solid ${PALETTE.goldLine}`, px: 1.2, py: 0.3, textTransform: "none", fontSize: 13 },
            "& .Mui-selected": { color: `${PALETTE.twilight} !important`, background: `${PALETTE.lantern} !important` },
          }}>
          <ToggleButton value="pdf"><PictureAsPdfIcon sx={{ fontSize: 16, mr: 0.5 }} /> PDF</ToggleButton>
          <ToggleButton value="texto"><NotesIcon sx={{ fontSize: 16, mr: 0.5 }} /> Texto</ToggleButton>
        </ToggleButtonGroup>

        <Box sx={{ width: "1px", height: 22, background: PALETTE.goldLine, mx: 0.5 }} />

        {vista === "pdf" ? (
          <>
            <BotonTool valor="scroll" titulo="Mover / leer" icono={<PanToolIcon fontSize="small" />} />
            <BotonTool valor="pen" titulo="Lapiz" icono={<CreateIcon fontSize="small" />} />
            <BotonTool valor="marker" titulo="Subrayador" icono={<BorderColorIcon fontSize="small" />} />
            <BotonTool valor="eraser" titulo="Goma" icono={<AutoFixNormalIcon fontSize="small" />} />
            <BotonTool valor="note" titulo="Nota (toca la pagina)" icono={<StickyNote2Icon fontSize="small" />} />

            {(tool === "pen" || tool === "marker" || tool === "note") && (
              <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", ml: 0.5 }}>
                {(tool === "note" ? COLORES : swatches).map((c) => (
                  <Box key={c} onClick={() => (tool === "note" ? setColor(c) : setColorActual(c))}
                    sx={{ width: 20, height: 20, borderRadius: "50%", cursor: "pointer", background: c,
                      border: `2px solid ${(tool === "note" ? color : colorActual) === c ? PALETTE.text : "transparent"}`, boxShadow: "0 0 0 1px #00000040" }} />
                ))}
              </Stack>
            )}

            {(tool === "pen" || tool === "marker") && (
              <>
                <Box sx={{ width: "1px", height: 20, background: PALETTE.goldLine, mx: 0.5 }} />
                <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                  {[0.5, 1, 2].map((t, i) => {
                    const activo = (tool === "marker" ? tamMarcador : tamLapiz) === t;
                    const set = () => (tool === "marker" ? setTamMarcador(t) : setTamLapiz(t));
                    const d = [6, 10, 15][i];
                    return (
                      <Tooltip key={t} title={["Fino", "Medio", "Grueso"][i]}>
                        <Box onClick={set}
                          sx={{ width: 26, height: 26, borderRadius: "50%", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                            border: `2px solid ${activo ? PALETTE.text : "transparent"}`,
                            background: activo ? "#ffffff14" : "transparent", "&:hover": { background: "#ffffff14" } }}>
                          <Box sx={{ width: d, height: d, borderRadius: "50%", background: colorActual }} />
                        </Box>
                      </Tooltip>
                    );
                  })}
                </Stack>
              </>
            )}

            <Box sx={{ width: "1px", height: 20, background: PALETTE.goldLine, mx: 0.5 }} />
            <Stack direction="row" spacing={0.25} sx={{ alignItems: "center" }}>
              {[["S", 0.6], ["M", 0.8], ["L", 1]].map(([et, z]) => (
                <Tooltip key={et} title={z === 1 ? "Grande" : z === 0.8 ? "Mediano" : "Pequeno"}>
                  <Box onClick={() => setZoom(z)}
                    sx={{ px: 0.8, py: 0.1, borderRadius: 1, cursor: "pointer", fontSize: 12, fontWeight: 600, lineHeight: 1.7,
                      color: zoom === z ? PALETTE.twilight : PALETTE.textMuted,
                      background: zoom === z ? PALETTE.lantern : "transparent", border: `1px solid ${PALETTE.goldLine}` }}>
                    {et}
                  </Box>
                </Tooltip>
              ))}
            </Stack>
            <Stack direction="row" spacing={0.25} sx={{ alignItems: "center", ml: 0.5 }}>
              {[["normal", "#ffffff", "Normal"], ["atenuado", "#d0d0d0", "Atenuado"], ["calido", "#efe2c4", "Calido"], ["nocturno", "#3a3f4a", "Nocturno"]].map(([id, col, nm]) => (
                <Tooltip key={id} title={`Vista ${nm}`}>
                  <Box onClick={() => setComodidad(id)}
                    sx={{ width: 20, height: 20, borderRadius: "50%", cursor: "pointer", background: col,
                      border: `2px solid ${comodidad === id ? PALETTE.lantern : "transparent"}`, boxShadow: "0 0 0 1px #00000040" }} />
                </Tooltip>
              ))}
            </Stack>
          </>
        ) : (
          // Controles de lectura
          <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
            <Tooltip title="Texto mas pequeno"><IconButton size="small" onClick={() => setTamTexto((t) => Math.max(14, t - 2))} sx={{ color: PALETTE.text }}><TextDecreaseIcon fontSize="small" /></IconButton></Tooltip>
            <Typography variant="caption" sx={{ color: PALETTE.textMuted, minWidth: 30, textAlign: "center" }}>{tamTexto}px</Typography>
            <Tooltip title="Texto mas grande"><IconButton size="small" onClick={() => setTamTexto((t) => Math.min(30, t + 2))} sx={{ color: PALETTE.text }}><TextIncreaseIcon fontSize="small" /></IconButton></Tooltip>
            <Tooltip title="Espaciado entre lineas"><IconButton size="small" onClick={() => setInterlineado((l) => (l >= 2.4 ? 1.6 : +(l + 0.4).toFixed(1)))} sx={{ color: PALETTE.text }}><FormatLineSpacingIcon fontSize="small" /></IconButton></Tooltip>
            <Box sx={{ width: "1px", height: 22, background: PALETTE.goldLine, mx: 0.5 }} />
            {TEMAS_LECTURA.map((t) => (
              <Tooltip key={t.id} title={`Fondo ${t.nombre}`}>
                <Box onClick={() => setTemaId(t.id)}
                  sx={{ width: 22, height: 22, borderRadius: "50%", cursor: "pointer", background: t.bg,
                    border: `2px solid ${temaId === t.id ? PALETTE.lantern : "transparent"}`, boxShadow: "0 0 0 1px #00000040" }} />
              </Tooltip>
            ))}
          </Stack>
        )}

        <Box sx={{ flex: 1, minWidth: 8 }} />

        {/* Buscar (solo en modo texto: ahi el texto es real) */}
        {vista === "texto" && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, px: 1, borderRadius: 5, border: `1px solid ${PALETTE.goldLine}`, background: "#ffffff10" }}>
            <SearchIcon sx={{ fontSize: 18, color: PALETTE.textMuted }} />
            <InputBase value={busqueda} placeholder="Buscar..." onChange={(e) => setBusqueda(e.target.value)}
              sx={{ color: PALETTE.text, fontSize: 13, width: 110 }} />
            {busqueda && <IconButton size="small" onClick={() => setBusqueda("")} sx={{ color: PALETTE.textMuted, p: 0.25 }}><CloseIcon sx={{ fontSize: 14 }} /></IconButton>}
          </Box>
        )}

        {vista === "pdf" && (
          <Tooltip title="Deshacer"><span><IconButton size="small" onClick={deshacer} sx={{ color: PALETTE.text }}><UndoIcon fontSize="small" /></IconButton></span></Tooltip>
        )}
      </Box>

      {/* === MODO LECTURA: texto real, sin nada superpuesto === */}
      {vista === "texto" ? (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {(textoPaginas || []).map((p) => (
            <Box key={p.num} sx={{
              p: { xs: 2.5, md: 5 }, borderRadius: 2, border: `1px solid ${PALETTE.goldLine}`,
              background: tema.bg, color: tema.fg, transition: "background .2s ease",
            }}>
              <Typography variant="caption" sx={{ color: tema.fg, opacity: 0.55, display: "block", mb: 1.5 }}>Pagina {p.num}</Typography>
              {(!p.bloques || p.bloques.length === 0) ? (
                <Typography sx={{ color: tema.fg, opacity: 0.7, fontStyle: "italic" }}>
                  Esta pagina no tiene texto (puede ser una imagen o un diagrama). Miralo en la vista PDF.
                </Typography>
              ) : p.bloques.map((b, i) => {
                if (b.tipo === "formula") return (
                  <Box key={i} sx={{
                    my: 2.5, px: 2, py: 1.2, borderRadius: 1.5, display: "inline-flex", alignItems: "center", gap: 1,
                    border: `1px dashed ${tema.fg}44`, background: `${tema.fg}0A`,
                  }}>
                    <FunctionsIcon sx={{ fontSize: 18, opacity: 0.6 }} />
                    <Typography sx={{ fontSize: tamTexto * 0.82, opacity: 0.7, fontStyle: "italic" }}>
                      Formula o esquema — mirala en la vista PDF
                    </Typography>
                  </Box>
                );
                if (b.tipo === "titulo") return (
                  <Typography key={i} sx={{
                    fontFamily: '"Fraunces", serif', fontWeight: 600,
                    fontSize: tamTexto * 1.28, lineHeight: 1.3, color: tema.fg,
                    mt: i === 0 ? 0 : 3.5, mb: 1.2, userSelect: "text",
                  }}>{resaltar(b.texto, busqueda)}</Typography>
                );
                if (b.tipo === "figura") return (
                  <Typography key={i} sx={{
                    fontSize: tamTexto * 0.88, lineHeight: interlineado * 0.92, my: 2,
                    pl: 1.5, borderLeft: `3px solid ${tema.fg}33`, fontStyle: "italic",
                    color: tema.fg, opacity: 0.85, userSelect: "text", maxWidth: "62ch",
                  }}>{resaltar(b.texto, busqueda)}</Typography>
                );
                if (b.tipo === "lista") return (
                  <Box key={i} sx={{ display: "flex", gap: 1.2, mb: 1, maxWidth: "64ch" }}>
                    <Box sx={{ color: tema.fg, opacity: 0.5, fontSize: tamTexto, lineHeight: interlineado }}>•</Box>
                    <Typography sx={{
                      fontSize: tamTexto, lineHeight: interlineado, color: tema.fg, userSelect: "text",
                      fontFamily: '"Atkinson Hyperlegible", system-ui, sans-serif',
                    }}>{resaltar(b.texto, busqueda)}</Typography>
                  </Box>
                );
                return (
                  <Typography key={i} sx={{
                    fontSize: tamTexto, lineHeight: interlineado, mb: 2.2,
                    fontFamily: '"Atkinson Hyperlegible", system-ui, sans-serif',
                    color: tema.fg, userSelect: "text", maxWidth: "66ch",
                    letterSpacing: "0.012em", wordSpacing: "0.06em", textAlign: "left",
                    "& ::selection": { background: "#00000022" },
                  }}>{resaltar(b.texto, busqueda)}</Typography>
                );
              })}
            </Box>
          ))}
          {!textoPaginas && !cargando && (
            <Typography sx={{ color: PALETTE.textMuted }}>Preparando el texto...</Typography>
          )}
        </Box>
      ) : (
        /* === MODO PDF: paginas para subrayar y dibujar === */
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, position: "relative",
          maxWidth: `${zoom * 100}%`, mx: "auto", width: "100%",
          filter: FILTRO_PDF[comodidad] || "none", transition: "max-width .15s" }}>
          {lista.map((num) => {
            const notas = pagOf(num).notes || [];
            return (
              <Box key={num}>
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 0.5 }}>
                  <Typography variant="caption" sx={{ color: PALETTE.textMuted }}>Pagina {num}{numPaginas ? ` de ${numPaginas}` : ""}</Typography>
                  <Tooltip title="Borrar lo de esta pagina">
                    <IconButton size="small" onClick={() => limpiarPagina(num)} sx={{ color: PALETTE.textMuted }}><DeleteSweepIcon sx={{ fontSize: 18 }} /></IconButton>
                  </Tooltip>
                </Box>

                <Box ref={(el) => { if (el) pageBox.current[num] = el; }}
                  sx={{
                    position: "relative", borderRadius: 2, overflow: "hidden",
                    border: `1px solid ${PALETTE.goldLine}`, background: "#fff",
                    boxShadow: "0 6px 24px rgba(0,0,0,0.35)", lineHeight: 0,
                    touchAction: dibujando ? "none" : "auto",
                  }}>
                  <canvas ref={(el) => { if (el) pdfCanvas.current[num] = el; }} style={{ display: "block", width: "100%" }} />

                  <canvas ref={(el) => { if (el) drawCanvas.current[num] = el; }}
                    onPointerDown={(e) => onPointerDownDibujo(e, num)}
                    onPointerMove={(e) => onPointerMoveDibujo(e, num)}
                    onPointerUp={() => onPointerUpDibujo(num)}
                    onPointerLeave={() => onPointerUpDibujo(num)}
                    style={{
                      position: "absolute", inset: 0, width: "100%", height: "100%",
                      pointerEvents: dibujando ? "auto" : "none",
                      cursor: tool === "eraser" ? "cell" : (dibujando ? "crosshair" : "default"),
                    }} />

                  {tool === "note" && (
                    <Box onPointerDown={onNotaLayerDown} onPointerUp={(e) => onNotaLayerUp(e, num)}
                      sx={{ position: "absolute", inset: 0, zIndex: 4, cursor: "copy" }} />
                  )}

                  {notas.map((n) => (
                    <Box key={n.id} onPointerMove={(e) => onGripMove(e, num)} onPointerUp={onGripUp}
                      sx={{
                        position: "absolute", left: `${n.x * 100}%`, top: `${n.y * 100}%`,
                        width: 172, maxWidth: "60%", zIndex: 5, lineHeight: 1.3,
                        background: `${n.color}22`, border: `1px solid ${n.color}`, borderRadius: 1.5,
                        boxShadow: "0 4px 14px rgba(0,0,0,0.35)", backdropFilter: "blur(2px)",
                      }}>
                      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 0.5, py: 0.25, background: `${n.color}33`, borderTopLeftRadius: 6, borderTopRightRadius: 6 }}>
                        <Box onPointerDown={(e) => onGripDown(e, num, n.id)} sx={{ cursor: "grab", display: "flex", alignItems: "center", color: PALETTE.twilight, touchAction: "none" }}>
                          <DragIndicatorIcon sx={{ fontSize: 16 }} />
                        </Box>
                        <IconButton size="small" onClick={() => borrarNota(num, n.id)} sx={{ p: 0.25, color: PALETTE.twilight }}><CloseIcon sx={{ fontSize: 14 }} /></IconButton>
                      </Box>
                      <Box component="textarea" value={n.text} onChange={(e) => editarNota(num, n.id, "text", e.target.value)} placeholder="Escribe aqui..."
                        sx={{
                          width: "100%", border: "none", outline: "none", resize: "none", background: "transparent",
                          color: PALETTE.twilight, fontFamily: '"Atkinson Hyperlegible", system-ui, sans-serif',
                          fontSize: 13, p: 0.75, minHeight: 54, boxSizing: "border-box",
                          "&::placeholder": { color: `${PALETTE.twilight}99` },
                        }} />
                    </Box>
                  ))}
                </Box>
              </Box>
            );
          })}
        </Box>
      )}

      {cargando && (
        <Box sx={{ position: "absolute", inset: 0, top: 44, display: "flex", alignItems: "center", justifyContent: "center", background: `${PALETTE.twilight}CC`, borderRadius: 2 }}>
          <CircularProgress size={30} sx={{ color: PALETTE.lantern }} />
        </Box>
      )}
    </Box>
  );
}
