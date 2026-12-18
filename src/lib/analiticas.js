import { supabase } from "./supabase";

// Registra un evento de analitica sin romper nunca la experiencia (si falla, se ignora).
// aventura: la aventura abierta (lleva id y data.asignacion_id).
// tipo: "pagina" | "pista" | "test" | "mision".
export async function registrarEvento(aventura, tipo, datos = {}) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) return;
    await supabase.from("analiticas_evento").insert({
      user_id: uid,
      aventura_id: aventura?.id || null,
      asignacion_id: aventura?.data?.asignacion_id || null,
      tipo,
      datos,
    });
  } catch (e) { /* la analitica nunca debe cortar al usuario */ }
}

// Trae alumnos (con nombre), asignaciones y eventos de una clase (para el panel del profesor).
export async function analiticasDeClase(claseId) {
  const { data: membs } = await supabase.from("membresias").select("alumno_id").eq("clase_id", claseId);
  const ids = (membs || []).map((m) => m.alumno_id);
  let alumnos = [];
  if (ids.length) {
    const { data } = await supabase.from("profiles").select("id, nombre, apellidos, email").in("id", ids);
    alumnos = data || [];
  }
  const { data: asigs } = await supabase.from("asignaciones").select("id, titulo, data").eq("clase_id", claseId);
  const asignIds = (asigs || []).map((a) => a.id);
  let eventos = [];
  if (asignIds.length) {
    const { data } = await supabase.from("analiticas_evento").select("*").in("asignacion_id", asignIds);
    eventos = data || [];
  }
  return { alumnos, asignaciones: asigs || [], eventos };
}
