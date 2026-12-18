// Backend proxy multi-proveedor con enfoque POR PAGINAS:
// la IA NO reescribe el material. Decide QUE PAGINAS del PDF estudiar en cada sesion
// (agrupando por tema, saltando portadas/indices/autores/bibliografia) y, para cada grupo,
// da un RESUMEN de repaso + CONCEPTOS clave + FLASHCARDS. El alumno estudia el PDF real.

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import Groq from "groq-sdk";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { AsyncLocalStorage } from "node:async_hooks";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

dotenv.config();

// Version del contrato de datos. Al cambiarla, la cache vieja (con otro formato) se ignora
// automaticamente y todo se regenera con el formato nuevo.
const VERSION_CONTRATO = "v23-extra-teoria-real";

// Tamano de trozo (en caracteres) que mandamos a la IA en cada llamada.
// OJO: Groq gratis limita a ~6000 tokens/minuto en el modelo 8B, y ahi cuentan el texto que
// enviamos MAS el prompt MAS la respuesta. Con trozos de 9000 caracteres se pasaba y daba 413.
// 5000 caracteres (~1500 tokens) deja margen suficiente.
const TAMANO_TROZO = Number(process.env.TAMANO_TROZO) ||
  ((process.env.PROVEEDOR || "groq") === "groq" ? 5000 : 12000);

// --- CACHE: guarda las aventuras ya generadas para no gastar cuota repitiendo ---
const CACHE_DIR = path.join(process.cwd(), "cache");
await fs.mkdir(CACHE_DIR, { recursive: true }).catch(() => {});

function claveCache(texto, tipo, tiempo, fechaExamen) {
  const h = crypto.createHash("sha256");
  h.update(`${VERSION_CONTRATO}|${tipo}|${tiempo}|${fechaExamen}|${texto}`);
  return h.digest("hex").slice(0, 32);
}

async function leerCache(clave) {
  try {
    const raw = await fs.readFile(path.join(CACHE_DIR, `${clave}.json`), "utf8");
    return JSON.parse(raw);
  } catch { return null; }
}

async function guardarCache(clave, data) {
  try { await fs.writeFile(path.join(CACHE_DIR, `${clave}.json`), JSON.stringify(data), "utf8"); }
  catch (e) { console.warn("No se pudo cachear:", e.message); }
}

// --- REGULADOR DE CUOTA (tokens por minuto) ---
// Groq gratis limita a ~6000 tokens/minuto SUMANDO todas las llamadas. Si disparamos varias
// seguidas, las primeras fallan y se perderian paginas. Este regulador lleva la cuenta de lo
// gastado en los ultimos 60 segundos y espera lo justo antes de cada llamada.
const TPM_LIMITE = Number(process.env.TPM_LIMITE) || 5200; // margen bajo los 6000 reales (Groq)
// Regulador de ritmo por proveedor (tokens por minuto). Se puede subir/bajar en el .env.
// Van conservadores a proposito: es mejor ir "poco a poco" que chocar con el limite (429).
const TPM_POR_PROVEEDOR = {
  groq:    Number(process.env.TPM_GROQ)    || 5200,
  mistral: Number(process.env.TPM_MISTRAL) || 28000,
  gemini:  Number(process.env.TPM_GEMINI)  || 24000,
};
const limiteTPM = (prov) => TPM_POR_PROVEEDOR[prov] || TPM_LIMITE;
const gastos = []; // { t: timestamp, tokens }

const estimarTokens = (texto) => Math.ceil((texto || "").length / 3.3);

function gastadoUltimoMinuto() {
  const corte = Date.now() - 60000;
  while (gastos.length && gastos[0].t < corte) gastos.shift();
  return gastos.reduce((s, g) => s + g.tokens, 0);
}

async function esperarCuota(tokensNecesarios, limite, avisar) {
  const tope = limite || TPM_LIMITE;
  for (let intento = 0; intento < 40; intento++) {
    const usado = gastadoUltimoMinuto();
    // Si la ventana del minuto esta VACIA, enviamos aunque la llamada sea grande: no tiene sentido
    // esperar eternamente a algo que nunca "cabe". Si el proveedor nos limita, ya reintentamos con 429.
    if (usado === 0 || usado + tokensNecesarios <= tope) return;
    const libera = gastos.length ? (gastos[0].t + 60000) - Date.now() : 3000;
    const espera = Math.min(Math.max(libera + 500, 1000), 30000);
    avisar?.(Math.ceil(espera / 1000));
    console.log(`Cuota por minuto casi llena (${usado}/${tope}). Esperando ${Math.round(espera / 1000)}s...`);
    await new Promise((r) => setTimeout(r, espera));
  }
}

const apuntarGasto = (tokens) => gastos.push({ t: Date.now(), tokens });

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));
// Cada peticion puede traer su propia config de IA (proveedor/key/modelo del usuario).
const alsIA = new AsyncLocalStorage();
const iaActual = () => alsIA.getStore()?.ia || null;
app.use((req, _res, next) => alsIA.run({ ia: (req.body && req.body.ia) || null }, next));

const PROVEEDOR = process.env.PROVEEDOR || "groq"; // "groq" | "gemini" | "mistral"

const groq = process.env.GROQ_API_KEY ? new Groq({ apiKey: process.env.GROQ_API_KEY }) : null;
const gemini = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;

const MODELO_GROQ = process.env.GROQ_MODEL || "openai/gpt-oss-20b"; // llama-3.1-8b-instant deprecado por Groq (16 ago 2026)
const MODELO_GEMINI = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const MODELO_MISTRAL = process.env.MISTRAL_MODEL || "mistral-small-latest"; // gratis y de sobra para esto

// Espera y reintenta si el proveedor devuelve 429 (limite) o 503 (saturado)
async function conReintentos(fn, intentos = 6) {
  let ultimo;
  for (let i = 0; i < intentos; i++) {
    try { return await fn(); }
    catch (e) {
      ultimo = e;
      const msg = String(e?.message || e);
      const st = e?.status;
      // 413 = peticion demasiado grande: NO tiene sentido reintentar esperando
      const demasiadoGrande = st === 413 || msg.includes("413") || msg.includes("too large") || msg.includes("Request too large");
      if (demasiadoGrande) throw e;
      const temporal = st === 429 || st === 503 || st === 500 ||
        msg.includes("429") || msg.includes("503") || msg.includes("rate_limit") ||
        msg.includes("Too Many Requests") || msg.includes("high demand") || msg.includes("overloaded");
      if (!temporal || i === intentos - 1) throw e;
      const m = msg.match(/retry in ([\d.]+)s/i);
      // Esperas progresivas y largas: con documentos grandes y planes gratuitos, el limite se
      // resetea por minuto; conviene esperar lo suficiente para que la parte acabe entrando.
      const espera = Math.min(m ? Math.ceil(parseFloat(m[1]) * 1000) + 500 : (i + 1) * 6000, 45000);
      console.log(`Proveedor ocupado (${st || "?"}). Esperando ${Math.round(espera / 1000)}s y reintentando (${i + 1}/${intentos})...`);
      await new Promise((r) => setTimeout(r, espera));
    }
  }
  throw ultimo;
}

// --- Llamada unificada al LLM ---
async function llamarGemini(sistema, usuario, maxTokens) {
  const ia = iaActual();
  const key = (ia?.proveedor === "gemini" && ia.apiKey) ? ia.apiKey : process.env.GEMINI_API_KEY;
  let modelo = (ia?.proveedor === "gemini" && ia.modelo) ? ia.modelo : MODELO_GEMINI;
  if (/gemini-(2\.5|1\.5)-flash/.test(modelo)) modelo = "gemini-3.8-flash";
  if (!key) throw new Error("Falta la API key de Gemini");
  const cliente = (ia?.proveedor === "gemini" && ia.apiKey) ? new GoogleGenerativeAI(key) : gemini;
  if (!cliente) throw new Error("Falta la API key de Gemini");
  const model = cliente.getGenerativeModel({
    model: modelo,
    systemInstruction: sistema,
    generationConfig: { temperature: 0.4, maxOutputTokens: maxTokens, responseMimeType: "application/json" },
  });
  const r = await model.generateContent(usuario);
  return r.response.text();
}

async function llamarGroq(sistema, usuario, maxTokens) {
  const ia = iaActual();
  const key = (ia?.proveedor === "groq" && ia.apiKey) ? ia.apiKey : process.env.GROQ_API_KEY;
  const modelo = (ia?.proveedor === "groq" && ia.modelo) ? ia.modelo : MODELO_GROQ;
  if (!key) throw new Error("Falta la API key de Groq");
  const cliente = (ia?.proveedor === "groq" && ia.apiKey) ? new Groq({ apiKey: key }) : groq;
  if (!cliente) throw new Error("Falta la API key de Groq");
  const r = await cliente.chat.completions.create({
    model: modelo,
    temperature: 0.4,
    max_tokens: maxTokens,
    messages: [
      { role: "system", content: sistema },
      { role: "user", content: usuario },
      { role: "assistant", content: "{" },
    ],
  });
  let c = r.choices[0].message.content || "";
  if (!c.trimStart().startsWith("{")) c = "{" + c;
  return c;
}

// El plan gratis de Mistral permite 1 peticion/segundo. Reservamos hueco de forma segura
// aunque se disparen varias llamadas a la vez, para no chocar con el limite (429).
let siguienteMistral = 0;
async function turnoMistral() {
  const HUECO = 1500; // ms entre llamadas (por debajo de 1/seg, con margen)
  const ahora = Date.now();
  const cuando = Math.max(ahora, siguienteMistral);
  siguienteMistral = cuando + HUECO;
  const espera = cuando - ahora;
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
}

async function llamarMistral(sistema, usuario, maxTokens) {
  const ia = iaActual();
  const key = (ia?.proveedor === "mistral" && ia.apiKey) ? ia.apiKey : process.env.MISTRAL_API_KEY;
  const modelo = (ia?.proveedor === "mistral" && ia.modelo) ? ia.modelo : MODELO_MISTRAL;
  if (!key) throw new Error("Falta la API key de Mistral");
  await turnoMistral();
  const resp = await fetch("https://api.mistral.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: modelo,
      temperature: 0.4,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: sistema },
        { role: "user", content: usuario },
      ],
    }),
  });
  if (!resp.ok) {
    const txt = await resp.text().catch(() => "");
    const err = new Error(`Mistral ${resp.status}: ${txt.slice(0, 200)}`);
    err.status = resp.status;
    throw err;
  }
  const data = await resp.json();
  return data?.choices?.[0]?.message?.content || "";
}

