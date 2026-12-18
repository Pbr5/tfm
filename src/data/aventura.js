// Aventura de ejemplo. Esta es la ESTRUCTURA (el "contrato") que mas adelante
// devolvera la IA a partir del PDF. De momento va fija para construir la interfaz.

export const aventura = {
  aventura: {
    titulo: "El Protocolo Perdido",
    arco_narrativo: {
      llamada:
        "Un mensaje cifrado te espera. Recorre la ruta y reconstruye el protocolo, parada a parada.",
      retorno:
        "Protocolo recuperado. Vuelves a casa sabiendo mas de lo que empezaste. Buen viaje.",
    },
    tiempo_total_min: 50,
    objetivo: "repaso para un examen",
  },
  misiones: [
    { id: "m1", titulo: "La Ciudadela TCP", resumen: "TCP vs UDP y el 3-way handshake.",
      habilidad_bloom: "recordar", xp: 20, minutos_estimados: 10,
      dialogo_completar: "¡Ciudadela tomada! Los cimientos ya son tuyos.", requiere: [] },
    { id: "m2", titulo: "El Puente del Handshake", resumen: "Establecimiento de conexion paso a paso.",
      habilidad_bloom: "comprension", xp: 25, minutos_estimados: 12,
      dialogo_completar: "Cruzaste el puente sin caerte. Bien visto.", requiere: ["m1"] },
    { id: "m3", titulo: "Las Marismas de la Congestion", resumen: "Slow start y AIMD.",
      habilidad_bloom: "analisis", xp: 30, minutos_estimados: 15,
      dialogo_completar: "Domar la congestion no es facil. Eres crack.", requiere: ["m2"] },
    { id: "m4", titulo: "El Faro del Repaso", resumen: "Sintesis final del tema.",
      habilidad_bloom: "evaluacion", xp: 25, minutos_estimados: 13,
      dialogo_completar: "El faro brilla. Estas listo para el examen.", requiere: ["m3"] },
  ],
};

export const XP_POR_NIVEL = 100;
