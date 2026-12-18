import { supabase } from "./supabase";

// --- Economia ---
export const NIVEL_XP = 200;                       // XP por nivel del jugador
export const nivelDeXP = (xp) => Math.floor((xp || 0) / NIVEL_XP) + 1;
export const xpEnNivel = (xp) => (xp || 0) % NIVEL_XP;
export const monedasPorMision = (xp) => Math.max(2, Math.round((xp || 0) / 8));

// Carga el progreso del jugador; si no existe, crea la fila por defecto.
export async function cargarProgreso(userId) {
  const { data, error } = await supabase
    .from("progreso_jugador").select("*").eq("user_id", userId).maybeSingle();
  if (error) console.error(error);
  if (data) return data;

  const def = { user_id: userId, xp: 0, monedas: 0, racha: 0, ultimo_dia: null, logros: [], habilidades: {} };
  const { data: creada, error: e2 } = await supabase
    .from("progreso_jugador").insert(def).select().single();
  if (e2) console.error(e2);
  return creada || def;
}

export async function guardarProgresoJugador(userId, campos) {
  const { data, error } = await supabase
    .from("progreso_jugador")
    .update({ ...campos, actualizado: new Date().toISOString() })
    .eq("user_id", userId).select().single();
  if (error) console.error(error);
  return data;
}
