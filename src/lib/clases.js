import { supabase } from "./supabase";

// Genera un codigo de clase legible (evita caracteres confusos)
function generarCodigo() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  for (let i = 0; i < 6; i++) c += abc[Math.floor(Math.random() * abc.length)];
  return c;
}

// --- Clases (profesor) ---
export async function crearClase(nombre) {
  // El creador queda como titular de la clase (profesor_id).
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Debes iniciar sesion.");
  // reintenta si el codigo ya existe
  for (let i = 0; i < 5; i++) {
    const codigo = generarCodigo();
    const { data, error } = await supabase
      .from("clases").insert({ nombre, codigo, profesor_id: user.id }).select().single();
    if (!error) return data;
    if (error.code !== "23505") throw error; // 23505 = codigo duplicado
  }
  throw new Error("No se pudo generar un codigo unico, intentalo de nuevo.");
}

export async function misClases() {
  const { data, error } = await supabase
    .from("clases").select("*").order("creada", { ascending: false });
  if (error) { console.error(error); return []; }
  // Dedupe por id (evita keys repetidas en React si llegara alguna fila duplicada).
  const vistos = new Set();
  return (data || []).filter((c) => (vistos.has(c.id) ? false : (vistos.add(c.id), true)));
}

export async function obtenerClase(id) {
  const { data, error } = await supabase.from("clases").select("*").eq("id", id).maybeSingle();
  if (error) { console.error(error); return null; }
  return data;
}

// --- Unirse a una clase con el codigo ---
// Vale para alumno (entra como alumno) y para profesor (entra como COPROFESOR).
// Lo decide el rol en el servidor. Usa una funcion SECURITY DEFINER para poder
// encontrar la clase por codigo aunque todavia no seas miembro (con RLS estricta).
export async function unirseAClase(codigo) {
  const { data, error } = await supabase.rpc("unirse_a_clase", { _codigo: (codigo || "").trim() });
  if (error) throw new Error(error.message || "No se pudo unir a la clase.");
  const fila = Array.isArray(data) ? data[0] : data;
  if (!fila) throw new Error("No existe ninguna clase con ese codigo.");
  return fila; // { id, nombre }
}

export async function misClasesComoAlumno() {
  const { data, error } = await supabase
    .from("membresias").select("clase_id, clases(nombre, codigo)");
  if (error) { console.error(error); return []; }
  // Dedupe por clase_id: con RLS abierta un profesor ve todas las membresias de su clase
  // (una por alumno), lo que repetiria la clase. Nos quedamos con una fila por clase.
  const vistos = new Set();
  return (data || [])
    .filter((m) => (vistos.has(m.clase_id) ? false : (vistos.add(m.clase_id), true)))
    .map((m) => ({ id: m.clase_id, ...m.clases }));
}

// Alumnos de una clase (para el profesor) — en dos pasos para no depender de FKs
export async function alumnosDeClase(claseId) {
  const { data: membs, error } = await supabase
    .from("membresias").select("alumno_id").eq("clase_id", claseId);
  if (error) { console.error(error); return []; }
  // Dedupe: una membresia repetida (o sembrada dos veces) no debe duplicar al alumno,
  // porque genera keys repetidas en React y rompe el render de la lista.
  const ids = [...new Set((membs || []).map((m) => m.alumno_id).filter(Boolean))];
  if (!ids.length) return [];

  const { data: perfiles, error: e2 } = await supabase
    .from("profiles").select("id, email, nombre, apellidos").in("id", ids);
  if (e2) console.error(e2);

  const porId = Object.fromEntries((perfiles || []).map((p) => [p.id, p]));
  return ids.map((id) => {
    const p = porId[id] || {};
    const completo = [p.nombre, p.apellidos].filter(Boolean).join(" ");
    return { id, email: p.email || null, completo: completo || null };
  });
}

// --- Asignaciones ---
export async function asignarAventura(claseId, data, titulo) {
  const { data: fila, error } = await supabase
    .from("asignaciones").insert({ clase_id: claseId, data, titulo }).select().single();
  if (error) throw error;
  return fila;
}

export async function asignacionesDeClase(claseId) {
  const { data, error } = await supabase
    .from("asignaciones").select("*").eq("clase_id", claseId).order("creada", { ascending: false });
  if (error) { console.error(error); return []; }
  return data || [];
}

// Aventuras que le han asignado al alumno (de todas sus clases)
export async function misAsignaciones() {
  const { data, error } = await supabase
    .from("asignaciones")
    .select("*, clases(nombre)")
    .order("creada", { ascending: false });
  if (error) { console.error(error); return []; }
  return data || [];
}

// Editar una asignacion (el profesor retoca la aventura)
export async function actualizarAsignacion(id, data, titulo) {
  const { error } = await supabase
    .from("asignaciones").update({ data, titulo }).eq("id", id);
  if (error) throw error;
}

export async function borrarAsignacion(id) {
  // .select() nos devuelve las filas realmente borradas. Si es 0, es que una politica
  // RLS impidio el borrado (Supabase no lanza error en ese caso, solo borra 0 filas).
  const { data, error } = await supabase
    .from("asignaciones").delete().eq("id", id).select();
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error("No se pudo borrar (permisos). Revisa la politica DELETE de 'asignaciones' en Supabase.");
  }
  return data;
}

// SEGUIMIENTO: aventuras de los alumnos de una clase, con su progreso
export async function aventurasDeAlumnos(claseId) {
  const alumnos = await alumnosDeClase(claseId);
  if (!alumnos.length) return [];
  const ids = alumnos.map((a) => a.id);

  const { data, error } = await supabase
    .from("aventuras").select("*").in("user_id", ids).order("creada", { ascending: false });
  if (error) { console.error(error); return []; }

  const porAlumno = alumnos.map((al) => ({
    ...al,
    aventuras: (data || []).filter((av) => av.user_id === al.id),
  }));
  return porAlumno;
}

// El profesor edita la aventura de un alumno
export async function actualizarAventuraAlumno(id, data) {
  const { error } = await supabase.from("aventuras").update({ data }).eq("id", id);
  if (error) throw error;
}
