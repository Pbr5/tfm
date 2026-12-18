import { useEffect, useMemo, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Box, Typography, CircularProgress } from "@mui/material";
import { PALETTE } from "../designTokens";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

// Muestra un RANGO de paginas del PDF (de paginaInicio a paginaFin), una debajo de otra,
// grandes y ocupando todo el ancho disponible. El alumno estudia estas paginas directamente.
export default function PdfVisor({ url, paginaInicio = 1, paginaFin = paginaInicio }) {
  const contRef = useRef(null);
  const canvasRefs = useRef({});      // { [numPagina]: <canvas> }
  const pdfRef = useRef(null);
  const [numPaginas, setNumPaginas] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [ancho, setAncho] = useState(0);
  const [docListo, setDocListo] = useState(false);

  // Lista de numeros de pagina a mostrar (acotada al PDF real)
  const lista = useMemo(() => {
    const ini = Math.max(1, Math.min(paginaInicio || 1, numPaginas || paginaInicio || 1));
    const fin = Math.max(ini, Math.min(paginaFin || ini, numPaginas || paginaFin || ini));
    const out = [];
    for (let p = ini; p <= fin; p++) out.push(p);
    return out;
  }, [paginaInicio, paginaFin, numPaginas]);

  // Medir el ancho del contenedor (y re-medir al cambiar el tamano de la ventana)
  useEffect(() => {
    const medir = () => { if (contRef.current) setAncho(contRef.current.clientWidth); };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  // Cargar el documento cuando cambia la URL.
  // Descargamos el PDF ENTERO con fetch y se lo pasamos a pdf.js como datos, en vez de dejar
  // que pdf.js pida el archivo por rangos (eso a veces falla con las URLs firmadas de Supabase).
  useEffect(() => {
    let cancelado = false;
    setCargando(true); setError(""); setDocListo(false);
    (async () => {
      try {
        if (!url) throw new Error("No hay URL del PDF (¿se subio a Storage al generar la aventura?).");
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
        console.error("PdfVisor - no se pudo cargar el PDF:", e);
        if (!cancelado) { setError(e?.message || "No se pudo cargar el PDF."); setCargando(false); }
      }
    })();
    return () => { cancelado = true; };
  }, [url]);

  // Renderizar cada pagina del rango en su canvas (nitido, con devicePixelRatio)
  useEffect(() => {
    if (!docListo || !ancho || !lista.length) return;
    let cancelado = false;
    (async () => {
      setCargando(true);
      const doc = pdfRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2); // 2x = texto nitido sin pasarnos de memoria
      try {
        for (const num of lista) {
          if (cancelado) return;
          const canvas = canvasRefs.current[num];
          if (!canvas) continue;
          const page = await doc.getPage(num);
          const vp1 = page.getViewport({ scale: 1 });
          const escala = (ancho * dpr) / vp1.width;
          const vp = page.getViewport({ scale: escala });
          canvas.width = vp.width;
          canvas.height = vp.height;
          canvas.style.width = "100%";
          canvas.style.height = "auto";
          await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
        }
      } catch (e) {
        console.error("PdfVisor - no se pudieron dibujar las paginas:", e);
        if (!cancelado) setError(e?.message || "No se pudieron dibujar las paginas.");
      } finally {
        if (!cancelado) setCargando(false);
      }
    })();
    return () => { cancelado = true; };
    // eslint-disable-next-line
  }, [docListo, ancho, lista.join(",")]);

  return (
    <Box ref={contRef} sx={{ width: "100%", position: "relative" }}>
      {error ? (
        <Box sx={{ p: 3, border: `1px solid ${PALETTE.goldLine}`, borderRadius: 2, background: PALETTE.panel }}>
          <Typography sx={{ color: PALETTE.textMuted }}>No se pudo cargar el PDF: {error}</Typography>
        </Box>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {lista.map((num) => (
            <Box key={num}>
              <Typography variant="caption" sx={{ color: PALETTE.textMuted, display: "block", mb: 0.5, textAlign: "center" }}>
                Pagina {num}{numPaginas ? ` de ${numPaginas}` : ""}
              </Typography>
              <Box sx={{
                borderRadius: 2, overflow: "hidden", border: `1px solid ${PALETTE.goldLine}`,
                background: "#fff", boxShadow: "0 6px 24px rgba(0,0,0,0.35)", lineHeight: 0,
              }}>
                <canvas ref={(el) => { if (el) canvasRefs.current[num] = el; }} style={{ display: "block", width: "100%" }} />
              </Box>
            </Box>
          ))}
        </Box>
      )}

      {cargando && !error && (
        <Box sx={{
          position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
          background: `${PALETTE.twilight}CC`, borderRadius: 2,
        }}>
          <CircularProgress size={30} sx={{ color: PALETTE.lantern }} />
        </Box>
      )}
    </Box>
  );
}