// Elige la funcion segun el nombre del proveedor
function fnProveedor(nombre) {
  if (nombre === "mistral") return llamarMistral;
  if (nombre === "gemini") return llamarGemini;
  return llamarGroq;
}

async function llamarLLM(sistema, usuario, maxTokens = 3000, avisarEspera = null) {
  const iaU = iaActual();
  const coste = estimarTokens(sistema) + estimarTokens(usuario) + Math.min(maxTokens, 1200);

  if (iaU?.proveedor && iaU?.apiKey) {
    // El usuario trae su propia API key: usamos SOLO su proveedor, y lo vamos soltando
    // poco a poco segun su limite por minuto para no chocar con el 429.
    await esperarCuota(coste, limiteTPM(iaU.proveedor), avisarEspera);
    apuntarGasto(coste);
    return await conReintentos(() => fnProveedor(iaU.proveedor)(sistema, usuario, maxTokens));
  }
  const principal = fnProveedor(PROVEEDOR);
  // El alterno es el primer proveedor DISTINTO que tenga clave configurada
  const candidatos = ["mistral", "groq", "gemini"].filter((n) => n !== PROVEEDOR);
  const tieneClave = { mistral: !!process.env.MISTRAL_API_KEY, groq: !!process.env.GROQ_API_KEY, gemini: !!process.env.GEMINI_API_KEY };
  const nombreAlterno = candidatos.find((n) => tieneClave[n]) || candidatos[0];
  const alterno = fnProveedor(nombreAlterno);

  // Regulamos el ritmo por minuto para CUALQUIER proveedor (antes solo Groq).
  await esperarCuota(coste, limiteTPM(PROVEEDOR), avisarEspera); apuntarGasto(coste);
  try {
    return await conReintentos(() => principal(sistema, usuario, maxTokens));
  } catch (e) {
    const detalle = e?.error?.error?.message || e?.message || String(e);
    console.warn(`Fallo el proveedor principal (${PROVEEDOR}) [status ${e?.status || "?"}]: ${detalle}`);
    try {
      return await conReintentos(() => alterno(sistema, usuario, maxTokens), 3);
    } catch (e2) {
      const d2 = e2?.error?.error?.message || e2?.message || String(e2);
      console.warn(`Tambien fallo el alternativo [status ${e2?.status || "?"}]: ${d2}`);
      throw e; // devolvemos el error original, que es el mas informativo
    }
  }
}

// Intenta reparar un JSON truncado cerrando cadenas/llaves/corchetes abiertos.
function repararJSON(t) {
  let cad = false, esc = false, pilas = [];
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (cad) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') cad = false; continue; }
    if (c === '"') cad = true;
    else if (c === "{" || c === "[") pilas.push(c);
    else if (c === "}" || c === "]") pilas.pop();
  }
  let fix = t;
  if (cad) fix += '"';                     // cerrar cadena abierta
  // quitar una posible coma colgante al final
  fix = fix.replace(/,\s*$/, "");
  while (pilas.length) {                    // cerrar contenedores en orden inverso
    const abierto = pilas.pop();
    fix += abierto === "{" ? "}" : "]";
  }
  try { return JSON.parse(fix); } catch { return null; }
}

function extraerJSON(texto) {
  if (!texto) return null;
  let t = texto.replace(/```json/gi, "").replace(/```/g, "").trim();
  try { return JSON.parse(t); } catch {}
  for (let ini = t.indexOf("{"); ini !== -1; ini = t.indexOf("{", ini + 1)) {
    let prof = 0, cad = false, esc = false;
    for (let i = ini; i < t.length; i++) {
      const c = t[i];
      if (cad) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') cad = false; continue; }
      if (c === '"') cad = true;
      else if (c === "{") prof++;
      else if (c === "}") { prof--; if (prof === 0) {
        try { return JSON.parse(t.slice(ini, i + 1)); } catch {}
        break;
      } }
    }
  }
  // Ultimo recurso: reparar un JSON que se corto a la mitad
  return repararJSON(t.slice(t.indexOf("{")));
}

// --- Separa el texto en paginas usando las marcas [[PAGINA N]] que inserta el frontend ---
function paginasDe(texto) {
  const re = /\[\[PAGINA\s+(\d+)\]\]/g;
  const marcas = [];
  let m;
  while ((m = re.exec(texto)) !== null) marcas.push({ num: Number(m[1]), ini: m.index, fin: re.lastIndex });
  if (!marcas.length) return [{ num: 1, texto: texto.trim() }];
  const pags = [];
  for (let i = 0; i < marcas.length; i++) {
    const desde = marcas[i].fin;
    const hasta = i + 1 < marcas.length ? marcas[i + 1].ini : texto.length;
    pags.push({ num: marcas[i].num, texto: texto.slice(desde, hasta).trim() });
  }
  return pags;
}

// --- Agrupa paginas consecutivas en trozos de hasta `tamano` caracteres, SIN partir paginas.
// Cada trozo = { texto (con marcas [[PAGINA N]]), desde, hasta }. ---
function trozosDePaginas(paginas, tamano = TAMANO_TROZO) {
  const bloque = (p) => `[[PAGINA ${p.num}]]\n${p.texto}`;
  const trozos = [];
  let buf = [], len = 0;
  const cerrar = () => {
    if (!buf.length) return;
    trozos.push({
      texto: buf.map(bloque).join("\n\n"),
      desde: buf[0].num,
      hasta: buf[buf.length - 1].num,
    });
    buf = []; len = 0;
  };
  for (const p of paginas) {
    const add = p.texto.length + 20;
    if (len && len + add > tamano) cerrar();
    buf.push(p);
    len += add;
  }
  cerrar();
  if (!trozos.length) trozos.push({ texto: paginas.map(bloque).join("\n\n"), desde: paginas[0]?.num || 1, hasta: paginas[paginas.length - 1]?.num || 1 });
  return trozos;
}

const SISTEMA_MISIONES = `Eres un planificador de estudio. MUY IMPORTANTE: NO reescribes ni copias el
material. El alumno estudiara DIRECTAMENTE las paginas del PDF. Tu trabajo tiene dos partes:
(1) decidir que paginas merece la pena estudiar y agruparlas en sesiones por tema, y
(2) dar apoyo para DESPUES de leer cada grupo de paginas.

Recibes UNA PARTE del material. Cada pagina empieza con una marca [[PAGINA N]] que indica su numero
real en el PDF. Usa SIEMPRE esos numeros para "pagina_inicio" y "pagina_fin".

Devuelve EXCLUSIVAMENTE JSON con esta forma exacta:
{ "misiones": [ {
  "titulo": string,                 // el TEMA real de esas paginas (no "Parte 1")
  "pagina_inicio": number,          // primera pagina a estudiar (segun las marcas [[PAGINA N]])
  "pagina_fin": number,             // ultima pagina (>= pagina_inicio)
  "resumen": string,                // 3-6 frases de REPASO tras leer, CON TUS PALABRAS
  "conceptos": [ { "termino": string, "explicacion": string } ], // 2-5 conceptos, explicados de verdad
  "habilidad_bloom": "recordar"|"comprension"|"aplicacion"|"analisis"|"evaluacion"|"creacion",
  "xp": number,                     // entre 15 y 35
  "minutos_estimados": number,      // realista segun cuantas paginas (5-60)
  "importancia": 3|2|1,             // 3=imprescindible, 2=importante, 1=util pero secundario (extra opcional)
  "flashcards": [ { "frente": string, "reverso": string } ], // 3-6 preguntas de repaso, frases completas
  "enunciado": string   // SOLO en modo problemas: el enunciado literal del ejercicio. Vacio en los demas modos.
} ] }

REGLAS (respetalas):
- El TAMANO DE CADA SESION es lo mas importante para que funcione con TDAH. Cada mision debe ser un
  BLOQUE COHERENTE de un mismo tema, del tamano que se estudia comodo en unos 15-25 MINUTOS (el punto
  optimo de concentracion para TDAH). NADA de migajas de una pagina suelta, ni bloques gigantes.
- NO fragmentes de mas: agrupa paginas relacionadas para que cada sesion tenga sentido por si sola y
  deje una sensacion de "logro". Demasiadas sesiones pequenas abruman y rompen la concentracion.
- POCAS misiones pero con sentido: mejor 3-4 sesiones solidas que 15 de relleno. Como referencia, no
  pases de unas 5-6 sesiones por parte del material.
- SALTATE SOLO las paginas verdaderamente sin contenido de estudio: portada, indices/sumarios,
  paginas de "gracias"/despedida, creditos de autores, bibliografia. TODO LO DEMAS se estudia.
- IMPORTANTE - NO DEJES HUECOS: cubre TODAS las paginas con contenido, de la primera util a la
  ultima util, SIN saltarte tramos por el medio. Una pagina con tablas, diagramas o esquemas
  (aunque tenga poco texto) SI es contenido de estudio y debe entrar en alguna mision; descríbela
  con lo que se ve. NO descartes paginas solo porque tengan imagenes en vez de parrafos.
- Si dudas si una pagina intermedia es util, INCLUYELA. Es mucho peor saltarse materia que de mas.
- AGRUPA paginas por tema. Rangos tipicos de 2-5 paginas seguidas; un tema largo puede ocupar mas.
- Las misiones, EN CONJUNTO, deben abarcar el material entero sin dejar bloques de paginas fuera.
- "minutos_estimados": REALISTA y con MARGEN DE CORTESIA. El estudiante esta APRENDIENDO, no repasando:
  va mas despacio, para a pensar, toma notas. Calcula lo que tarda de verdad ENTENDER esas paginas
  (una pagina densa de texto tecnico son unos 6-10 minutos aprendiendo; una con figuras, algo menos)
  y anade un pequeno colchon. Normalmente entre 20 y 35 por sesion. No inventes numeros redondos por inercia.
- "importancia": marca CADA sesion con 3 (imprescindible: el nucleo sin lo cual no se entiende el resto),
  2 (importante) o 1 (util pero secundaria). Se sincero: no todo es imprescindible.
- AJUSTA lo IMPRESCINDIBLE E IMPORTANTE (importancia 3 y 2) al TIEMPO DISPONIBLE indicado: esas
  sesiones, sumadas, deberian acercarse a ese presupuesto sin pasarse mucho.
- NO DESCARTES material por falta de tiempo. Lo secundario NO lo dejes fuera: incluyelo como sesiones
  con "importancia": 1. La app decidira que entra en el dia y que queda como "extra opcional" para quien
  tenga tiempo. Asi se cubre TODO lo estudiable, ordenado por importancia.
- MUY IMPORTANTE: "importancia": 1 (extra opcional) es TEORIA REAL menos prioritaria para el tiempo
  disponible: ampliaciones, ejemplos secundarios, casos particulares, demostraciones opcionales,
  aplicaciones avanzadas. NUNCA marques como extra (ni como mision) portadas, indices, temarios,
  agradecimientos, bibliografia, paginas de titulo o diapositivas sin contenido estudiable: eso NO son
  misiones, se descarta. Se REALISTA con el tiempo: si algo es util pero no cabe en lo esencial, es un 1.
- VARIA "habilidad_bloom" segun lo que pide cada sesion; NO lo dejes casi todo en comprension/aplicacion:
  "recordar" para definiciones/datos a memorizar, "comprension" para explicaciones, "aplicacion" para
  calculos/procedimientos, "analisis" para comparar o descomponer, "evaluacion" para juzgar/criticar,
  "creacion" para disenar o proponer. Reparte de forma realista segun lo que pide cada parte del material.
- "resumen" y "conceptos": EXPLICA con tus palabras (como un repaso despues de leer), NO copies
  frases literales del PDF. El PDF ya lo tiene el alumno; tu aportas el apoyo.
- No incluyas las marcas [[PAGINA N]] dentro de los textos.
- Escribe todo en espanol.`;

