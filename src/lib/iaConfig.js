// Config de IA por usuario (BYOK = trae tu propia API key). Se guarda en el navegador.
const CLAVE = "estudio-rpg-ia";

export function obtenerIA() {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) || "null");
    return (v && v.proveedor && v.apiKey) ? v : null;
  } catch { return null; }
}
export function guardarIA(cfg) {
  try { localStorage.setItem(CLAVE, JSON.stringify(cfg || {})); } catch (e) {}
}
export function borrarIA() {
  try { localStorage.removeItem(CLAVE); } catch (e) {}
}
