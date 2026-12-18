import { generarAventura } from "./generar";
import { subirPDF } from "./pdfStorage";
import { intercalarPorDia } from "./intercalar";
import { textoDePaginas, enRangos } from "./clasificar";

// Construye las misiones + PDFs de un examen a partir de documentos YA clasificados
// (teoria vs ejercicios), extraidos de un unico ZIP o de varios PDF.
// - clasificados: [{ nombre, file, desde, hasta, tipo }]  (tipo: "teoria" | "ejercicios")
// - texto: el texto GLOBAL con marcas [[PAGINA N]] (numeracion continua de todos los documentos)
// Devuelve { aventura, misiones, pdf, pdfs } SIN guardar en Supabase (cada pagina decide que hacer).
// No vuelca al planificador: eso lo decide quien llama (alumno) o no aplica (profesor).
export async function ensamblarExamen({ texto, clasificados, tiempo, fecha_examen, userId, onEstado = () => {} }) {
  const teoriaDocs = clasificados.filter((d) => d.tipo === "teoria");
  const ejercicioDocs = clasificados.filter((d) => d.tipo === "ejercicios");

  const rangosTeoria = teoriaDocs.map((d) => [d.desde, d.hasta]);
  const rangosEjer = ejercicioDocs.map((d) => [d.desde, d.hasta]);

  // Partimos el texto global en "solo teoria" y "solo ejercicios" (conservando [[PAGINA N]])
  const textoTeoria = textoDePaginas(texto, (n) => enRangos(n, rangosTeoria));
  const textoEjer = textoDePaginas(texto, (n) => enRangos(n, rangosEjer));

  // Subir TODOS los PDF con su rango de paginas global
  onEstado("Guardando los PDF...");
  const subir = async (docs) => {
    const out = [];
    for (const d of docs) {
      try {
        if (userId) out.push({ ruta: await subirPDF(d.file, userId), nombre: d.nombre, desde: d.desde, hasta: d.hasta });
      } catch (e) { console.warn("No se pudo subir un PDF:", e?.message); }
    }
    return out;
  };
  const pdfsTeoria = await subir(teoriaDocs);
  const pdfsEjer = await subir(ejercicioDocs);

  // --- Teoria: modo examen (reparte por dias con repaso) ---
  let aventura = {};
  let misiones = [];
  if (textoTeoria.trim().length > 30) {
    onEstado("La IA esta leyendo la teoria...");
    const res = await generarAventura(
      { texto: textoTeoria, tipo: "examen", tiempo: Number(tiempo), fecha_examen: fecha_examen || null },
      (m) => onEstado(m)
    );
    aventura = res.aventura || {};
    misiones = (res.misiones || []).map((m) => {
      const doc = pdfsTeoria.find((d) => m.pagina_inicio >= d.desde && m.pagina_inicio <= d.hasta);
      return doc ? { ...m, pdfRuta: doc.ruta, pdfOffset: doc.desde - 1, fuente: "teoria" } : { ...m, fuente: "teoria" };
    });
  }

  // --- Ejercicios: modo problemas, intercalados por dia con la teoria ---
  if (textoEjer.trim().length > 30) {
    onEstado("Preparando los ejercicios...");
    const resEj = await generarAventura(
      { texto: textoEjer, tipo: "problemas", tiempo: Number(tiempo), fecha_examen: null },
      (m) => onEstado(m)
    );
    const misEj = (resEj.misiones || []).map((m) => {
      const doc = pdfsEjer.find((d) => m.pagina_inicio >= d.desde && m.pagina_inicio <= d.hasta);
      return { ...m, fuente: "ejercicios", ...(doc ? { pdfRuta: doc.ruta, pdfOffset: doc.desde - 1 } : {}) };
    });
    misiones = intercalarPorDia(misiones, misEj);
  }

  const pdfs = [...pdfsTeoria, ...pdfsEjer];
  return { aventura, misiones, pdf: pdfs[0] || null, pdfs };
}