const SISTEMA_ARCO = `Eres un narrador de aventuras de estudio. Devuelve EXCLUSIVAMENTE JSON:
{ "titulo": string, "arco_narrativo": { "llamada": string, "retorno": string } }
Breve, motivador, tono de aventura. En espanol.`;

// Reconoce el inicio de un problema en varias formas: "Problema 1", "Ejercicio 2:",
// "Cuestion 4", "P3.", "7. Considere...", o un numero suelto "3)".
function inicioDeProblema(linea) {
  const l = (linea || "").trim();
  if (!l) return null;
  let m = l.match(/^(?:problema|ejercicio|cuesti[oó]n|pregunta|apartado)\s*(?:n[.º°]?\s*)?(\d{1,3})\b/i);
  if (m) return Number(m[1]);
  m = l.match(/^([PEC])\s*(\d{1,3})[.)\-\s]/i);
  if (m) return Number(m[2]);
  m = l.match(/^(\d{1,3})[.)]\s+(considere|sea|calcule|determine|dado|dada|se\s+pide|dise[ñn]e|obtenga|un\b|una\b|el\b|la\b|para\b|halle|encuentre|demuestre|estudie|analice|indique|razone|justifique|explique)/i);
  if (m) return Number(m[1]);
  m = l.match(/^(\d{1,3})[.)]\s*$/);   // numero suelto (con cautela)
  if (m) { const n = Number(m[1]); if (n >= 1 && n <= 60) return n; }
  return null;
}

// Detecta donde empieza cada problema y agrupa sus paginas.
// Devuelve [{num, desde, hasta, texto}] o null si no hay problemas numerados claros.
function detectarProblemas(paginas) {
  const inicios = [];
  for (const pg of paginas) {
    const lineas = (pg.texto || "").split(/\n/);
    // solo miramos las primeras lineas de cada pagina (el numero suele ir arriba)
    for (let k = 0; k < Math.min(lineas.length, 6); k++) {
      const num = inicioDeProblema(lineas[k]);
      if (num != null) { inicios.push({ num, pag: pg.num }); break; }
    }
  }
  // quitar duplicados de pagina y exigir al menos 2 problemas para fiarnos
  const vistos = new Set();
  const limpios = inicios.filter((x) => (vistos.has(x.pag) ? false : vistos.add(x.pag)));
  if (limpios.length < 2) return null;

  const ultimaPag = Math.max(...paginas.map((p) => p.num));
  const bloques = [];
  for (let i = 0; i < limpios.length; i++) {
    const desde = limpios[i].pag;
    const hasta = i + 1 < limpios.length ? limpios[i + 1].pag - 1 : ultimaPag;
    const texto = paginas.filter((p) => p.num >= desde && p.num <= hasta)
      .map((p) => `[[PAGINA ${p.num}]]\n${p.texto}`).join("\n\n");
    bloques.push({ num: limpios[i].num, desde, hasta, texto });
  }
  return bloques;
}

// Plan B para modo problemas SIN numeracion: cada pagina con enunciado = un ejercicio.
function problemasPorPagina(paginas) {
  const utiles = paginas.filter((p) => (p.texto || "").trim().length > 60);
  if (!utiles.length) return null;
  return utiles.map((p, i) => ({
    num: i + 1, desde: p.num, hasta: p.num,
    texto: `[[PAGINA ${p.num}]]\n${p.texto}`,
  }));
}

const instrPorTipo = {
  plan: `Es un PLAN DE ESTUDIO general. Agrupa el material en sesiones tematicas para estudiar con calma.
Cubre TODO el material: lo esencial con importancia 3-2 y lo secundario con importancia 1 (sera "extra opcional").`,
  examen: `Es PREPARACION DE EXAMEN. Prioriza lo esencial de cara al examen y haz flashcards en forma de
pregunta de examen (preguntas que podrian caer). Los conceptos, los que mas se suelen preguntar.`,
  problemas: `El material son ENUNCIADOS DE EJERCICIOS (teoricos o numericos), NO teoria para estudiar.
- Crea UNA mision por cada ejercicio o por cada bloque pequeno de ejercicios muy afines.
- En "titulo" pon algo como "Ejercicio 3" o el tema del ejercicio.
- En "enunciado" copia el ENUNCIADO del ejercicio TAL CUAL aparece (es lo unico que puedes copiar literal),
  para que el estudiante lo tenga delante y la IA pueda ayudarle con pistas.
- "resumen": UNA frase corta de que trata el ejercicio (no lo resuelvas, no des el metodo entero).
- "conceptos": []  (vacio, en ejercicios no toca).
- "flashcards": []  (vacio).
- NO RESUELVAS el ejercicio. NO des la solucion ni el resultado.
- Usa habilidad_bloom "aplicacion".
- Es NORMAL que entre ejercicios haya paginas sueltas; no pasa nada por no cubrir todo seguido.
- "importancia": los ejercicios mas representativos del tema con 3-2; los muy repetitivos o muy avanzados con 1 (extra opcional).`,
};

// Normaliza una mision cruda de la IA al contrato de la app (con paginas, conceptos, etc.)
// Detecta tramos de paginas con contenido que quedaron SIN cubrir por ninguna mision.
// numPaginasTotal = total del PDF; primera/ultima cubiertas definen el rango util.
function huecosEntreMisiones(misiones) {
  const rangos = misiones
    .map((m) => [Number(m.pagina_inicio) || 0, Number(m.pagina_fin) || 0])
    .filter(([a, b]) => a > 0 && b >= a)
    .sort((x, y) => x[0] - y[0]);
  if (rangos.length < 2) return [];
  const huecos = [];
  for (let i = 1; i < rangos.length; i++) {
    const finPrevio = rangos[i - 1][1];
    const inicioActual = rangos[i][0];
    // hueco real si entre el fin de una y el inicio de la siguiente hay 2+ paginas saltadas
    if (inicioActual - finPrevio > 2) {
      huecos.push(`${finPrevio + 1}-${inicioActual - 1}`);
    }
  }
  return huecos;
}

// Devuelve pares [desde, hasta] de paginas CON CONTENIDO que ninguna mision cubrio.
// paginasConTexto = Set de numeros de pagina que tienen texto util.
function tramosSinCubrir(misiones, paginasConTexto) {
  const cubiertas = new Set();
  for (const m of misiones) {
    const a = Number(m.pagina_inicio) || 0, b = Number(m.pagina_fin) || 0;
    for (let p = a; p <= b; p++) cubiertas.add(p);
  }
  // paginas con contenido que quedaron fuera
  const fuera = [...paginasConTexto].filter((p) => !cubiertas.has(p)).sort((x, y) => x - y);
  // agrupar en tramos consecutivos
  const tramos = [];
  let ini = null, prev = null;
  for (const p of fuera) {
    if (ini === null) { ini = p; prev = p; }
    else if (p === prev + 1) prev = p;
    else { tramos.push([ini, prev]); ini = p; prev = p; }
  }
  if (ini !== null) tramos.push([ini, prev]);
  // solo tramos de 1+ paginas (todo cuenta)
  return tramos;
}

// ¿Merece la pena estudiar esta pagina? Descarta indices, portadas, agradecimientos, "gracias".
function paginaEstudiable(texto) {
  const t = (texto || "").trim();
  if (t.length < 60) return false;                    // demasiado poca cosa (portadas, "Gracias")
  const bajo = t.toLowerCase();
  // Indices/sumarios: empiezan por "indice"/"contenido"/"sumario" o "index"
  if (/^\s*\d*\s*(indice|índice|contenido|contenidos|sumario|index|tabla de contenidos)\b/i.test(t)) return false;
  // Portada / cierre
  if (/^\s*\d*\s*(gracias|thank you|questions|preguntas)\s*$/i.test(bajo)) return false;
  // Heuristica de indice: muchas lineas cortas sin puntuacion de frase (lista de titulos)
  const lineas = t.split(/\n/).map((l) => l.trim()).filter(Boolean);
  if (lineas.length >= 3) {
    const cortasSinPunto = lineas.filter((l) => l.length < 55 && !/[.:;]$/.test(l) && !/[.]/.test(l)).length;
    if (cortasSinPunto / lineas.length > 0.8) return false; // parece un listado de secciones
  }
  // ¿Tiene prosa? al menos una frase con verbo/longitud razonable
  const tieneProsa = lineas.some((l) => l.length > 60);
  return tieneProsa || t.length > 220;
}

