// Detecta, SIN gastar IA, que documentos de un ZIP / varios PDF son EJERCICIOS y cuales TEORIA.
// Replica el criterio del backend (inicioDeProblema + "al menos 2 problemas numerados = ejercicios").
// Como despues hay un paso donde la usuaria confirma/corrige, basta con un buen primer intento.

// --- Reconstruye las paginas a partir de las marcas [[PAGINA N]] (igual que el backend) ---
function paginasDe(texto) {
  const re = /\[\[PAGINA\s+(\d+)\]\]/g;
  const marcas = [];
  let m;
  while ((m = re.exec(texto)) !== null) marcas.push({ num: Number(m[1]), ini: m.index, fin: re.lastIndex });
  if (!marcas.length) return [{ num: 1, texto: (texto || "").trim() }];
  const pags = [];
  for (let i = 0; i < marcas.length; i++) {
    const desde = marcas[i].fin;
    const hasta = i + 1 < marcas.length ? marcas[i + 1].ini : texto.length;
    pags.push({ num: marcas[i].num, texto: texto.slice(desde, hasta).trim() });
  }
  return pags;
}

// --- ¿esta linea ARRANCA un problema? (mismos patrones que inicioDeProblema del backend) ---
function empiezaProblema(linea) {
  const l = (linea || "").trim();
  if (!l) return false;
  if (/^(?:problema|ejercicio|cuesti[oó]n|pregunta|apartado)\s*(?:n[.º°]?\s*)?\d{1,3}\b/i.test(l)) return true;
  if (/^[PEC]\s*\d{1,3}[.)\-\s]/i.test(l)) return true;
  if (/^\d{1,3}[.)]\s+(considere|sea|calcule|determine|dado|dada|se\s+pide|dise[ñn]e|obtenga|un\b|una\b|el\b|la\b|para\b|halle|encuentre|demuestre|estudie|analice|indique|razone|justifique|explique)/i.test(l)) return true;
  const mm = l.match(/^(\d{1,3})[.)]\s*$/); // numero suelto, con cautela
  if (mm) { const n = Number(mm[1]); if (n >= 1 && n <= 60) return true; }
  return false;
}

// Cuenta cuantas paginas de un bloque arrancan un problema (mira solo las primeras lineas)
function paginasConProblema(paginas) {
  let n = 0;
  for (const pg of paginas) {
    const lineas = (pg.texto || "").split(/\n/);
    for (let k = 0; k < Math.min(lineas.length, 6); k++) {
      if (empiezaProblema(lineas[k])) { n++; break; }
    }
  }
  return n;
}

// Clasifica cada documento como "ejercicios" o "teoria".
// documentos: [{ nombre, file, desde, hasta }] con rango de paginas GLOBAL.
// Devuelve [{ nombre, file, desde, hasta, tipo, nProblemas }].
export function clasificarDocumentos(texto, documentos) {
  const paginas = paginasDe(texto);
  return (documentos || []).map((d) => {
    const pagsDoc = paginas.filter((p) => p.num >= d.desde && p.num <= d.hasta);
    const n = paginasConProblema(pagsDoc);
    return { ...d, tipo: n >= 2 ? "ejercicios" : "teoria", nProblemas: n };
  });
}

// Devuelve el texto SOLO de las paginas cuyo numero cumple incluir(num).
// Conserva las marcas [[PAGINA N]] para que el backend siga numerando bien.
export function textoDePaginas(texto, incluir) {
  const re = /\[\[PAGINA\s+(\d+)\]\]/g;
  const marcas = [];
  let m;
  while ((m = re.exec(texto)) !== null) marcas.push({ num: Number(m[1]), ini: m.index });
  if (!marcas.length) return incluir(1) ? texto : "";
  const trozos = [];
  for (let i = 0; i < marcas.length; i++) {
    const fin = i + 1 < marcas.length ? marcas[i + 1].ini : texto.length;
    if (incluir(marcas[i].num)) trozos.push(texto.slice(marcas[i].ini, fin));
  }
  return trozos.join("\n\n");
}

// Test rapido "¿la pagina num cae en alguno de estos documentos?"
export function enRangos(num, rangos) {
  return rangos.some(([a, b]) => num >= a && num <= b);
}
