// Extrae texto de PDFs en el navegador, con marcas de pagina [[PAGINA N]]
// para que la IA sepa de que pagina sale cada mision.
// Si el PDF es escaneado, hace OCR con Tesseract.js.
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const MIN_CHARS_POR_PAGINA = 40;

async function ocrDePagina(pagina, worker) {
  const escala = 2;
  const viewport = pagina.getViewport({ scale: escala });
  const canvas = document.createElement("canvas");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext("2d");
  await pagina.render({ canvasContext: ctx, viewport }).promise;
  const { data } = await worker.recognize(canvas);
  canvas.width = 0; canvas.height = 0;
  return data.text || "";
}

// Devuelve el texto con marcas [[PAGINA N]] al inicio de cada pagina
export async function extraerTextoPDF(file, onProgreso) {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

  // 1) PDF con texto
  const paginas = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const pagina = await pdf.getPage(i);
    const contenido = await pagina.getTextContent();
    paginas.push(contenido.items.map((it) => it.str).join(" "));
  }
  const textoPlano = paginas.join(" ").trim();
  const mediaChars = textoPlano.length / Math.max(pdf.numPages, 1);

  if (mediaChars >= MIN_CHARS_POR_PAGINA) {
    return paginas.map((t, i) => `[[PAGINA ${i + 1}]]\n${t}`).join("\n\n");
  }

  // 2) Escaneado -> OCR
  onProgreso?.("PDF escaneado: aplicando OCR (puede tardar)...");
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("spa+eng");
  try {
    const partes = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgreso?.(`OCR pagina ${i} de ${pdf.numPages}...`);
      const pagina = await pdf.getPage(i);
      partes.push(`[[PAGINA ${i + 1}]]\n` + (await ocrDePagina(pagina, worker)));
    }
    return partes.join("\n\n").trim();
  } finally {
    await worker.terminate();
  }
}

function limpiarTexto(t) {
  return (t || "")
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/\uFFFD/g, "");
}

// Extrae texto de varios PDF (o de un ZIP con PDFs dentro), con numeracion de paginas CONTINUA.
// Asi el sistema de "[[PAGINA N]]" sigue funcionando aunque haya varios documentos.
// Devuelve solo el texto (compatibilidad con llamadas antiguas).
export async function extraerTextoDeVarios(files, onProgreso) {
  const { texto } = await extraerConDocumentos(files, onProgreso);
  return texto;
}

// Version completa: devuelve el texto Y el mapa de que paginas globales corresponden a cada PDF,
// mas los propios ficheros (para poder subirlos todos). Esto permite que en un examen con varios
// temas, cada mision abra el PDF correcto segun su rango de paginas.
export async function extraerConDocumentos(files, onProgreso) {
  let lista = Array.from(files || []);
  if (lista.length === 1 && /\.zip$/i.test(lista[0].name)) {
    onProgreso?.("Abriendo el ZIP...");
    lista = await pdfsDeZip(lista[0], onProgreso);
  }

  const partes = [];
  const documentos = []; // { nombre, file, desde, hasta } en paginas GLOBALES
  let offset = 0;
  for (const f of lista) {
    onProgreso?.(`Leyendo ${f.name}...`);
    const texto = await extraerTextoPDF(f, onProgreso);
    let maxPag = 0;
    const renum = texto.replace(/\[\[PAGINA\s+(\d+)\]\]/g, (_m, n) => {
      const k = Number(n); if (k > maxPag) maxPag = k;
      return `[[PAGINA ${offset + k}]]`;
    });
    partes.push(`--- ${f.name} ---\n` + renum);
    documentos.push({ nombre: f.name, file: f, desde: offset + 1, hasta: offset + maxPag });
    offset += maxPag;
  }
  return { texto: limpiarTexto(partes.join("\n\n")), documentos };
}

// Descomprime un ZIP y devuelve los ficheros PDF que contenga (como File), ordenados por nombre.
async function pdfsDeZip(zipFile, onProgreso) {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(await zipFile.arrayBuffer());
  const nombres = Object.keys(zip.files)
    .filter((n) => /\.pdf$/i.test(n) && !zip.files[n].dir && !n.startsWith("__MACOSX"))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); // orden natural (tema1, tema2, tema10)
  if (!nombres.length) throw new Error("El ZIP no contiene ningun PDF.");
  const files = [];
  for (const n of nombres) {
    const blob = await zip.files[n].async("blob");
    const nombreCorto = n.split("/").pop();
    files.push(new File([blob], nombreCorto, { type: "application/pdf" }));
  }
  onProgreso?.(`ZIP con ${files.length} PDF`);
  return files;
}
