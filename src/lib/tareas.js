import { supabase } from "./supabase";

// --- CRUD de tareas del planificador ---
// Cada tarea: { id, titulo, nota, fecha, hora_inicio, hora_fin, hecha, prioridad,
//               color, subtareas:[{texto,hecha}], origen, aventura_id }

// Tareas del usuario (opcionalmente filtradas por rango de fechas)
export async function tareasDe({ desde, hasta } = {}) {
  let q = supabase.from("tareas").select("*").order("fecha", { ascending: true }).order("hora_inicio", { ascending: true });
  if (desde) q = q.gte("fecha", desde);
  if (hasta) q = q.lte("fecha", hasta);
  const { data, error } = await q;
  if (error) { console.error("tareasDe:", error); return []; }
  return data || [];
}

// Horas ya ocupadas (para no pisarlas al planificar un examen), como [{fecha, hora_inicio, hora_fin}].
// Excluye las tareas de la aventura indicada, para poder replanificarla sin chocar consigo misma.
export async function ocupadasPara({ desde, hasta, exceptoAventura = null } = {}) {
  const tareas = await tareasDe({ desde, hasta });
  return tareas
    .filter((t) => t.hora_inicio && t.hora_fin)
    .filter((t) => !(exceptoAventura && t.aventura_id === exceptoAventura))
    .map((t) => ({ fecha: t.fecha, hora_inicio: t.hora_inicio, hora_fin: t.hora_fin }));
}

export async function crearTarea(tarea) {
  const { data, error } = await supabase
    .from("tareas").insert(limpiar(tarea)).select().single();
  if (error) throw error;
  return data;
}

export async function actualizarTarea(id, campos) {
  const { data, error } = await supabase
    .from("tareas").update({ ...limpiar(campos), actualizada: new Date().toISOString() })
    .eq("id", id).select().single();
  if (error) throw error;
  return data;
}

export async function borrarTarea(id) {
  const { error } = await supabase.from("tareas").delete().eq("id", id);
  if (error) throw error;
}

// Marca/desmarca una tarea como hecha
export const marcarHecha = (id, hecha) => actualizarTarea(id, { hecha });

// Añade/quita/marca subtareas (checks)
export async function setSubtareas(id, subtareas) {
  return actualizarTarea(id, { subtareas });
}

// Solo enviamos a la BD las columnas que existen (evita errores)
function limpiar(t) {
  const permitido = ["titulo", "nota", "fecha", "hora_inicio", "hora_fin", "hecha",
    "prioridad", "color", "subtareas", "origen", "aventura_id"];
  const out = {};
  for (const k of permitido) if (t[k] !== undefined) out[k] = t[k];
  return out;
}

// Vuelca las misiones de un examen (ya colocadas en horas) como tareas del planificador.
// Evita duplicados: borra antes las tareas de esa misma aventura.
export async function volcarExamenAPlanificador(aventuraId, misionesColocadas) {
  // borrar las anteriores de esta aventura (por si se regenera)
  await supabase.from("tareas").delete().eq("aventura_id", aventuraId);
  const filas = misionesColocadas
    .filter((m) => m.fecha && m.hora_inicio)
    .map((m) => ({
      titulo: m.esDescanso ? "☕ Descanso" : m.esRepaso ? `🔄 ${m.titulo}` : `📖 ${m.titulo}`,
      nota: m.esDescanso ? "Respira, estira, bebe agua. El descanso ayuda a fijar lo estudiado." : (m.resumen || ""),
      fecha: m.fecha,
      hora_inicio: m.hora_inicio,
      hora_fin: m.hora_fin,
      color: m.esDescanso ? "cielo" : m.esRepaso ? "sage" : "lantern",
      hecha: m.esDescanso ? false : false,
      origen: m.esDescanso ? "descanso" : "examen",
      aventura_id: aventuraId,
    }));
  if (!filas.length) return [];
  const { data, error } = await supabase.from("tareas").insert(filas).select();
  if (error) throw error;
  return data || [];
}
