// Catalogo de TEMAS (paletas) y COMPANEROS de la app.
//
// Criterio (importante y deliberado): todo lo que afecta a la ACCESIBILIDAD es gratuito
// y esta disponible desde el primer momento. Solo se compran cosas puramente esteticas.
// Cobrar por accesibilidad seria injusto y, en una app pensada para TDAH, contradictorio.

export const TEMAS = {
  // ---------- GRATIS (incluye los de accesibilidad) ----------
  grimorio: {
    nombre: "Grimorio",
    descripcion: "El tema clasico: vino, morado y oro de candil.",
    gratis: true,
    colores: {
      twilight: "#1C1020", dusk: "#2A1730", horizon: "#47234E",
      trail: "#E6D2A8", trailDim: "#8A7C63",
      lantern: "#D9A441", goldSoft: "#E9C877",
      sage: "#6FB58C", slate: "#4A3A57",
      panel: "#291733", panelInk: "#1F1226",
      text: "#ECE1CF", textMuted: "#B3A2B0",
      goldLine: "rgba(217,164,65,0.30)",
    },
  },
  calma: {
    nombre: "Calma",
    descripcion: "Tonos apagados y poco contraste de color. Menos estimulacion visual.",
    gratis: true,
    accesibilidad: true,
    colores: {
      twilight: "#1B1D22", dusk: "#23262C", horizon: "#2E3239",
      trail: "#C9CBD1", trailDim: "#767A83",
      lantern: "#9BB0C4", goldSoft: "#B8C6D4",
      sage: "#8FB3A0", slate: "#3A3E46",
      panel: "#22252B", panelInk: "#1A1D22",
      text: "#DCDEE3", textMuted: "#9BA0A9",
      goldLine: "rgba(155,176,196,0.26)",
    },
  },
  contraste: {
    nombre: "Alto contraste",
    descripcion: "Maximo contraste entre texto y fondo. Util con baja vision.",
    gratis: true,
    accesibilidad: true,
    colores: {
      twilight: "#000000", dusk: "#0B0B0B", horizon: "#141414",
      trail: "#FFFFFF", trailDim: "#9A9A9A",
      lantern: "#FFD400", goldSoft: "#FFE866",
      sage: "#4DE38A", slate: "#333333",
      panel: "#0F0F0F", panelInk: "#000000",
      text: "#FFFFFF", textMuted: "#CFCFCF",
      goldLine: "rgba(255,212,0,0.55)",
    },
  },
  claro: {
    nombre: "Pergamino claro",
    descripcion: "Fondo claro y calido para quien prefiere leer sobre papel.",
    gratis: true,
    accesibilidad: true,
    colores: {
      twilight: "#F6EEDF", dusk: "#FBF5E9", horizon: "#EFE3CC",
      trail: "#8A6A2F", trailDim: "#B9A987",
      lantern: "#A9761B", goldSoft: "#8A5F12",
      sage: "#2F7A55", slate: "#D6C8AE",
      panel: "#FFFAF0", panelInk: "#F3EAD8",
      text: "#2A2118", textMuted: "#6B5F4E",
      goldLine: "rgba(138,95,18,0.30)",
    },
  },

  // ---------- COSMETICOS (se compran con gemas) ----------
  bosque: {
    nombre: "Bosque encantado",
    descripcion: "Verdes profundos y musgo iluminado.",
    precio: 120,
    colores: {
      twilight: "#0F1E17", dusk: "#162C21", horizon: "#1F4433",
      trail: "#CFE6D2", trailDim: "#6E8A75",
      lantern: "#8FD694", goldSoft: "#B7E8B9",
      sage: "#5FBEA0", slate: "#2C4438",
      panel: "#152A20", panelInk: "#0F1F18",
      text: "#E3F0E4", textMuted: "#9DB5A3",
      goldLine: "rgba(143,214,148,0.28)",
    },
  },
  oceano: {
    nombre: "Abismo",
    descripcion: "Azules de fondo marino y luz de medusa.",
    precio: 120,
    colores: {
      twilight: "#0B1626", dusk: "#12233A", horizon: "#1A3557",
      trail: "#CFE0F2", trailDim: "#6B819B",
      lantern: "#57C7E8", goldSoft: "#93DEF3",
      sage: "#5FD3B0", slate: "#28374C",
      panel: "#122238", panelInk: "#0C1828",
      text: "#E2ECF7", textMuted: "#9DAFC4",
      goldLine: "rgba(87,199,232,0.28)",
    },
  },
  atardecer: {
    nombre: "Atardecer",
    descripcion: "Naranjas calidos y violeta de anochecer.",
    precio: 150,
    colores: {
      twilight: "#221219", dusk: "#331A22", horizon: "#5A2733",
      trail: "#F5D9C4", trailDim: "#9C7A6C",
      lantern: "#F08B4C", goldSoft: "#F7B183",
      sage: "#D9736F", slate: "#4B2C35",
      panel: "#2E1720", panelInk: "#221219",
      text: "#F7E6DA", textMuted: "#C3A296",
      goldLine: "rgba(240,139,76,0.30)",
    },
  },
  nieve: {
    nombre: "Escarcha",
    descripcion: "Blancos frios y azul hielo.",
    precio: 150,
    colores: {
      twilight: "#151A21", dusk: "#1E2530", horizon: "#2A3543",
      trail: "#DCE8F5", trailDim: "#7E8B9C",
      lantern: "#A9D8F0", goldSoft: "#CDE9F8",
      sage: "#7FCBC4", slate: "#333E4D",
      panel: "#1B222C", panelInk: "#141920",
      text: "#E9F1F9", textMuted: "#A3B0C0",
      goldLine: "rgba(169,216,240,0.30)",
    },
  },
  cereza: {
    nombre: "Cerezo",
    descripcion: "Rosas suaves y madera oscura.",
    precio: 180,
    colores: {
      twilight: "#1F131B", dusk: "#2C1A26", horizon: "#4A2739",
      trail: "#F4D7E4", trailDim: "#9E7C8C",
      lantern: "#EE8FB4", goldSoft: "#F6B6CE",
      sage: "#89C6A8", slate: "#432A38",
      panel: "#291823", panelInk: "#1F131B",
      text: "#F6E4EC", textMuted: "#C2A3B1",
      goldLine: "rgba(238,143,180,0.30)",
    },
  },
};

