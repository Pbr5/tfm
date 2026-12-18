// Llama al backend con progreso en vivo (parte 1 de 4, etc.)
import { obtenerIA } from "./iaConfig";
const BACKEND = "http://localhost:3001";

async function streamPost(ruta, body, onProgreso) {
  const r = await fetch(`${BACKEND}${ruta}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, ia: obtenerIA() }),
  });
  if (!r.ok || !r.body) throw new Error("No se pudo conectar con el backend.");

  const reader = r.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lineas = buffer.split("\n\n");
    buffer = lineas.pop() || "";
    for (const linea of lineas) {
      if (!linea.startsWith("data: ")) continue;
      const msg = JSON.parse(linea.slice(6));
      if (msg.tipo === "progreso") onProgreso?.(msg.mensaje, msg.paso, msg.total);
      else if (msg.tipo === "error") throw new Error(msg.error);
      else if (msg.tipo === "fin") return msg.resultado;
    }
  }
  throw new Error("La generacion se interrumpio.");
}

// Genera la aventura entera de una vez (compatibilidad)
export function generarAventura({ texto, tipo, tiempo, fecha_examen, ejerciciosElegidos = null }, onProgreso) {
  return streamPost("/generar-stream", { texto, tipo, tiempo, fecha_examen, ejerciciosElegidos }, onProgreso);
}

// Genera UNA tanda (por demanda). Devuelve { misiones, totalTandas, tanda, aventura? }
export function generarTanda({ texto, tipo, tiempo, fecha_examen, tanda, idOffset }, onProgreso) {
  return streamPost("/generar-tanda", { texto, tipo, tiempo, fecha_examen, tanda, idOffset }, onProgreso);
}

// Vacia la cache del backend
export async function limpiarCache() {
  const r = await fetch(`${BACKEND}/cache/limpiar`, { method: "POST" });
  if (!r.ok) throw new Error("No se pudo vaciar la cache.");
  return r.json();
}

// Coloca las misiones del examen en las franjas horarias elegidas
export async function planificarExamen({ misiones, fecha_inicio, fecha_examen, franjas, ocupadas = [], minutosDia = 0, diasSemana = [], franjasPorDia = null }) {
  const r = await fetch(`${BACKEND}/examen/planificar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ misiones, fecha_inicio, fecha_examen, franjas, ocupadas, minutosDia, diasSemana, franjasPorDia }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "No se pudo planificar el examen.");
  return data; // { colocadas, sobrantes, aviso }
}

// Marca como "extra" (opcional) las misiones de MENOR importancia que no caben en el tiempo del dia,
// y reconstruye los requisitos para que las extra NO bloqueen la progresion (cuelgan de la ultima core).
// Mantiene el orden original. minutosDia = presupuesto de estudio del dia (minutos).
export function marcarExtras(misiones, minutosDia) {
  const lista = misiones || [];
  if (!lista.length) return lista;
  if (!minutosDia || minutosDia <= 0) return lista.map((m) => ({ ...m, esExtra: false }));
  // ordenar por importancia (desc) y, a igualdad, por duracion (asc): primero lo esencial y corto
  const orden = lista
    .map((m, i) => ({ i, imp: Number(m.importancia) || 2, min: Math.max(5, Number(m.minutos_estimados) || 20) }))
    .sort((a, b) => (b.imp - a.imp) || (a.min - b.min));
  let acc = 0;
  const core = new Set();
  for (const o of orden) {
    if (core.size === 0 || acc + o.min <= minutosDia) { core.add(o.i); acc += o.min; }
  }
  // la cadena principal la forman las CORE; las extra requieren la ultima core previa (no bloquean a nadie)
  let ultimaCore = null;
  return lista.map((m, i) => {
    const esExtra = !core.has(i);
    const requiere = ultimaCore ? [ultimaCore] : [];
    if (!esExtra) ultimaCore = m.id;
    return { ...m, esExtra, requiere };
  });
}


// Detecta los ejercicios del PDF para que el profesor elija cuales mandar.
export async function detectarEjercicios(texto) {
  try {
    const r = await fetch(`${BACKEND}/ejercicios/detectar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texto }),
    });
    if (!r.ok) return [];
    const d = await r.json();
    return d.ejercicios || [];
  } catch { return []; }
}