// Genera misiones para los tramos que la IA se salto, usando el texto de esas paginas.
async function rellenarHuecos(misiones, paginas, tipo, enviar) {
  const conTexto = new Set(paginas.filter((p) => paginaEstudiable(p.texto)).map((p) => p.num));
  const tramos = tramosSinCubrir(misiones, conTexto);
  if (!tramos.length) return misiones;

  const textoDe = (desde, hasta) => paginas
    .filter((p) => p.num >= desde && p.num <= hasta)
    .map((p) => `[[PAGINA ${p.num}]]\n${p.texto}`).join("\n\n");

  const extra = [];
  for (const [desde, hasta] of tramos) {
    enviar?.("progreso", { mensaje: `Recuperando paginas saltadas ${desde}-${hasta}...` });
    const nPags = hasta - desde + 1;
    const minutosHueco = Math.min(Math.max(nPags * 6, 10), 30); // ~6 min/pagina, tope 30
    const usuario = `${instrPorTipo[tipo] || instrPorTipo.plan}

Crea 1 sesion de estudio que cubra EXACTAMENTE las paginas ${desde} a ${hasta} (pagina_inicio=${desde}, pagina_fin=${hasta}).
"minutos_estimados" debe ser REALISTA para ${nPags} pagina(s): en torno a ${minutosHueco} minutos.
Incluye resumen, conceptos y flashcards como siempre.

MATERIAL (paginas ${desde}-${hasta}):
${textoDe(desde, hasta)}`;
    try {
      const bruto = await llamarLLM(SISTEMA_MISIONES, usuario, 4000);
      const o = extraerJSON(bruto);
      const ms = o?.misiones?.length ? o.misiones : (o?.titulo ? [o] : []);
      for (const m of ms) {
        // forzar que el rango sea el del hueco (por si la IA lo cambia)
        m.pagina_inicio = desde; m.pagina_fin = hasta;
        extra.push(m);
      }
    } catch (e) {
      console.warn(`No se pudo rellenar ${desde}-${hasta}: ${e?.message || e}`);
    }
  }
  // combinar y reordenar por pagina
  return [...misiones, ...extra].sort((a, b) => (Number(a.pagina_inicio) || 0) - (Number(b.pagina_inicio) || 0));
}

// Coloca las misiones (con sus minutos_estimados) dentro de las franjas horarias indicadas,
// repartidas por dias hasta el examen. Devuelve para cada mision: dia, fecha, hora_inicio, hora_fin.
// franjas = [{ inicio:"09:00", fin:"11:00" }, ...] que se aplican a CADA dia disponible.
// Principio TDAH: dejamos ~20% de margen (no llenar la franja al 100%) y un descanso corto entre bloques.
function repartirEnFranjas(misiones, fechaInicio, fechaExamen, franjas, ocupadas = [], minutosDia = 0, diasSemana = [], franjasPorDia = null) {
  const MARGEN = 0.8;        // usamos solo el 80% de cada franja
  const DESCANSO = 10;       // min entre bloques
  const aMin = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  const aHHMM = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

  // Franjas disponibles por fecha. Con franjasPorDia cada día de la semana tiene las suyas
  // (un día sin franjas no está disponible). Sin él, modo antiguo: mismas franjas filtradas por diasSemana.
  const _fpd = (franjasPorDia && typeof franjasPorDia === "object") ? franjasPorDia : null;
  const franjasDeWd = (wd) => {
    if (_fpd) return Array.isArray(_fpd[wd]) ? _fpd[wd] : [];
    if (Array.isArray(diasSemana) && diasSemana.length && !diasSemana.includes(wd)) return [];
    return franjas || [];
  };
  const franjasDe = (fecha) => franjasDeWd(new Date(fecha + "T00:00:00").getDay());

  // dias disponibles (de inicio a examen, ambos incluidos)
  const dias = [];
  const d0 = new Date(fechaInicio + "T00:00:00");
  const dExam = new Date((fechaExamen || fechaInicio) + "T00:00:00");
  for (let d = new Date(d0); d <= dExam; d.setDate(d.getDate() + 1)) dias.push(new Date(d));
  if (!dias.length) dias.push(d0);
  // Quedarnos solo con los días que tengan franjas disponibles (cubre diasSemana y franjasPorDia).
  {
    const filtrados = dias.filter((d) => franjasDeWd(d.getDay()).length > 0);
    if (filtrados.length) { dias.length = 0; dias.push(...filtrados); }
  }

  const isoLocal = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

  const colocadas = [];
  const hoyISO = isoLocal(new Date());
  const ahoraMin = new Date().getHours() * 60 + new Date().getMinutes();

  // Horas YA ocupadas por otras tareas del planificador, por fecha, como intervalos [ini, fin] en minutos.
  const ocupadasPorFecha = {};
  for (const o of ocupadas || []) {
    if (!o || !o.fecha || !o.hora_inicio || !o.hora_fin) continue;
    (ocupadasPorFecha[o.fecha] = ocupadasPorFecha[o.fecha] || []).push([aMin(o.hora_inicio), aMin(o.hora_fin)]);
  }
  const ocupDe = (fecha) => (ocupadasPorFecha[fecha] || []).slice().sort((a, b) => a[0] - b[0]);

  // Primer inicio >= "desde" tal que [inicio, inicio+dur] no pisa ninguna ocupada y cabe antes de "fin".
  const huecoLibre = (desde, dur, fin, ocup) => {
    let c = desde, movido = true;
    while (movido) {
      movido = false;
      for (const [a, b] of ocup) {
        if (a < c + dur && b > c) { c = b; movido = true; break; } // solapa -> saltar tras la ocupada
      }
    }
    return c + dur <= fin ? c : null;
  };

  // Minutos LIBRES reales de una fecha (franjas menos lo ya pasado hoy menos lo ocupado), con MARGEN.
  const minutosLibres = (fecha) => {
    const ocup = ocupDe(fecha);
    let tot = 0;
    for (const fr of franjasDe(fecha)) {
      let cur = aMin(fr.inicio); const f = aMin(fr.fin);
      if (fecha === hoyISO) cur = Math.max(cur, ahoraMin + 15);
      let libre = 0;
      for (const [a, b] of ocup) {
        if (b <= cur) continue;
        if (a >= f) break;
        const oa = Math.max(a, cur);
        if (oa > cur) libre += oa - cur;
        cur = Math.max(cur, Math.min(b, f));
      }
      if (cur < f) libre += f - cur;
      tot += libre * MARGEN;
    }
    return tot;
  };

  // Las misiones de EXAMEN traen "dia" fijo; las de teoria/ejercicios NO -> se reparten en CASCADA por dias.
  const cascada = misiones.filter((m) => !m.dia);
  const porDia = {};
  for (const m of misiones) { if (m.dia) (porDia[m.dia] = porDia[m.dia] || []).push(m); }

  // Si hoy es el primer dia y ya no queda hueco util, empezar MANANA. Solo en examen: en cascada
  // aprovechamos lo que quede de hoy y seguimos manana, sin perder un dia entero.
  const UMBRAL_UTIL = 30;
  let arranqueManana = false;
  if (dias.length > 1 && cascada.length === 0 && isoLocal(dias[0]) === hoyISO && minutosLibres(hoyISO) < UMBRAL_UTIL) {
    dias.shift();
    arranqueManana = true;
  }

  // Cupo diario de estudio (para teoria/ejercicios: los minutos que quieres al dia). 0 = sin cupo (examen).
  const tope = minutosDia > 0 ? minutosDia : Infinity;

  // Colocamos dia por dia. Cada dia: primero sus misiones de examen (si las hay) y luego la cascada
  // (teoria/ejercicios), que va llenando dias sucesivos. Todo al primer hueco libre, sin pisar lo ocupado.
  for (let iDia = 0; iDia < dias.length; iDia++) {
    const fecha = isoLocal(dias[iDia]);
    const numDia = iDia + 1;
    const cola = [...(porDia[numDia] || [])];
    if (!cola.length && !cascada.length) continue;
    const ocup = ocupDe(fecha);
    let usadoDia = 0;

    const siguiente = () => (cola.length ? cola[0] : cascada[0]) || null;
    const consumir = () => { if (cola.length) cola.shift(); else cascada.shift(); };

    for (const fr of franjasDe(fecha)) {
      if (usadoDia >= tope) break;                      // ya cubierto el cupo del dia
      let cursor = aMin(fr.inicio);
      const fin = aMin(fr.fin);
      if (fecha === hoyISO) cursor = Math.max(cursor, ahoraMin + 15); // saltar lo ya pasado hoy
      const util = (fin - cursor) * MARGEN;
      let usado = 0;

      while (siguiente()) {
        const m = siguiente();
        const dur = Math.max(10, m.minutos_estimados || 20);
        if (usado + dur > util) break;                  // respiro: no llenar mas del 80% de la franja
        if (usadoDia + dur > tope) break;               // no pasar del cupo diario
        const ini = huecoLibre(cursor, dur, fin, ocup); // primer hueco libre
        if (ini == null) break;                         // esta franja ya no tiene hueco libre
        consumir();
        colocadas.push({ ...m, fecha, dia: numDia, hora_inicio: aHHMM(ini), hora_fin: aHHMM(ini + dur) });
        cursor = ini + dur; usado += dur; usadoDia += dur;
        // descanso justo despues, solo si cabe pegado y libre y aun queda algo
        if (siguiente()) {
          const iniD = huecoLibre(cursor, DESCANSO, fin, ocup);
          if (iniD === cursor) {
            colocadas.push({ esDescanso: true, titulo: "Descanso", fecha, dia: numDia,
              hora_inicio: aHHMM(iniD), hora_fin: aHHMM(iniD + DESCANSO), minutos_estimados: DESCANSO });
            cursor = iniD + DESCANSO;
          }
        }
      }
    }
    if (cola.length) porDia[numDia] = cola; else delete porDia[numDia];
    // la cascada sobrante continua al dia siguiente
  }
  const sobrantes = [...Object.values(porDia).flat(), ...cascada];
  return { colocadas, sobrantes, arranqueManana };
}