// Companeros: bichos que pasean por la pantalla. Todos cosmeticos.
export const COMPANEROS = {
  ninguno: { nombre: "Ninguno", gratis: true, tipo: null },
  slime:    { nombre: "Slime",     gratis: true, tipo: "slime",    color: "#6FB58C" },
  fantasma: { nombre: "Fantasmita", precio: 100, tipo: "fantasma", color: "#B8A9E0" },
  buho:     { nombre: "Buho",      precio: 140, tipo: "buho",      color: "#C79A5B" },
  dragon:   { nombre: "Dragoncillo", precio: 220, tipo: "dragon",  color: "#D97A5B" },
  gato:     { nombre: "Gato arcano", precio: 260, tipo: "gato",    color: "#E0C46A" },
};

// Accesorios del companero (cosmeticos)
export const ACCESORIOS = {
  ninguno:  { nombre: "Sin accesorio", gratis: true, tipo: null },
  sombrero: { nombre: "Sombrero de mago", precio: 80,  tipo: "sombrero", color: "#5B4B8A" },
  gafas:    { nombre: "Gafas de estudio", precio: 80,  tipo: "gafas",    color: "#2E2E38" },
  lazo:     { nombre: "Lazo",             precio: 60,  tipo: "lazo",     color: "#E0708F" },
  aura:     { nombre: "Aura arcana",      precio: 200, tipo: "aura",     color: "#D9A441" },
  corona:   { nombre: "Coronita",         precio: 260, tipo: "corona",   color: "#F0C24B" },
};

