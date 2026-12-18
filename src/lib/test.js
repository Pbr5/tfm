// Cliente para el modo test de repaso (opción múltiple).
import { obtenerIA } from "./iaConfig";
const BACKEND = "http://localhost:3001";

// Construye el "material" para el test a partir de las misiones estudiadas:
// usa resúmenes y conceptos (no el PDF entero), para gastar pocos tokens.
export function materialDeMisiones(misiones) {
  const partes = [];
  for (const m of misiones) {
    if (m.esRepaso) continue;
    if (m.resumen) partes.push(m.resumen);
    for (const c of (m.conceptos || [])) {
      if (c.termino && c.explicacion) partes.push(`${c.termino}: ${c.explicacion}`);
    }
    for (const f of (m.flashcards || [])) {
      if (f.frente && f.reverso) partes.push(`${f.frente} ${f.reverso}`);
    }
  }
  return partes.join("\n");
}

export async function generarTest(material, numPreguntas = 8) {
  const r = await fetch(`${BACKEND}/test/generar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ material, numPreguntas, ia: obtenerIA() }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "No se pudo generar el test.");
  return data.preguntas;
}
