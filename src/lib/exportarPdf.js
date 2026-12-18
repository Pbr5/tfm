// Exporta las paginas estudiadas con TUS anotaciones incrustadas, mas el cuaderno y la pizarra.
// Necesita jsPDF:  npm install jspdf
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { jsPDF } from "jspdf";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const ESCALA = 2; // calidad del render (2 = nitido sin ficheros gigantes)

function pintarTrazo(ctx, t, w, h) {
  if (!t.points?.length) return;
  ctx.save();
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.strokeStyle = t.color;
  ctx.lineWidth = (t.width || 0.006) * w;
  if (t.tool === "marker") { ctx.globalAlpha = 0.35; ctx.globalCompositeOperation = "multiply"; }
  ctx.beginPath();
  t.points.forEach(([nx, ny], i) => {
    const x = nx * w, y = ny * h;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  if (t.points.length === 1) { const [nx, ny] = t.points[0]; ctx.lineTo(nx * w + 0.1, ny * h + 0.1); }
  ctx.stroke();
  ctx.restore();
}

// Dibuja una nota adhesiva sobre el canvas
function pintarNota(ctx, n, w, h) {
  const x = n.x * w, y = n.y * h;
  const ancho = Math.min(w * 0.28, 260);
  const texto = (n.text || "").trim();
  ctx.save();
  ctx.font = `${Math.round(ancho * 0.075)}px sans-serif`;
  // Partir el texto en lineas que quepan
  const palabras = texto.split(/\s+/).filter(Boolean);
  const lineas = [];
  let linea = "";
  for (const p of palabras) {
    const prueba = linea ? `${linea} ${p}` : p;
    if (ctx.measureText(prueba).width > ancho - 16) { if (linea) lineas.push(linea); linea = p; }
    else linea = prueba;
  }
  if (linea) lineas.push(linea);
  const lh = Math.round(ancho * 0.1);
  const alto = Math.max(lh * (lineas.length || 1) + 16, 40);
  // Fondo
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = n.color || "#D9A441";
  ctx.fillRect(x, y, ancho, alto);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, ancho, alto);
  // Texto
  ctx.fillStyle = "#1C1020";
  lineas.forEach((l, i) => ctx.fillText(l, x + 8, y + 8 + lh * (i + 0.85)));
  ctx.restore();
}

/**
 * Genera y descarga un PDF con las paginas anotadas + cuaderno + pizarra.
 * @param {Object} opts
 * @param {string} opts.url            URL firmada del PDF original
 * @param {number} opts.paginaInicio
 * @param {number} opts.paginaFin
 * @param {Object} opts.anotaciones    { [pag]: { strokes:[], notes:[] } }
 * @param {string} opts.cuaderno       texto del cuaderno
 * @param {Array}  opts.pizarra        trazos de la pizarra
 * @param {string} opts.titulo         nombre del fichero / titulo
 * @param {string} opts.modo  "mision" (paginas de la mision) | "anotadas" (todas las que tengan
 *                            anotaciones) | "todo" (el PDF entero)
 */
export async function exportarPdfAnotado({
  url, paginaInicio = 1, paginaFin = paginaInicio, anotaciones = {},
  cuaderno = "", pizarra = [], titulo = "mis-apuntes", modo = "mision",
}) {
  if (!url) throw new Error("No hay PDF que exportar.");

  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`No se pudo descargar el PDF (${resp.status}).`);
  const doc = await pdfjsLib.getDocument({ data: await resp.arrayBuffer() }).promise;

  // Que paginas exportamos
  let paginas = [];
  if (modo === "todo") {
    for (let i = 1; i <= doc.numPages; i++) paginas.push(i);
  } else if (modo === "anotadas") {
    paginas = Object.keys(anotaciones || {})
      .map(Number)
      .filter((n) => {
        const a = anotaciones[n] || anotaciones[String(n)] || {};
        return (a.strokes?.length || a.notes?.length || a.highlights?.length);
      })
      .filter((n) => n >= 1 && n <= doc.numPages)
      .sort((a, b) => a - b);
  } else {
    const desde = Math.max(1, Math.min(paginaInicio, doc.numPages));
    const hasta = Math.max(desde, Math.min(paginaFin, doc.numPages));
    for (let i = desde; i <= hasta; i++) paginas.push(i);
  }

  let pdf = null;

  for (const num of paginas) {
    const page = await doc.getPage(num);
    const vp = page.getViewport({ scale: ESCALA });

    const canvas = document.createElement("canvas");
    canvas.width = vp.width; canvas.height = vp.height;
    const ctx = canvas.getContext("2d");
    // fondo blanco (algunos PDFs son transparentes)
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    // anotaciones de esa pagina
    const a = anotaciones?.[num] || anotaciones?.[String(num)] || {};
    (a.highlights || []).forEach((hl) => {
      ctx.save(); ctx.globalAlpha = 0.32; ctx.globalCompositeOperation = "multiply"; ctx.fillStyle = hl.color;
      (hl.rects || []).forEach((r) => ctx.fillRect(r.x * canvas.width, r.y * canvas.height, r.w * canvas.width, r.h * canvas.height));
      ctx.restore();
    });
    (a.strokes || []).forEach((t) => pintarTrazo(ctx, t, canvas.width, canvas.height));
    (a.notes || []).forEach((n) => pintarNota(ctx, n, canvas.width, canvas.height));

    const orient = vp.width > vp.height ? "l" : "p";
    const wPt = vp.width / ESCALA, hPt = vp.height / ESCALA;
    if (!pdf) pdf = new jsPDF({ unit: "pt", format: [wPt, hPt], orientation: orient });
    else pdf.addPage([wPt, hPt], orient);
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, wPt, hPt);
  }

  if (!pdf) pdf = new jsPDF({ unit: "pt", format: "a4" });

  // --- Paginas de la pizarra (acepta formato nuevo multipagina y el viejo de una sola) ---
  let hojas = [];
  if (Array.isArray(pizarra) && pizarra.length) {
    hojas = (pizarra[0] && !Array.isArray(pizarra[0]) && pizarra[0].points) ? [pizarra] : pizarra;
  }
  hojas.filter((h) => Array.isArray(h) && h.length).forEach((hoja) => {
    const W = 1400, H = 1000;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    c.fillStyle = "#FCF8EF"; c.fillRect(0, 0, W, H);
    c.strokeStyle = "#DCD3C0"; c.lineWidth = 1;
    for (let y = 32; y < H; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    hoja.forEach((t) => pintarTrazo(c, t, W, H));
    pdf.addPage([W / 2, H / 2], "l");
    pdf.addImage(cv.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, W / 2, H / 2);
  });

  // --- Pagina del cuaderno (texto) ---
  const texto = (cuaderno || "").trim();
  if (texto) {
    pdf.addPage("a4", "p");
    const m = 50;
    const anchoUtil = pdf.internal.pageSize.getWidth() - m * 2;
    const altoPag = pdf.internal.pageSize.getHeight();
    pdf.setFontSize(16); pdf.text("Cuaderno de apuntes", m, m);
    pdf.setFontSize(11);
    const lineas = pdf.splitTextToSize(texto, anchoUtil);
    let y = m + 26;
    lineas.forEach((l) => {
      if (y > altoPag - m) { pdf.addPage("a4", "p"); y = m; }
      pdf.text(l, m, y);
      y += 16;
    });
  }

  const limpio = (titulo || "mis-apuntes").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase();
  pdf.save(`${limpio || "mis-apuntes"}.pdf`);
}