// Reparte las misiones de contenido entre los dias hasta el examen y, al final de cada dia
// (excepto el primero), inserta una mision LIGERA de repaso de TODO lo estudiado hasta entonces.
// Fundamento: practica distribuida + repaso acumulativo (Cepeda et al. 2006; Donoghue & Hattie 2021).
function planExamenConRepaso(crudas, dias) {
  if (dias <= 1) {
    return crudas.map((m, i) => ({ ...m, dia: 1 }));
  }
  // Repartir equilibrado entre TODOS los dias (no agrupar en los primeros).
  // Asignamos a cada mision un dia segun su posicion proporcional.
  const total = crudas.length;
  const diaDeMision = (i) => Math.min(dias, Math.floor((i * dias) / total) + 1);
  const salida = [];
  let repasoN = 0;

  for (let d = 1; d <= dias; d++) {
    // PRIMERO el repaso (a partir del dia 2): repasar lo de dias anteriores ANTES de lo nuevo.
    const vistasHastaAyer = salida.filter((m) => !m.esRepaso && m.dia < d);
    if (d > 1 && vistasHastaAyer.length) {
      const flashPrevias = [];
      for (const m of vistasHastaAyer) for (const f of (m.flashcards || [])) flashPrevias.push(f);
      const mezcladas = flashPrevias.sort(() => Math.random() - 0.5).slice(0, 6);
      const temas = vistasHastaAyer.map((m) => m.titulo).slice(0, 6);
      salida.push({
        titulo: `Repaso hasta el día ${d - 1}`,
        resumen: `Repaso rapido de lo estudiado hasta ahora: ${temas.join(", ")}.`,
        pagina_inicio: null, pagina_fin: null,
        conceptos: [], flashcards: mezcladas,
        habilidad_bloom: "recordar", xp: 15, minutos_estimados: 10,
        dia: d, esRepaso: true,
      });
    }
    // DESPUES el contenido nuevo del dia
    const nuevas = crudas
      .filter((_, i) => diaDeMision(i) === d)
      .map((m) => ({ ...m, dia: d, esRepaso: false }));
    salida.push(...nuevas);
  }
  return salida;
}

// Recorta las misiones para que no incluyan paginas basura (gracias, indices, portadas).
// Si una mision se queda SIN ninguna pagina estudiable, se descarta.
function filtrarPaginasBasura(misiones, paginas) {
  const mapa = new Map(paginas.map((p) => [p.num, p.texto]));
  const salida = [];
  for (const m of misiones) {
    // las de repaso o sin paginas (enunciados, etc.) pasan tal cual
    if (m.esRepaso || m.pagina_inicio == null) { salida.push(m); continue; }
    let ini = Number(m.pagina_inicio), fin = Number(m.pagina_fin) || ini;
    // recortar por delante y por detras mientras sean paginas no estudiables
    while (ini <= fin && !paginaEstudiable(mapa.get(ini))) ini++;
    while (fin >= ini && !paginaEstudiable(mapa.get(fin))) fin--;
    if (ini > fin) continue; // no queda nada util: fuera
    salida.push({ ...m, pagina_inicio: ini, pagina_fin: fin });
  }
  return salida;
}

function normalizarMision(m, id, requiereId, dia) {
  const ini = Math.max(1, Number(m.pagina_inicio) || 1);
  const fin = Math.max(ini, Number(m.pagina_fin) || ini);
  const limpiar = (s) => String(s || "").replace(/\[\[PAGINA[^\]]*\]\]/g, "").trim();
  return {
    id,
    titulo: limpiar(m.titulo) || "Sesion de estudio",
    resumen: limpiar(m.resumen),
    enunciado: limpiar(m.enunciado || ""),
    conceptos: Array.isArray(m.conceptos)
      ? m.conceptos
          .filter((c) => c && (c.termino || c.explicacion))
          .map((c) => ({ termino: limpiar(c.termino), explicacion: limpiar(c.explicacion) }))
          .slice(0, 8)
      : [],
    habilidad_bloom: m.habilidad_bloom || "comprension",
    xp: Math.min(Math.max(Number(m.xp) || 20, 15), 35),
    minutos_estimados: Math.min(Math.max(Number(m.minutos_estimados) || 15, 5), 60),
    importancia: Math.min(Math.max(Number(m.importancia) || 2, 1), 3),
    dia: dia || null, // los "dias" solo existen en modo examen; en plan/problemas queda null
    esRepaso: !!m.esRepaso,
    pagina_inicio: ini,
    pagina_fin: fin,
    flashcards: Array.isArray(m.flashcards)
      ? m.flashcards.filter((f) => f && (f.frente || f.reverso)).map((f) => ({ frente: limpiar(f.frente), reverso: limpiar(f.reverso) }))
      : [],
    requiere: requiereId ? [requiereId] : [],
  };
}

// Cuantas sesiones sugerir para un trozo: manda el TIEMPO disponible (sesiones de ~20 min),
// acotado por el contenido real que hay (no inventar sesiones donde no hay paginas).
function sugerenciaSesiones(trozo, minutosTrozo) {
  const nPags = Math.max(1, (trozo.hasta - trozo.desde) + 1);
  const porContenido = Math.max(Math.round(nPags / 3), 1);
  const porTiempo = Math.max(Math.round((minutosTrozo || 50) / 20), 1);
  return Math.min(porContenido, porTiempo, 3);
}

// Aventura de emergencia si TODOS los proveedores fallan (reparte el rango de paginas real)
function aventuraDemo(texto) {
  const pags = paginasDe(texto);
  const nums = pags.map((p) => p.num);
  const total = nums.length || 1;
  const tercio = Math.max(1, Math.ceil(total / 3));
  const grupos = [];
  for (let i = 0; i < nums.length; i += tercio) grupos.push(nums.slice(i, i + tercio));
  if (!grupos.length) grupos.push([1]);
  const blooms = ["recordar", "comprension", "aplicacion"];
  const misiones = grupos.slice(0, 3).map((g, i) => ({
    id: `m${i + 1}`,
    titulo: `Sesion ${i + 1}: paginas ${g[0]}-${g[g.length - 1]}`,
    resumen: "Estudia estas paginas de tu PDF y repasa las ideas principales.",
    conceptos: [],
    habilidad_bloom: blooms[i] || "comprension",
    xp: 20,
    minutos_estimados: 15,
    dia: 1,
    pagina_inicio: g[0],
    pagina_fin: g[g.length - 1],
    flashcards: [{ frente: "¿Que has aprendido en estas paginas?", reverso: "Repasa las ideas clave que acabas de leer." }],
    requiere: i === 0 ? [] : [`m${i}`],
  }));
  return {
    aventura: {
      titulo: "Aventura de estudio (modo sin conexion)",
      arco_narrativo: {
        llamada: "La IA no estaba disponible, asi que preparamos una version basica para que no te quedes sin estudiar.",
        retorno: "¡Buen trabajo! Cuando la IA vuelva, podras generar una aventura mas completa.",
      },
      tiempo_total_min: misiones.reduce((s, m) => s + m.minutos_estimados, 0),
      demo: true,
    },
    misiones,
  };
}

// Genera el arco narrativo (titulo + intro/cierre) a partir de los titulos de las misiones
async function generarArco(titulos) {
  let arco = { titulo: "Tu aventura de estudio", arco_narrativo: { llamada: "Comienza tu viaje.", retorno: "¡Aventura completada!" } };
  try {
    const bruto = await llamarLLM(SISTEMA_ARCO, `Crea el titulo y el arco de una aventura de estudio sobre estos temas:\n${titulos.map((t) => "- " + t).join("\n")}`, 600);
    const o = extraerJSON(bruto);
    if (o?.titulo) arco = { titulo: o.titulo, arco_narrativo: o.arco_narrativo || arco.arco_narrativo };
  } catch {}
  return arco;
}

app.get("/", (_req, res) => res.send(`Backend de Estudio RPG en marcha (proveedor: ${PROVEEDOR}).`));

// --- Genera misiones a partir de los trozos (comun a /generar y /generar-stream) ---
// Genera una mision por cada PROBLEMA detectado (modo problemas). Cada mision lleva el
// enunciado de todas las paginas de ese problema, sin resumen/conceptos/flashcards.
// La IA analiza los ejercicios detectados y elige los mas valiosos y DIVERSOS para preparar el examen,
// y estima el tiempo de forma realista (con margen de cortesia porque el estudiante esta APRENDIENDO).
// Red de seguridad: si la IA falla, se devuelven todos los bloques sin cambios.
const SISTEMA_SELECCION = `Eres un profesor que prepara a un alumno para un examen. Te doy una lista de
ejercicios (con su numero y un fragmento de su enunciado). Tu tarea:
1. ELIGE los ejercicios mas utiles para practicar de cara al examen, buscando VARIEDAD (que cubran
   distintos tipos de problema, no varios casi iguales). Si dos son muy parecidos, quedate con uno.
2. Para cada ejercicio elegido, estima "minutos" REALISTAS teniendo en cuenta que el alumno esta
   APRENDIENDO y va mas despacio: se generoso, anade margen de cortesia (piensa en voz alta cuanto
   tardaria alguien que aun no domina la materia, no un experto).
3. Manten el orden por numero.
Devuelve SOLO JSON: { "elegidos": [ { "num": number, "minutos": number, "motivo": "<breve: por que es util o que tipo cubre>" } ] }`;

async function seleccionarEjercicios(bloques, enviar) {
  // Si hay pocos, no merece la pena filtrar: los dejamos todos.
  if (bloques.length <= 3) return bloques;
  try {
    enviar?.("progreso", { mensaje: "La IA esta eligiendo los ejercicios mas utiles y variados..." });
    const lista = bloques.map((b) => {
      const frag = b.texto.replace(/\[\[PAGINA \d+\]\]/g, "").trim().slice(0, 300);
      return `Ejercicio ${b.num}: ${frag}`;
    }).join("\n\n");
    const bruto = await llamarLLM(SISTEMA_SELECCION, `Ejercicios disponibles:\n\n${lista}`, 1500);
    const o = extraerJSON(bruto);
    const elegidos = o?.elegidos;
    if (!Array.isArray(elegidos) || !elegidos.length) return bloques; // red de seguridad
    // Mapear la seleccion a los bloques reales, conservando el orden y aplicando los minutos de la IA
    const porNum = new Map(bloques.map((b) => [b.num, b]));
    const salida = [];
    for (const e of elegidos) {
      const b = porNum.get(e.num);
      if (b) salida.push({ ...b, minutosIA: Math.max(10, Number(e.minutos) || 20), motivo: e.motivo || "" });
    }
    return salida.length ? salida : bloques;
  } catch (e) {
    console.warn("seleccionarEjercicios fallo, uso todos:", e?.message || e);
    return bloques; // red de seguridad
  }
}

