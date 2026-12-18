import { supabase } from "./supabase";

export async function misNotificaciones(limite = 20) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return [];
  const { data } = await supabase.from("notificaciones").select("*")
    .eq("user_id", session.user.id).order("creado", { ascending: false }).limit(limite);
  return data || [];
}

export async function contarNoLeidas() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return 0;
  const { count } = await supabase.from("notificaciones")
    .select("id", { count: "exact", head: true })
    .eq("user_id", session.user.id).eq("leida", false);
  return count || 0;
}

export async function marcarLeida(id) {
  try { await supabase.from("notificaciones").update({ leida: true }).eq("id", id); } catch (e) {}
}

export async function marcarTodasLeidas() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return;
  try { await supabase.from("notificaciones").update({ leida: true }).eq("user_id", session.user.id).eq("leida", false); } catch (e) {}
}
