// Importar / exportar calendario en formato .ics (estandar, compatible con Google Calendar).

// Desdobla lineas plegadas (RFC 5545: las continuaciones empiezan por espacio o tab)
function desplegar(texto) {
  return (texto || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "");
}

const p2 = (n) => String(n).padStart(2, "0");
const fechaLocal = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const horaLocal = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
const DIAS_ICS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

// "YYYYMMDDTHHMMSS"(Z?) -> { d: Date, conHora }
function parseDT(val) {
  const m = (val || "").match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/);
  if (!m) return null;
  const [, Y, Mo, D, h, mi, , z] = m;
  if (!h) return { d: new Date(+Y, +Mo - 1, +D, 0, 0, 0), conHora: false };
  const d = z ? new Date(Date.UTC(+Y, +Mo - 1, +D, +h, +mi, 0)) : new Date(+Y, +Mo - 1, +D, +h, +mi, 0);
  return { d, conHora: true };
}

// Eventos CON HORA de un .ics: [{ titulo, fecha, hora_inicio, hora_fin }]. Expande recurrencias (WEEKLY/DAILY).
export function parsearICS(texto) {
  const t = desplegar(texto);
  const eventos = [];
  const CAP = new Date(); CAP.setDate(CAP.getDate() + 400); // tope para no expandir recurrencias infinitas (~13 meses)
  for (const b of t.split("BEGIN:VEVENT").slice(1)) {
    const cuerpo = b.split("END:VEVENT")[0];
    const g = (re) => { const m = cuerpo.match(re); return m ? m[1].trim() : ""; };
    const titulo = (g(/\nSUMMARY[^:\n]*:(.*)/i) || "Evento").replace(/\\,/g, ",").replace(/\\n/gi, " ").slice(0, 120);
    const ini = parseDT(g(/\nDTSTART[^:\n]*:(.*)/i));
    if (!ini || !ini.conHora) continue; // saltamos los de dia completo
    const finO = parseDT(g(/\nDTEND[^:\n]*:(.*)/i));
    const durMs = (finO && finO.conHora) ? Math.max(5 * 60000, finO.d - ini.d) : 60 * 60000;
    const push = (d) => {
      const fin = new Date(d.getTime() + durMs);
      eventos.push({ titulo, fecha: fechaLocal(d), hora_inicio: horaLocal(d), hora_fin: horaLocal(fin) });
    };

    const rrule = g(/\nRRULE[^:\n]*:(.*)/i);
    if (!rrule) { push(ini.d); continue; }

    // Recurrencia (subconjunto util: WEEKLY / DAILY con INTERVAL, UNTIL, COUNT, BYDAY)
    const kv = {}; rrule.split(";").forEach((p) => { const [k, v] = p.split("="); if (k) kv[k.toUpperCase()] = v; });
    const freq = (kv.FREQ || "").toUpperCase();
    const interval = Math.max(1, parseInt(kv.INTERVAL || "1", 10));
    const count = kv.COUNT ? parseInt(kv.COUNT, 10) : null;
    let until = null; if (kv.UNTIL) { const u = parseDT(kv.UNTIL); if (u) until = u.d; }
    const tope = (until && until < CAP) ? until : CAP;

    if (freq === "WEEKLY") {
      const dias = kv.BYDAY
        ? kv.BYDAY.split(",").map((x) => DIAS_ICS[(x.match(/[A-Z]{2}$/i) || [""])[0].toUpperCase()]).filter((x) => x != null)
        : [ini.d.getDay()];
      const base0 = new Date(ini.d); base0.setHours(0, 0, 0, 0);
      const cur = new Date(base0); let n = 0;
      while (cur <= tope) {
        const semanas = Math.floor((cur - base0) / (7 * 86400000));
        if (semanas % interval === 0 && dias.includes(cur.getDay())) {
          const d = new Date(cur); d.setHours(ini.d.getHours(), ini.d.getMinutes(), 0, 0);
          if (d >= ini.d) { if (count != null && n >= count) break; push(d); n++; }
        }
        cur.setDate(cur.getDate() + 1);
      }
    } else if (freq === "DAILY") {
      let n = 0;
      for (let i = 0; i < 1500; i += interval) {
        const d = new Date(ini.d); d.setDate(ini.d.getDate() + i);
        if (d > tope || (count != null && n >= count)) break;
        push(d); n++;
      }
    } else {
      push(ini.d); // MONTHLY/YEARLY u otros: solo la primera aparicion
    }
  }
  return eventos;
}

// Genera un .ics a partir de las tareas del planificador (las que tienen hora)
export function generarICS(tareas) {
  const d = new Date();
  const dtstamp = `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}00Z`;
  const fh = (fecha, hora) => `${fecha.replace(/-/g, "")}T${(hora || "00:00").replace(":", "")}00`;
  const esc = (s) => (s || "").replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Estudio RPG//ES", "CALSCALE:GREGORIAN"];
  let i = 0;
  for (const t of tareas || []) {
    if (!t.hora_inicio || !t.fecha) continue;
    L.push("BEGIN:VEVENT", `UID:erpg-${t.id || i++}@estudio-rpg`, `DTSTAMP:${dtstamp}`,
      `DTSTART:${fh(t.fecha, t.hora_inicio)}`, `DTEND:${fh(t.fecha, t.hora_fin || t.hora_inicio)}`,
      `SUMMARY:${esc(t.titulo || "Estudio")}`);
    if (t.nota) L.push(`DESCRIPTION:${esc(t.nota)}`);
    L.push("END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.join("\r\n");
}

// Descarga un texto como archivo .ics
export function descargarICS(texto, nombre = "estudio-rpg.ics") {
  const blob = new Blob([texto], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