// Agrupa bloques de problemas en tandas de "porMision" (para que una mision tenga varios ejercicios).
function agruparProblemas(bloques, porMision = 3) {
  const grupos = [];
  for (let i = 0; i < bloques.length; i += porMision) {
    grupos.push(bloques.slice(i, i + porMision));
  }
  return grupos;
}

// Genera misiones donde CADA misión contiene VARIOS ejercicios (sesión más larga, menos fragmentación).
async function generarMisionesDeProblemasAgrupados(bloques, enviar, porMision = 3) {
  const grupos = agruparProblemas(bloques, porMision);
  const crudas = [];
  for (let i = 0; i < grupos.length; i++) {
    const grupo = grupos[i];
    const nums = grupo.map((b) => b.num).join(", ");
    const desde = grupo[0].desde, hasta = grupo[grupo.length - 1].hasta;
    enviar?.("progreso", { mensaje: `Preparando ejercicios ${nums} (paginas ${desde}-${hasta})...`, paso: i + 1, total: grupos.length });
    // Enunciados unidos, tal cual (sin resolver)
    const enunciados = grupo.map((b) => {
      const txt = b.texto.replace(/\[\[PAGINA \d+\]\]/g, "").trim();
      return `--- Ejercicio ${b.num} ---\n${txt}`;
    }).join("\n\n");
    // Tiempo: si la IA estimo minutos (con margen de cortesia), los sumamos; si no, ~18 min/ejercicio.
    const minEstimados = grupo.reduce((s2, b) => s2 + (b.minutosIA || 18), 0);
    const minutos = Math.min(75, minEstimados); // tope algo mayor porque el estudiante va mas despacio
    crudas.push({
      titulo: grupo.length > 1 ? `Ejercicios ${nums}` : `Ejercicio ${nums}`,
      enunciado: enunciados.slice(0, 4000),
      resumen: `Tanda de ${grupo.length} ejercicio(s) para practicar.`,
      pagina_inicio: desde, pagina_fin: hasta,
      habilidad_bloom: "aplicacion", xp: 25 * grupo.length, minutos_estimados: minutos,
      conceptos: [], flashcards: [], fuente: "ejercicios",
    });
  }
  return { crudas, fallidas: [] };
}

async function generarMisionesDeProblemas(bloques, enviar) {
  const crudas = [];
  for (let i = 0; i < bloques.length; i++) {
    const b = bloques[i];
    enviar?.("progreso", { mensaje: `Preparando el problema ${b.num} (paginas ${b.desde}-${b.hasta})...`, paso: i + 1, total: bloques.length });
    const usuario = `Este es UN problema de examen (numero ${b.num}), en las paginas ${b.desde} a ${b.hasta}.
Devuelve SOLO JSON con esta forma:
{ "titulo": "Problema ${b.num}", "enunciado": "<copia aqui el enunciado del problema TAL CUAL, sin resolverlo>",
  "resumen": "<una frase de que trata>", "pagina_inicio": ${b.desde}, "pagina_fin": ${b.hasta},
  "habilidad_bloom": "aplicacion", "xp": 30, "minutos_estimados": 25, "conceptos": [], "flashcards": [] }
NO resuelvas el problema. NO incluyas la solucion aunque aparezca en el material.

MATERIAL:
${b.texto}`;
    try {
      const bruto = await llamarLLM(SISTEMA_MISIONES, usuario, 2500);
      const o = extraerJSON(bruto);
      const m = o?.misiones?.[0] || (o?.titulo ? o : null);
      if (m) {
        m.pagina_inicio = b.desde; m.pagina_fin = b.hasta;   // forzar el rango correcto
        if (!m.enunciado) m.enunciado = b.texto.replace(/\[\[PAGINA \d+\]\]/g, "").trim().slice(0, 1500);
        crudas.push(m);
      } else {
        // respaldo: aunque falle la IA, creamos la mision con el enunciado en bruto
        crudas.push({
          titulo: `Problema ${b.num}`, enunciado: b.texto.replace(/\[\[PAGINA \d+\]\]/g, "").trim().slice(0, 1500),
          resumen: "", pagina_inicio: b.desde, pagina_fin: b.hasta,
          habilidad_bloom: "aplicacion", xp: 30, minutos_estimados: 25, conceptos: [], flashcards: [],
        });
      }
    } catch (e) {
      console.warn(`Problema ${b.num} fallo: ${e?.message || e}`);
      crudas.push({
        titulo: `Problema ${b.num}`, enunciado: b.texto.replace(/\[\[PAGINA \d+\]\]/g, "").trim().slice(0, 1500),
        resumen: "", pagina_inicio: b.desde, pagina_fin: b.hasta,
        habilidad_bloom: "aplicacion", xp: 30, minutos_estimados: 25, conceptos: [], flashcards: [],
      });
    }
  }
  return { crudas, fallidas: [] };
}

