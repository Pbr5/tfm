// Tokens de diseño: "grimorio arcano" (vino-morado + oro, con detalles temáticos).

export const PALETTE = {
  twilight: "#1C1020", // fondo profundo vino-morado
  dusk: "#2A1730",
  horizon: "#47234E",  // brillo arcano arriba
  trail: "#E6D2A8",    // camino "pergamino" recorrido
  trailDim: "#8A7C63",
  lantern: "#D9A441",  // oro de candil (acento, CTA, siguiente)
  goldSoft: "#E9C877", // oro claro para titulos/realces
  sage: "#6FB58C",     // completada (esmeralda)
  slate: "#4A3A57",    // bloqueada (violeta apagado)
  panel: "#291733",    // tarjetas / paneles
  panelInk: "#1F1226", // paneles internos (pagina de tomo)
  text: "#ECE1CF",     // pergamino
  textMuted: "#B3A2B0",
  goldLine: "rgba(217,164,65,0.30)", // borde dorado fino
};

// Habilidades = niveles de Bloom, en tonos joya
export const BLOOM = {
  recordar:    { label: "Recordar",   color: "#8FA6E0" }, // zafiro
  comprension: { label: "Comprender", color: "#6FB58C" }, // esmeralda
  aplicacion:  { label: "Aplicar",    color: "#D9A441" }, // oro
  analisis:    { label: "Analizar",   color: "#B884E0" }, // amatista
  evaluacion:  { label: "Evaluar",    color: "#E08AA6" }, // granate
  creacion:    { label: "Crear",      color: "#5FBEC2" }, // turquesa
};
