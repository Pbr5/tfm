import { supabase } from "./supabase";
import { CATALOGOS, itemDe } from "../temas";

// inventario: { tema:[...], companero:[...], accesorio:[...], marco:[...], mapa:[...] }
// equipado:   { tema, companero, accesorio, marco, mapa, titulo }

export const inventarioVacio = { tema: [], companero: [], accesorio: [], marco: [], mapa: [], guia: [] };

// Compatibilidad con el formato anterior (usaba "temas" y "companeros" en plural)
export function normalizarInventario(inv) {
  const base = { ...inventarioVacio };
  if (!inv) return base;
  Object.keys(base).forEach((k) => { if (Array.isArray(inv[k])) base[k] = [...inv[k]]; });
  if (Array.isArray(inv.temas)) base.tema = [...new Set([...base.tema, ...inv.temas])];
  if (Array.isArray(inv.companeros)) base.companero = [...new Set([...base.companero, ...inv.companeros])];
  return base;
}

// ¿Lo tiene? Los titulos no se compran: se desbloquean por nivel.
export function tieneItem(inventario, cat, id, nivel = 1) {
  const item = itemDe(cat, id);
  if (!item) return false;
  if (cat === "titulo") return (nivel || 1) >= (item.nivel || 1);
  if (item.gratis) return true;
  const inv = normalizarInventario(inventario);
  return (inv[cat] || []).includes(id);
}

export function precioDe(cat, id) {
  const item = itemDe(cat, id);
  return item?.gratis ? 0 : (item?.precio || 0);
}

export async function comprarItem(userId, progreso, cat, id) {
  if (cat === "titulo") return { ok: false, error: "Los titulos se ganan subiendo de nivel." };
  const precio = precioDe(cat, id);
  const inv = normalizarInventario(progreso?.inventario);

  if (tieneItem(inv, cat, id)) return { ok: false, error: "Ya lo tienes." };
  if ((progreso?.monedas || 0) < precio) return { ok: false, error: "No tienes gemas suficientes." };

  const nuevoInv = { ...inv, [cat]: [...(inv[cat] || []), id] };
  const monedas = (progreso.monedas || 0) - precio;

  const { data, error } = await supabase
    .from("progreso_jugador")
    .update({ monedas, inventario: nuevoInv, actualizado: new Date().toISOString() })
    .eq("user_id", userId).select().single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, progreso: data };
}

export async function equiparItem(userId, progreso, cat, id, nivel = 1) {
  if (!tieneItem(progreso?.inventario, cat, id, nivel)) {
    return { ok: false, error: cat === "titulo" ? "Aun no tienes nivel suficiente." : "Todavia no lo tienes." };
  }
  const equipado = { ...(progreso?.equipado || {}), [cat]: id };

  const { data, error } = await supabase
    .from("progreso_jugador")
    .update({ equipado, actualizado: new Date().toISOString() })
    .eq("user_id", userId).select().single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, progreso: data };
}

export const catalogoDe = (cat) => CATALOGOS[cat] || {};
