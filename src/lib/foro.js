import { supabase } from "./supabase";

// --- FORO DE DUDAS POR CLASE ---
// Resolvemos los nombres de autores aparte (sin depender de nombres de FK, mas robusto).

async function nombresPorId(ids) {
  const unicos = [...new Set(ids.filter(Boolean))];
  if (!unicos.length) return {};
  // Pedimos varias columnas posibles; Supabase ignora las que no existan si usamos '*'
  const { data, error } = await supabase.from("profiles").select("*").in("id", unicos);
  if (error) { console.error("nombresPorId:", error); return {}; }
  const mapa = {};
  for (const p of (data || [])) {
    const nombre = [p.nombre, p.apellidos].filter(Boolean).join(" ")
      || p.nombre || p.email || "Alumno";
    mapa[p.id] = { nombre, esProfesor: !!p.es_profesor };
  }
  return mapa;
}

export async function hilosDeClase(claseId, categoriaId = null) {
  let q = supabase.from("foro_hilos").select("*").eq("clase_id", claseId);
  if (categoriaId) q = q.eq("categoria_id", categoriaId);
  const { data, error } = await q.order("creado", { ascending: false });
  if (error) { console.error("hilosDeClase:", error); return []; }
  const nombres = await nombresPorId((data || []).map((h) => h.autor_id));
  return (data || []).map((h) => ({ ...h, autor: nombres[h.autor_id] || { nombre: "Alumno", esProfesor: false } }));
}

export async function crearHilo({ claseId, titulo, cuerpo, aventuraId, categoriaId, tema }) {
  const { data, error } = await supabase
    .from("foro_hilos")
    .insert({ clase_id: claseId, titulo, cuerpo: cuerpo || "", aventura_id: aventuraId || null, categoria_id: categoriaId || null, tema: tema || null })
    .select().single();
  if (error) throw error;
  return data;
}

export async function borrarHilo(id) {
  const { error } = await supabase.from("foro_hilos").delete().eq("id", id);
  if (error) throw error;
}

export async function marcarResuelto(id, resuelto) {
  const { error } = await supabase.from("foro_hilos").update({ resuelto }).eq("id", id);
  if (error) throw error;
}

export async function respuestasDeHilo(hiloId) {
  const { data, error } = await supabase
    .from("foro_respuestas").select("*").eq("hilo_id", hiloId)
    .order("es_oficial", { ascending: false }).order("creado", { ascending: true });
  if (error) { console.error("respuestasDeHilo:", error); return []; }
  const nombres = await nombresPorId((data || []).map((r) => r.autor_id));
  return (data || []).map((r) => ({ ...r, autor: nombres[r.autor_id] || { nombre: "Alumno", esProfesor: false } }));
}

export async function responder({ hiloId, cuerpo, esOficial }) {
  const { data, error } = await supabase
    .from("foro_respuestas")
    .insert({ hilo_id: hiloId, cuerpo, es_oficial: !!esOficial })
    .select().single();
  if (error) throw error;
  return data;
}

export async function borrarRespuesta(id) {
  const { error } = await supabase.from("foro_respuestas").delete().eq("id", id);
  if (error) throw error;
}


// --- CATEGORÍAS (estructura del foro, editable por el profesor) ---

export async function categoriasDeClase(claseId) {
  const { data, error } = await supabase
    .from("foro_categorias").select("*").eq("clase_id", claseId).order("orden", { ascending: true });
  if (error) { console.error("categoriasDeClase:", error); return []; }
  return data || [];
}

export async function crearCategoria(claseId, nombre, orden) {
  const { data, error } = await supabase
    .from("foro_categorias").insert({ clase_id: claseId, nombre, orden: orden ?? 0 }).select().single();
  if (error) throw error;
  return data;
}

export async function renombrarCategoria(id, nombre) {
  const { error } = await supabase.from("foro_categorias").update({ nombre }).eq("id", id);
  if (error) throw error;
}

export async function borrarCategoria(id) {
  const { error } = await supabase.from("foro_categorias").delete().eq("id", id);
  if (error) throw error;
}