// Marcos para la tarjeta de perfil (cosmeticos)
export const MARCOS = {
  simple:    { nombre: "Sencillo",  gratis: true, borde: "1px solid", glow: false },
  dorado:    { nombre: "Dorado",    precio: 90,   borde: "2px solid", glow: true,  color: "#D9A441" },
  esmeralda: { nombre: "Esmeralda", precio: 90,   borde: "2px solid", glow: true,  color: "#6FB58C" },
  amatista:  { nombre: "Amatista",  precio: 120,  borde: "2px solid", glow: true,  color: "#B884E0" },
  runico:    { nombre: "Runico",    precio: 200,  borde: "3px double", glow: true, color: "#57C7E8" },
};

// Fondos del mapa de aventura (cosmeticos)
export const MAPAS = {
  pergamino: { nombre: "Pergamino", gratis: true, fondo: null },
  estrellado:{ nombre: "Cielo estrellado", precio: 130, fondo: "estrellas" },
  bosque:    { nombre: "Sendero del bosque", precio: 130, fondo: "bosque" },
  volcan:    { nombre: "Tierras de fuego", precio: 180, fondo: "volcan" },
  oceano:    { nombre: "Ruta submarina", precio: 180, fondo: "oceano" },
};

// Titulos de perfil: NO se compran, se ganan subiendo de nivel.
export const TITULOS = {
  aprendiz:    { nombre: "Aprendiz",               nivel: 1,  gratis: true },
  iniciada:    { nombre: "Iniciada en las artes",  nivel: 2 },
  constante:   { nombre: "Constante",              nivel: 3 },
  aplicada:    { nombre: "Aplicada",               nivel: 4 },
  cartografa:  { nombre: "Cartografo de temarios",  nivel: 5 },
  exploradora: { nombre: "Exploradora de saberes", nivel: 6 },
  veterana:    { nombre: "Veterana del estudio",   nivel: 7 },
  erudito:     { nombre: "Erudito",                nivel: 8 },
  sabia:       { nombre: "Sabia",                  nivel: 9 },
  maestra:     { nombre: "Maestra de gremio",      nivel: 10 },
  guardiana:   { nombre: "Guardiana del grimorio", nivel: 11 },
  arcanista:   { nombre: "Arcanista",              nivel: 12 },
  hechicera:   { nombre: "Hechicera del foco",     nivel: 14 },
  archimaga:   { nombre: "Archimaga",              nivel: 16 },
  oraculo:     { nombre: "Oraculo del temario",    nivel: 18 },
  leyenda:     { nombre: "Leyenda del grimorio",   nivel: 20 },
};

// Guias del mapa: el personaje que te habla en la aventura (clases clasicas de rol)
export const GUIAS = {
  mago:     { nombre: "Maga arcana",   gratis: true, clase: "mago" },
  guerrero: { nombre: "Guerrera",      precio: 110,  clase: "guerrero" },
  picaro:   { nombre: "Picara",        precio: 110,  clase: "picaro" },
  clerigo:  { nombre: "Clerigo",       precio: 150,  clase: "clerigo" },
  bardo:    { nombre: "Bardo",         precio: 150,  clase: "bardo" },
  druida:   { nombre: "Druida",        precio: 190,  clase: "druida" },
};

// Catalogos por categoria (para la tienda generica)
export const CATALOGOS = {
  tema: TEMAS,
  companero: COMPANEROS,
  accesorio: ACCESORIOS,
  marco: MARCOS,
  mapa: MAPAS,
  guia: GUIAS,
  titulo: TITULOS,
};

export const CATEGORIAS = [
  { id: "tema", label: "Temas" },
  { id: "companero", label: "Companeros" },
  { id: "accesorio", label: "Accesorios" },
  { id: "marco", label: "Marcos" },
  { id: "mapa", label: "Mapas" },
  { id: "guia", label: "Guias" },
  { id: "titulo", label: "Titulos" },
];

export const temaPorId = (id) => TEMAS[id] || TEMAS.grimorio;
export const companeroPorId = (id) => COMPANEROS[id] || COMPANEROS.ninguno;

export const itemDe = (cat, id) => CATALOGOS[cat]?.[id];

// Lo gratuito esta desbloqueado siempre
export const esGratis = (cat, id) => !!itemDe(cat, id)?.gratis;
