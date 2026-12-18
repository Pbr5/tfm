// Entregas: el alumno sube un PDF con sus soluciones; el profesor las ve.
// Reutiliza el bucket "pdfs" (mismas firmas temporales que el resto de PDF).
import { supabase } from "./supabase";
import { subirPDF, urlFirmadaPDF } from "./pdfStorage";

export { urlFirmadaPDF };

// El alumno entrega un PDF de soluciones para una aventura asignada.
export async function entregarSolucion({ file, asignacionId, aventuraId }) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No hay sesión iniciada.");
  const ruta = await subirPDF(file, user.id);
  const { data, error } = await supabase
    .from("entregas")
    .insert({ asignacion_id: asignacionId, aventura_id: aventuraId || null, ruta, nombre: file.name })
    .select().single();
  if (error) throw error;
  return data;
}

// Entregas del alumno actual para una asignacion (RLS ya filtra por alumno).
export async function misEntregas(asignacionId) {
  if (!asignacionId) return [];
  const { data, error } = await supabase
    .from("entregas").select("*")
    .eq("asignacion_id", asignacionId)
    .order("creado", { ascending: false });
  if (error) { console.error("misEntregas:", error); return []; }
  return data || [];
}

// Para el profesor: todas las entregas de un conjunto de asignaciones (RLS permite las de sus clases).
export async function entregasDeAsignaciones(asignacionIds) {
  const ids = (asignacionIds || []).filter(Boolean);
  if (!ids.length) return [];
  const { data, error } = await supabase
    .from("entregas").select("*")
    .in("asignacion_id", ids)
    .order("creado", { ascending: false });
  if (error) { console.error("entregasDeAsignaciones:", error); return []; }
  return data || [];
}

export async function borrarEntrega(id) {
  const { error } = await supabase.from("entregas").delete().eq("id", id);
  if (error) throw error;
}