async function generarMisionesDeTrozos(trozos, tipo, enviar, tiempoTotal = 50) {
  const crudas = [];
  const fallidas = []; // rangos de paginas que no se pudieron planificar
  const minutosPorTrozo = Math.max(15, Math.round((Number(tiempoTotal) || 50) / trozos.length));
  for (let i = 0; i < trozos.length; i++) {
    enviar?.("progreso", { mensaje: `Planificando paginas ${trozos[i].desde}-${trozos[i].hasta} (${i + 1}/${trozos.length})...`, paso: i + 1, total: trozos.length + 1 });
    const sug = sugerenciaSesiones(trozos[i], minutosPorTrozo);
    const apretado = minutosPorTrozo < ((trozos[i].hasta - trozos[i].desde + 1) * 6);
    const usuario = `${instrPorTipo[tipo] || instrPorTipo.plan}

TIEMPO DISPONIBLE para esta parte: ${minutosPorTrozo} minutos en total.
Crea aproximadamente ${sug} sesion(es) cuya suma de "minutos_estimados" se acerque a esos ${minutosPorTrozo} minutos.
${apretado
  ? "AVISO: el tiempo es CORTO para todo este material. NO intentes cubrirlo entero. Selecciona SOLO lo mas importante (conceptos nucleo, metodo principal, resultados) y deja fuera el resto."
  : "Hay tiempo suficiente: cubre lo importante con calma, sin meter relleno."}

MATERIAL (paginas ${trozos[i].desde}-${trozos[i].hasta}):
${trozos[i].texto}`;
    try {
      const bruto = await llamarLLM(SISTEMA_MISIONES, usuario, 4000,
        (seg) => enviar?.("progreso", { mensaje: `Esperando ${seg}s por el limite gratuito de la IA...` }));
      const o = extraerJSON(bruto);
      if (o?.misiones?.length) crudas.push(...o.misiones);
    } catch (e) {
      const msg = String(e?.message || e);
      const demasiadoGrande = e?.status === 413 || msg.includes("413") || msg.includes("too large") ||
        msg.includes("Request too large") || msg.includes("tokens per minute") || msg.includes("TPM");

      if (demasiadoGrande) {
        // El trozo no cabe en el limite del proveedor: lo partimos por la mitad y reintentamos
        enviar?.("progreso", { mensaje: `La parte ${i + 1} era muy grande, la divido en dos...` });
        const mitad = Math.floor(trozos[i].texto.length / 2);
        const corte = trozos[i].texto.indexOf("\n", mitad);
        const punto = corte > 0 ? corte : mitad;
        const mitades = [trozos[i].texto.slice(0, punto), trozos[i].texto.slice(punto)];
        for (const parte of mitades) {
          if (!parte.trim()) continue;
          try {
            const u2 = `${instrPorTipo[tipo] || instrPorTipo.plan}

TIEMPO DISPONIBLE para esta parte: ${Math.round(minutosPorTrozo / 2)} minutos.
Crea 1 sesion de estudio con lo mas importante de estas paginas.

MATERIAL:
${parte}`;
            const b2 = await llamarLLM(SISTEMA_MISIONES, u2, 3000);
            const o2 = extraerJSON(b2);
            if (o2?.misiones?.length) crudas.push(...o2.misiones);
          } catch (e2) {
            console.warn(`  Sub-parte fallo: ${e2?.message || e2}`);
          }
          await new Promise((r) => setTimeout(r, 300));
        }
      } else {
        const det = e?.error?.error?.message || e?.message || e;
        console.warn(`Parte ${i + 1} (paginas ${trozos[i].desde}-${trozos[i].hasta}) fallo: ${det}`);
        fallidas.push(`${trozos[i].desde}-${trozos[i].hasta}`);
        enviar?.("progreso", { mensaje: `No pude planificar las paginas ${trozos[i].desde}-${trozos[i].hasta}, sigo con las demas...` });
      }
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return { crudas, fallidas };
}

app.post("/generar", async (req, res) => {
  try {
    const { texto, tipo = "plan", tiempo = 50, fecha_examen = null, forzar = false } = req.body || {};
    if (!texto || !texto.trim()) return res.status(400).json({ error: "Falta el texto del material." });

    const clave = claveCache(texto, tipo, tiempo, fecha_examen);
    if (!forzar) {
      const cacheada = await leerCache(clave);
      if (cacheada) { console.log("Aventura servida desde cache (0 llamadas a la IA)."); return res.json(cacheada); }
    }

    let dias = 1;
    if (tipo === "examen" && fecha_examen) {
      dias = Math.max(1, Math.min(Math.ceil((new Date(fecha_examen) - new Date()) / 86400000), 14));
    }

    const paginasFuente = paginasDe(texto);
    let crudas, fallidas;
    const bloquesProb = tipo === "problemas" ? (detectarProblemas(paginasFuente) || problemasPorPagina(paginasFuente)) : null;
    if (bloquesProb) {
      const seleccionados = await seleccionarEjercicios(bloquesProb, null);
      ({ crudas, fallidas } = await generarMisionesDeProblemasAgrupados(seleccionados, null, 3));
    } else {
      const trozos = trozosDePaginas(paginasFuente);
      ({ crudas, fallidas } = await generarMisionesDeTrozos(trozos, tipo, null, tiempo));
      if (tipo !== "problemas") crudas = await rellenarHuecos(crudas, paginasFuente, tipo, null);
    }

    if (!crudas.length) { console.warn("Todos los proveedores fallaron: aventura demo."); return res.json(aventuraDemo(texto)); }

    // Ordenar por pagina para que el plan siga el orden del PDF
    // Quitar paginas basura (gracias, indices, portadas) que la IA haya podido colar
    if (tipo !== "problemas") crudas = filtrarPaginasBasura(crudas, paginasFuente);
    crudas.sort((a, b) => (Number(a.pagina_inicio) || 0) - (Number(b.pagina_inicio) || 0));
    // Modo examen: reparte por dias con repaso ligero acumulativo
    const conDias = (tipo === "examen" && dias > 1) ? planExamenConRepaso(crudas, dias) : crudas;
    const misiones = conDias.map((m, i) =>
      normalizarMision(m, `m${i + 1}`, i === 0 ? null : `m${i}`, m.dia || null));

    const arco = await generarArco(misiones.map((m) => m.titulo));
    const resultado = {
      aventura: {
        titulo: arco.titulo, arco_narrativo: arco.arco_narrativo,
        tiempo_total_min: misiones.reduce((s, m) => s + m.minutos_estimados, 0),
        ...((() => {
          const huecos = huecosEntreMisiones(misiones);
          const todo = [...fallidas, ...huecos];
          return todo.length ? { paginas_no_cubiertas: todo } : {};
        })()),
      },
      misiones,
    };
    await guardarCache(clave, resultado);
    res.json(resultado);
  } catch (e) {
    console.error(e);
    const msg = e?.error?.error?.message || e?.message || String(e);
    res.status(500).json({ error: "No se pudo generar la aventura.", detalle: msg });
  }
});

// --- Endpoint con PROGRESO EN VIVO (Server-Sent Events) ---
// Devuelve los ejercicios detectados en el PDF (para que el PROFESOR elija cuales mandar).
app.post("/ejercicios/detectar", (req, res) => {
  try {
    const { texto } = req.body || {};
    if (!texto || !texto.trim()) return res.json({ ejercicios: [] });
    const paginas = paginasDe(texto);
    const bloques = detectarProblemas(paginas) || problemasPorPagina(paginas) || [];
    const ejercicios = bloques.map((b, i) => ({
      idx: i,
      num: b.num != null ? b.num : (i + 1),
      desde: b.desde, hasta: b.hasta,
      muestra: (b.texto || "").replace(/\[\[PAGINA \d+\]\]/g, "").replace(/\s+/g, " ").trim().slice(0, 180),
    }));
    res.json({ ejercicios });
  } catch (e) { res.status(500).json({ error: e?.message || "error", ejercicios: [] }); }
});

// Tope duro de minutos para la TEORIA del profesor (aventura de ~1h con el test):
// si la IA se pasa del tope, deja fuera lo menos importante (importancia 1, luego 2),
// conservando lo esencial. Mantiene el orden original.
function recortarAMinutos(misiones, tope, enviar) {
  if (!tope || tope <= 0 || !Array.isArray(misiones)) return misiones;
  const min = (m) => Number(m.minutos_estimados) || 0;
  const total = misiones.reduce((s, m) => s + min(m), 0);
  if (total <= tope * 1.15) return misiones; // margen del 15%
  const orden = misiones.map((m, i) => ({ m, i }));
  orden.sort((a, b) => (Number(b.m.importancia) || 2) - (Number(a.m.importancia) || 2));
  const conserva = new Set();
  let acc = 0;
  for (const { m, i } of orden) {
    if (acc + min(m) <= tope || conserva.size === 0) { conserva.add(i); acc += min(m); }
  }
  const recortadas = misiones.filter((_, i) => conserva.has(i));
  if (enviar && recortadas.length < misiones.length) {
    enviar("progreso", { mensaje: `Ajustado a ~${tope} min (aventura de ~1h con el test): fuera ${misiones.length - recortadas.length} parte(s) menos importante(s).` });
  }
  return recortadas;
}

app.post("/generar-stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  const enviar = (tipo, datos) => res.write(`data: ${JSON.stringify({ tipo, ...datos })}\n\n`);

  try {
    const { texto, tipo = "plan", tiempo = 50, fecha_examen = null, ejerciciosElegidos = null } = req.body || {};
    if (!texto || !texto.trim()) { enviar("error", { error: "Falta el texto." }); return res.end(); }

    const selClave = (Array.isArray(ejerciciosElegidos) && ejerciciosElegidos.length) ? ":" + ejerciciosElegidos.join(",") : "";
    const clave = claveCache(texto, tipo + selClave, tiempo, fecha_examen);
    const cacheada = await leerCache(clave);
    if (cacheada) { enviar("progreso", { mensaje: "Aventura recuperada de la cache" }); enviar("fin", { resultado: cacheada }); return res.end(); }

    let dias = 1;
    if (tipo === "examen" && fecha_examen) {
      dias = Math.max(1, Math.min(Math.ceil((new Date(fecha_examen) - new Date()) / 86400000), 14));
    }

    const paginasFuente = paginasDe(texto);
    // Aviso si el material es muy grande (la capa gratuita puede no cubrirlo todo)
    const numPaginas = paginasFuente.length;
    if (numPaginas > 120) {
      enviar("progreso", { mensaje: `Aviso: son ${numPaginas} paginas. Es mucho para la IA gratuita; puede tardar o no cubrir todo. Si falla, divide en menos temas.` });
    }
    let crudas, fallidas;
    const bloquesProb = tipo === "problemas" ? (detectarProblemas(paginasFuente) || problemasPorPagina(paginasFuente)) : null;
    if (bloquesProb) {
      enviar("progreso", { mensaje: `Detectados ${bloquesProb.length} ejercicios en el PDF` });
      const hayEleccion = Array.isArray(ejerciciosElegidos) && ejerciciosElegidos.length;
      const seleccionados = hayEleccion
        ? bloquesProb.filter((_, i) => ejerciciosElegidos.includes(i))
        : await seleccionarEjercicios(bloquesProb, enviar);
      if (seleccionados.length < bloquesProb.length) {
        enviar("progreso", { mensaje: `${hayEleccion ? "El profesor eligio" : "La IA eligio"} ${seleccionados.length} ejercicio(s) de ${bloquesProb.length}` });
      }
      ({ crudas, fallidas } = await generarMisionesDeProblemasAgrupados(seleccionados, enviar, 3));
    } else {
      const trozos = trozosDePaginas(paginasFuente);
      enviar("progreso", { mensaje: `Material dividido en ${trozos.length} parte(s)` });
      ({ crudas, fallidas } = await generarMisionesDeTrozos(trozos, tipo, enviar, tiempo));
      if (crudas.length && tipo !== "problemas") crudas = await rellenarHuecos(crudas, paginasFuente, tipo, enviar);
    }

    if (!crudas.length) {
      enviar("progreso", { mensaje: "La IA no esta disponible: creando una version basica..." });
      enviar("fin", { resultado: aventuraDemo(texto) });
      return res.end();
    }
    if (tipo !== "problemas") crudas = filtrarPaginasBasura(crudas, paginasFuente);
    crudas.sort((a, b) => (Number(a.pagina_inicio) || 0) - (Number(b.pagina_inicio) || 0));
    if (tipo === "plan") crudas = recortarAMinutos(crudas, tiempo, enviar);
    const conDias = (tipo === "examen" && dias > 1) ? planExamenConRepaso(crudas, dias) : crudas;
    const misiones = conDias.map((m, i) =>
      normalizarMision(m, `m${i + 1}`, i === 0 ? null : `m${i}`, m.dia || null));

    const totalPasos = (crudas?.length || 1) + 1;
    enviar("progreso", { mensaje: "Creando la narrativa de la aventura...", paso: totalPasos, total: totalPasos });
    const arco = await generarArco(misiones.map((m) => m.titulo));

    const resultado = {
      aventura: {
        titulo: arco.titulo, arco_narrativo: arco.arco_narrativo,
        tiempo_total_min: misiones.reduce((s, m) => s + m.minutos_estimados, 0),
        ...((() => {
          const huecos = huecosEntreMisiones(misiones);
          const todo = [...fallidas, ...huecos];
          return todo.length ? { paginas_no_cubiertas: todo } : {};
        })()),
      },
      misiones,
    };
    const huecosAviso = huecosEntreMisiones(misiones);
    const todoAviso = [...fallidas, ...huecosAviso];
    if (todoAviso.length) enviar("progreso", { mensaje: `Aviso: quedaron paginas sin cubrir (${todoAviso.join(", ")}). Puedes anadir misiones a mano en el editor.` });
    await guardarCache(clave, resultado);
    enviar("fin", { resultado });
    res.end();
  } catch (e) {
    console.error(e);
    enviar("error", { error: e?.message || "Error generando la aventura." });
    res.end();
  }
});

// --- Divide los trozos en TANDAS (para generar por partes bajo demanda) ---
function dividirEnTandas(trozos, tiempo) {
  const trozosPorTanda = Math.min(Math.max(Math.round(Number(tiempo) / 25), 1), 3);
  const tandas = [];
  for (let i = 0; i < trozos.length; i += trozosPorTanda) tandas.push(trozos.slice(i, i + trozosPorTanda));
  return tandas.length ? tandas : [trozos];
}

// --- Genera UNA tanda (bajo demanda) ---
app.post("/generar-tanda", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  const enviar = (tipo, datos) => res.write(`data: ${JSON.stringify({ tipo, ...datos })}\n\n`);

  try {
    const { texto, tipo = "plan", tiempo = 50, fecha_examen = null, tanda = 1, idOffset = 0 } = req.body || {};
    if (!texto || !texto.trim()) { enviar("error", { error: "Falta el texto." }); return res.end(); }

    const trozos = trozosDePaginas(paginasDe(texto));
    const tandas = dividirEnTandas(trozos, tiempo);
    const total = tandas.length;
    const idx = Math.min(Math.max(Number(tanda), 1), total) - 1;
    const estaTanda = tandas[idx]; // array de trozos { texto, desde, hasta }

    const clave = claveCache(texto, `${tipo}|tanda${idx}`, tiempo, fecha_examen);
    let cacheado = await leerCache(clave);

    let crudas, meta = null;
    if (cacheado) {
      enviar("progreso", { mensaje: `Tanda ${idx + 1} recuperada de cache` });
      crudas = cacheado.crudas; meta = cacheado.meta || null;
    } else {
      enviar("progreso", { mensaje: `Tanda ${idx + 1} de ${total}`, paso: 0, total: estaTanda.length });
      ({ crudas } = await generarMisionesDeTrozos(estaTanda, tipo, enviar, tiempo));
      if (!crudas.length) {
        const textoTanda = estaTanda.map((t) => t.texto).join("\n\n");
        crudas = aventuraDemo(textoTanda).misiones;
      }
      if (idx === 0) {
        const titulos = crudas.map((x) => x.titulo || "");
        const arco = await generarArco(titulos);
        meta = { titulo: arco.titulo, arco_narrativo: arco.arco_narrativo };
      }
      await guardarCache(clave, { crudas, meta });
    }

    const off = Number(idOffset) || 0;
    const misiones = crudas.map((m, i) =>
      normalizarMision(m, `m${off + i + 1}`, (off + i) === 0 ? null : `m${off + i}`, (tipo === "examen") ? idx + 1 : null)
    );

    const resultado = { misiones, totalTandas: total, tanda: idx + 1 };
    if (meta) resultado.aventura = { titulo: meta.titulo, arco_narrativo: meta.arco_narrativo, tiempo_total_min: misiones.reduce((s, x) => s + x.minutos_estimados, 0) };
    enviar("fin", { resultado });
    res.end();
  } catch (e) {
    console.error(e);
    enviar("error", { error: e?.message || "Error generando la tanda." });
    res.end();
  }
});

