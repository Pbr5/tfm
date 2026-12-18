// Intercala misiones de teoría y de ejercicios de forma proporcional.
// Idea: repartir los ejercicios a lo largo de la teoría, para un ritmo
// "estudias un bloque, practicas un poco". Si hay pocas de un tipo, se
// distribuyen lo más uniformemente posible.
//
// Respaldo automático: si intercalar deja los ejercicios muy sueltos
// (ej. mucha más teoría que ejercicios), se puede optar por "primero
// toda la teoría, luego todos los ejercicios" pasando modo="secuencial".

export function intercalarMisiones(teoria, ejercicios, modo = "proporcional") {
  const T = teoria.map((m) => ({ ...m, fuente: "teoria" }));
  const E = ejercicios.map((m) => ({ ...m, fuente: "ejercicios" }));

  if (!T.length) return E;
  if (!E.length) return T;

  // Secuencial: primero toda la teoría, luego todos los ejercicios.
  if (modo === "secuencial") return [...T, ...E];

  // Proporcional: intercalar E dentro de T de forma uniforme.
  // Colocamos un ejercicio cada "paso" bloques de teoría.
  const salida = [];
  const paso = T.length / (E.length + 1); // huecos entre ejercicios
  let iE = 0;

  for (let iT = 0; iT < T.length; iT++) {
    salida.push(T[iT]);
    // ¿toca meter un ejercicio después de este bloque de teoría?
    while (iE < E.length && (iT + 1) >= Math.round((iE + 1) * paso)) {
      salida.push(E[iE]);
      iE++;
    }
  }
  // los ejercicios que falten, al final
  while (iE < E.length) { salida.push(E[iE]); iE++; }

  return salida;
}

// Reencadena ids y requisitos para que el mapa siga el orden intercalado
export function reencadenar(misiones) {
  return misiones.map((m, i) => ({
    ...m,
    id: `m${i + 1}`,
    requiere: i === 0 ? [] : [`m${i}`],
  }));
}

// Intercala ejercicios DENTRO de cada dia de un examen ya repartido por dias:
// mete los ejercicios repartidos entre las misiones de teoria respetando el campo
// m.dia (para no romper el reparto por dias que hace el backend). Cada dia queda:
// primero su teoria (con repaso al frente si lo hay) y despues sus ejercicios.
// Se usa tanto en NuevaAventura como en ClaseProfesor.
export function intercalarPorDia(teoria, ejercicios) {
  if (!ejercicios.length) return teoria;
  // agrupar teoria por dia
  let dias = [...new Set(teoria.map((m) => m.dia || 1))].sort((a, b) => a - b);
  if (!dias.length) dias = [1]; // sin teoria: todos los ejercicios van al dia 1
  // repartir ejercicios entre los dias (uniforme)
  const porDia = {};
  dias.forEach((d) => (porDia[d] = []));
  ejercicios.forEach((e, i) => {
    const d = dias[Math.floor((i * dias.length) / ejercicios.length)] || dias[0];
    porDia[d].push({ ...e, dia: d });
  });
  // reconstruir: por cada dia, su teoria y luego sus ejercicios
  const salida = [];
  for (const d of dias) {
    const teoriaDia = teoria.filter((m) => (m.dia || 1) === d);
    salida.push(...teoriaDia, ...porDia[d]);
  }
  // renumerar ids/requisitos para el mapa
  return salida.map((m, i) => ({ ...m, id: `m${i + 1}`, requiere: i === 0 ? [] : [`m${i}`] }));
}
