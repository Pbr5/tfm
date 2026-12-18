// Catalogo de logros. Cada condicion se evalua sobre las stats del jugador:
//   { xp, nivel, monedas, racha, habilidades:{bloom:n}, misionesTotales }
// (misionesTotales = suma de todas las habilidades practicadas)

export const LOGROS = [
  // --- Primeros pasos ---
  { id: "primer_paso", titulo: "Primer paso", desc: "Completa tu primera mision.",
    cond: (s) => s.misionesTotales >= 1 },
  { id: "calentando", titulo: "Calentando motores", desc: "Completa 5 misiones.",
    cond: (s) => s.misionesTotales >= 5 },
  { id: "explorador", titulo: "Explorador", desc: "Completa 10 misiones.",
    cond: (s) => s.misionesTotales >= 10 },
  { id: "aventurero", titulo: "Aventurero", desc: "Completa 25 misiones.",
    cond: (s) => s.misionesTotales >= 25 },
  { id: "maraton", titulo: "Maratoniano", desc: "Completa 50 misiones.",
    cond: (s) => s.misionesTotales >= 50 },
  { id: "centurion", titulo: "Centurion", desc: "Completa 100 misiones.",
    cond: (s) => s.misionesTotales >= 100 },

  // --- Rachas ---
  { id: "racha_3", titulo: "En racha", desc: "Estudia 3 dias seguidos.",
    cond: (s) => s.racha >= 3 },
  { id: "racha_7", titulo: "Imparable", desc: "Estudia 7 dias seguidos.",
    cond: (s) => s.racha >= 7 },
  { id: "racha_14", titulo: "Constancia de hierro", desc: "Estudia 14 dias seguidos.",
    cond: (s) => s.racha >= 14 },
  { id: "racha_30", titulo: "Habito forjado", desc: "Estudia 30 dias seguidos.",
    cond: (s) => s.racha >= 30 },

  // --- Nivel ---
  { id: "nivel_5", titulo: "Veterano", desc: "Alcanza el nivel 5.",
    cond: (s) => s.nivel >= 5 },
  { id: "nivel_10", titulo: "Experto", desc: "Alcanza el nivel 10.",
    cond: (s) => s.nivel >= 10 },
  { id: "nivel_20", titulo: "Maestro del grimorio", desc: "Alcanza el nivel 20.",
    cond: (s) => s.nivel >= 20 },

  // --- Gemas ---
  { id: "monedas_100", titulo: "Buscatesoros", desc: "Acumula 100 gemas.",
    cond: (s) => s.monedas >= 100 },
  { id: "monedas_500", titulo: "Pequeno tesoro", desc: "Acumula 500 gemas.",
    cond: (s) => s.monedas >= 500 },

  // --- Habilidades (Bloom) ---
  { id: "primer_bloom", titulo: "Aprendiendo a aprender", desc: "Practica 3 habilidades distintas.",
    cond: (s) => Object.values(s.habilidades || {}).filter((v) => v > 0).length >= 3 },
  { id: "mente_completa", titulo: "Mente completa", desc: "Practica las 6 habilidades.",
    cond: (s) => Object.values(s.habilidades || {}).filter((v) => v > 0).length >= 6 },
  { id: "especialista", titulo: "Especialista", desc: "Practica una misma habilidad 10 veces.",
    cond: (s) => Object.values(s.habilidades || {}).some((v) => v >= 10) },

  // --- XP ---
  { id: "xp_1000", titulo: "Sabiduria acumulada", desc: "Consigue 1000 XP en total.",
    cond: (s) => (s.xp || 0) >= 1000 },
  { id: "xp_5000", titulo: "Erudicion legendaria", desc: "Consigue 5000 XP en total.",
    cond: (s) => (s.xp || 0) >= 5000 },
];

export function evaluarLogros(stats, yaDesbloqueados) {
  const set = new Set(yaDesbloqueados || []);
  const nuevos = [];
  for (const l of LOGROS) {
    if (!set.has(l.id) && l.cond(stats)) nuevos.push(l.id);
  }
  return nuevos;
}