// --- Vaciar la cache desde la app ---
// --- AYUDA CON EJERCICIOS ---
// Filosofia: NUNCA dar la solucion. Pistas que hagan pensar. La IA puede fallar; se avisa
// siempre y se remite al profesor ante la duda.

const SISTEMA_PISTAS = `Eres un tutor socratico que ayuda a un estudiante a resolver un ejercicio
POR SI MISMO, apoyandote UNICAMENTE en el material de teoria que se te proporciona. Reglas ABSOLUTAS:
- NUNCA des la solucion ni el resultado final. Ni siquiera parcialmente calculado.
- BASATE SOLO en la TEORIA proporcionada. Si la teoria no cubre algo, dilo ("segun el material que
  tienes no puedo asegurarlo, preguntale a tu profesor") en vez de inventar. NO uses conocimiento externo.
- Cuando sea util, remite a la teoria: "repasa el apartado sobre X", "en la teoria se define Y como...".
- Da UNA sola pista por vez, la minima necesaria para desatascar. Empieza por lo mas general.
- Si te piden "la solucion", te niegas amablemente y ofreces otra pista.
- Haz preguntas que guien: "¿que dato del enunciado no has usado aun?", "¿que formula de la teoria relaciona X con Y?".
- Se breve y calido. Nada de parrafos largos.
Devuelve SOLO JSON: { "pista": string, "siguiente_paso_sugerido": string }`;

const SISTEMA_REVISION = `Eres un corrector que revisa el intento de un estudiante SIN darle la
solucion correcta si esta mal. Reglas:
- Di si el planteamiento/resultado parece correcto o no, y POR QUE, en terminos generales.
- Si esta mal, senala DONDE puede estar el error y da una pista para corregirlo, pero NO lo corrijas tu.
- Si esta bien, confirmalo y refuerza brevemente por que.
- Reconoce que puedes equivocarte.
Devuelve SOLO JSON: { "veredicto": "parece_correcto" | "revisa" | "no_seguro", "comentario": string, "pista": string }`;

const AVISO_IA = "Esto lo genera una IA y puede equivocarse. No lo tomes como solucion oficial ni como sustituto de las soluciones del profesor. Ante la duda, pregunta a tu profesor.";

// --- TEST DE REPASO (opcion multiple) ---
// Fundamento: practica de recuperacion / testing effect (Roediger & Karpicke; Donoghue & Hattie 2021).
// Genera preguntas a partir de los conceptos/resumenes ya estudiados (NO vuelve a leer el PDF entero).
const SISTEMA_TEST = `Eres un profesor que crea preguntas tipo test para que un estudiante REPASE
lo que ya ha estudiado. Reglas:
- Cada pregunta: opcion multiple con 4 opciones, SOLO UNA correcta.
- Preguntas claras, sin trucos rebuscados. Evalua comprension, no memoria literal.
- Basate UNICAMENTE en el material dado. No inventes datos que no aparezcan.
- Varia la dificultad. Incluye una breve explicacion de por que la correcta lo es.
Devuelve SOLO JSON: { "preguntas": [ { "pregunta": string, "opciones": [string,string,string,string], "correcta": number (0-3), "explicacion": string } ] }`;

app.post("/test/generar", async (req, res) => {
  try {
    const { material = "", numPreguntas = 8 } = req.body || {};
    if (!material.trim()) return res.status(400).json({ error: "No hay material para el test." });
    const n = Math.max(3, Math.min(Number(numPreguntas) || 8, 15));
    const usuario = `Crea ${n} preguntas tipo test para repasar este material ya estudiado:\n\n${material.slice(0, 10000)}`;
    const bruto = await llamarLLM(SISTEMA_TEST, usuario, 3000);
    const o = extraerJSON(bruto);
    const preguntas = (o?.preguntas || [])
      .filter((p) => p.pregunta && Array.isArray(p.opciones) && p.opciones.length === 4 && typeof p.correcta === "number")
      .slice(0, n);
    if (!preguntas.length) return res.status(500).json({ error: "La IA no devolvio preguntas validas. Intentalo de nuevo." });
    res.json({ preguntas });
  } catch (e) {
    res.status(500).json({ error: e?.message || "No se pudo generar el test." });
  }
});

app.post("/ejercicio/pista", async (req, res) => {
  try {
    const { enunciado = "", pistasDadas = 0, teoria = "", foco = "" } = req.body || {};
    if (!enunciado.trim()) return res.status(400).json({ error: "Falta el enunciado." });
    const bloqueTeoria = teoria.trim()
      ? `TEORIA DISPONIBLE (usa SOLO esto como referencia):\n${teoria.slice(0, 8000)}\n\n`
      : "NO se ha proporcionado teoria; da pistas generales de metodo sin inventar datos.\n\n";
    const bloqueFoco = foco && foco.trim()
      ? `IMPORTANTE: el estudiante quiere ayuda SOLO con "${foco.trim()}". Centra la pista unicamente en esa parte; ignora los demas ejercicios o apartados del enunciado.\n\n`
      : "";
    const usuario = `${bloqueTeoria}${bloqueFoco}EJERCICIO:\n${enunciado}\n\nYa se le han dado ${pistasDadas} pista(s). Da la SIGUIENTE pista (un poco mas concreta que la anterior, pero sin resolver), basandote en la teoria.`;
    const bruto = await llamarLLM(SISTEMA_PISTAS, usuario, 500);
    const o = extraerJSON(bruto) || { pista: bruto.slice(0, 300) };
    res.json({ ...o, aviso: AVISO_IA });
  } catch (e) {
    res.status(500).json({ error: e?.message || "No se pudo generar la pista.", aviso: AVISO_IA });
  }
});

app.post("/ejercicio/revisar", async (req, res) => {
  try {
    const { enunciado = "", respuesta = "" } = req.body || {};
    if (!enunciado.trim() || !respuesta.trim()) return res.status(400).json({ error: "Falta enunciado o respuesta." });
    const usuario = `EJERCICIO:\n${enunciado}\n\nINTENTO DEL ESTUDIANTE:\n${respuesta}\n\nRevisa si el planteamiento es correcto, sin darle la solucion si esta mal.`;
    const bruto = await llamarLLM(SISTEMA_REVISION, usuario, 600);
    const o = extraerJSON(bruto) || { veredicto: "no_seguro", comentario: bruto.slice(0, 300), pista: "" };
    res.json({ ...o, aviso: AVISO_IA });
  } catch (e) {
    res.status(500).json({ error: e?.message || "No se pudo revisar.", aviso: AVISO_IA });
  }
});

// Coloca misiones ya generadas en las franjas horarias que elija el estudiante.
// Body: { misiones, fecha_inicio, fecha_examen, franjas:[{inicio,fin}] }
app.post("/examen/planificar", (req, res) => {
  try {
    const { misiones = [], fecha_inicio, fecha_examen, franjas = [], ocupadas = [], minutosDia = 0, diasSemana = [], franjasPorDia = null } = req.body || {};
    if (!misiones.length) return res.status(400).json({ error: "No hay misiones que planificar." });
    const hayPorDia = franjasPorDia && typeof franjasPorDia === "object" && Object.values(franjasPorDia).some((a) => Array.isArray(a) && a.length);
    if (!franjas.length && !hayPorDia) return res.status(400).json({ error: "Indica al menos una franja horaria." });
    const inicio = fecha_inicio || new Date().toISOString().slice(0, 10);
    const { colocadas, sobrantes, arranqueManana } = repartirEnFranjas(misiones, inicio, fecha_examen, franjas, ocupadas || [], Number(minutosDia) || 0, Array.isArray(diasSemana) ? diasSemana : [], (franjasPorDia && typeof franjasPorDia === "object") ? franjasPorDia : null);
    const avisos = [];
    if (arranqueManana) avisos.push("Hoy ya quedaba poco tiempo, asi que tu plan empieza manana.");
    if (sobrantes.length) avisos.push("Algunas sesiones no cupieron antes del examen; amplia tus franjas horarias o reparte en mas dias.");
    res.json({ colocadas, sobrantes, arranqueManana, aviso: avisos.length ? avisos.join(" ") : null });
  } catch (e) {
    res.status(500).json({ error: e?.message || "No se pudo planificar." });
  }
});

app.post("/cache/limpiar", async (_req, res) => {
  try {
    const files = await fs.readdir(CACHE_DIR);
    const json = files.filter((f) => f.endsWith(".json"));
    await Promise.all(json.map((f) => fs.unlink(path.join(CACHE_DIR, f))));
    res.json({ ok: true, borrados: json.length });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Backend en http://localhost:${PORT} | proveedor: ${PROVEEDOR} | contrato: ${VERSION_CONTRATO}`));
