// Cliente para la ayuda con ejercicios. La IA da PISTAS (no soluciones) y revisa intentos.
import { obtenerIA } from "./iaConfig";
const BACKEND = "http://localhost:3001";

export async function pedirPista({ enunciado, pistasDadas = 0, teoria = "", foco = "" }) {
  const r = await fetch(`${BACKEND}/ejercicio/pista`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enunciado, pistasDadas, teoria, foco, ia: obtenerIA() }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "No se pudo pedir la pista.");
  return data; // { pista, siguiente_paso_sugerido, aviso }
}

