// Guardado de aventuras en Supabase (con seguridad por filas).
// Las funciones ahora son ASINCRONAS (devuelven promesas).
import { supabase } from "./supabase";

// Elimina bytes nulos y caracteres de control que Postgres rechaza en JSON
function sanear(data) {
  try {
    const limpio = JSON.stringify(data)
      .replace(/\\u0000/g, "")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
    return JSON.parse(limpio);
  } catch {
    return data;
  }
}

export async function listarAventuras() {
  // "Mis aventuras" = SOLO las del usuario actual. La RLS está abierta (para que el
  // profesor pueda leer el progreso de sus alumnos en Seguimiento), así que filtramos
  // aquí por user_id; si no, se cuelan las aventuras de los alumnos (p.ej. las de demo).
  // getSession() lee la sesion local (sin llamada de red); getUser() iba al servidor y
  // ralentizaba la carga de "Mis aventuras".
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) return [];
  const { data, error } = await supabase
    .from("aventuras")
    .select("*")
    .eq("user_id", user.id)
    .order("creada", { ascending: false });
  if (error) { console.error(error); return []; }
  return data || [];
}

export async function obtenerAventura(id) {
  const { data, error } = await supabase
    .from("aventuras").select("*").eq("id", id).single();
  if (error) { console.error(error); return null; }
  return data;
}

export async function crearAventura({ data, tipo, titulo }) {
  // user_id lo rellena la BD sola (default auth.uid())
  const { data: fila, error } = await supabase
    .from("aventuras")
    .insert({ data: sanear(data), tipo, titulo })
    .select()
    .single();
  if (error) throw error;
  return fila;
}

export async function guardarProgreso(id, completadas) {
  const { error } = await supabase
    .from("aventuras").update({ progreso: completadas }).eq("id", id);
  if (error) console.error(error);
}

// Para la vista de profesor (editar el plan)
export async function guardarData(id, data) {
  const { error } = await supabase
    .from("aventuras").update({ data: sanear(data) }).eq("id", id);
  if (error) console.error(error);
}

export async function borrarAventura(id) {
  // Al borrar la aventura, quitamos del planificador solo las tareas PENDIENTES (hecha = false).
  // Las ya completadas se conservan: dan sensacion de logro verlas hechas en el calendario.
  await supabase.from("tareas").delete().eq("aventura_id", id).eq("hecha", false);
  // .select() devuelve las filas realmente borradas. Si es 0 y no hay error, es que
  // una politica RLS impidio el borrado (Supabase no lanza error, solo borra 0 filas).
  const { data, error } = await supabase.from("aventuras").delete().eq("id", id).select();
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error("No se borro nada (permisos). Revisa la politica DELETE de la tabla 'aventuras' en Supabase: debe permitir borrar donde user_id = auth.uid().");
  }
}
