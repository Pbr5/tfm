// Dado un conjunto de tareas con hora, calcula en qué "columna" va cada una
// para que las que se solapan aparezcan lado a lado (como Google Calendar).
// Devuelve un mapa id -> { col, columnas } donde col es su columna (0..n-1)
// y columnas es cuántas columnas hay en su grupo de solapamiento.

const aMin = (hhmm) => { if (!hhmm) return 0; const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

export function calcularColumnas(tareas) {
  const conRango = tareas
    .filter((t) => t.hora_inicio)
    .map((t) => ({
      id: t.id,
      ini: aMin(t.hora_inicio),
      fin: aMin(t.hora_fin) || aMin(t.hora_inicio) + 45,
    }))
    .sort((a, b) => a.ini - b.ini || a.fin - b.fin);

  const resultado = {};
  let grupo = [];
  let finGrupo = -1;

  const cerrarGrupo = () => {
    // asignar columnas dentro del grupo
    const cols = []; // cols[i] = fin de la última tarea en esa columna
    for (const t of grupo) {
      let col = 0;
      while (col < cols.length && cols[col] > t.ini) col++;
      cols[col] = t.fin;
      resultado[t.id] = { col };
    }
    const nCols = cols.length;
    for (const t of grupo) resultado[t.id].columnas = nCols;
    grupo = [];
  };

  for (const t of conRango) {
    if (grupo.length && t.ini >= finGrupo) cerrarGrupo();
    grupo.push(t);
    finGrupo = Math.max(finGrupo, t.fin);
  }
  if (grupo.length) cerrarGrupo();

  return resultado;
}

// Calcula, para cada tarea, hasta que minuto puede pintarse SIN invadir a la siguiente
// tarea de su misma columna. Asi los bloques cortos y pegados (repaso, descanso, sesion)
// nunca se solapan visualmente, aunque el alto minimo de pintado sea mayor que su duracion.
// Devuelve id -> finRender (en minutos).
export function finesSinSolape(tareas, cols = {}) {
  const MIN = 12; // minutos "logicos" de alto para que un bloque sea tocable
  const ev = (tareas || [])
    .filter((t) => t.hora_inicio)
    .map((t) => ({
      id: t.id,
      ini: aMin(t.hora_inicio),
      fin: aMin(t.hora_fin) || aMin(t.hora_inicio) + 45,
      col: (cols[t.id] || {}).col || 0,
    }))
    .sort((a, b) => a.ini - b.ini || a.fin - b.fin);

  const out = {};
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    // inicio de la siguiente tarea EN SU MISMA COLUMNA (si la hay)
    let sig = Infinity;
    for (let j = i + 1; j < ev.length; j++) {
      if (ev[j].col === e.col) { sig = ev[j].ini; break; }
    }
    // llega hasta su fin real (o un minimo), pero jamas mas alla del comienzo del siguiente
    out[e.id] = Math.min(Math.max(e.fin, e.ini + MIN), sig);
    if (out[e.id] <= e.ini) out[e.id] = e.ini + 1; // seguridad: nunca alto 0/negativo
  }
  return out;
}
