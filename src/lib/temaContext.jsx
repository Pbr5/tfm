import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { PALETTE } from "../designTokens";
import { crearTheme } from "../theme";
import { TEMAS, temaPorId } from "../temas";

const Ctx = createContext(null);
const CLAVE = "tema_app";

// Aplica una paleta MUTANDO el objeto PALETTE que ya importan todos los componentes.
// Asi no hay que tocar ni un solo componente existente: al re-renderizar leen los valores nuevos.
function aplicarPaleta(id) {
  const t = temaPorId(id);
  Object.assign(PALETTE, t.colores);
  // Fondo de la pagina (por si el body se ve por detras)
  if (typeof document !== "undefined") {
    document.body.style.background = t.colores.twilight;
  }
  return t;
}

export function TemaProvider({ children }) {
  const [temaId, setTemaId] = useState(() => {
    const guardado = typeof localStorage !== "undefined" ? localStorage.getItem(CLAVE) : null;
    return guardado && TEMAS[guardado] ? guardado : "grimorio";
  });

  // Aplicamos la paleta ANTES del primer pintado para que no se vea el tema viejo un instante.
  useMemo(() => aplicarPaleta(temaId), [temaId]);

  const cambiarTema = useCallback((id) => {
    if (!TEMAS[id]) return;
    setTemaId((actual) => {
      if (actual === id) return actual;   // cortafuegos: si ya esta puesto, no hacemos nada
      aplicarPaleta(id);
      try { localStorage.setItem(CLAVE, id); } catch {}
      return id;
    });
  }, []);

  const tema = temaPorId(temaId);
  const modo = temaId === "claro" ? "light" : "dark";

  // Al crear un objeto de tema NUEVO, MUI vuelve a pintar todos los componentes con sx,
  // que es justo cuando releen los valores de PALETTE. No hace falta remontar nada.
  const muiTheme = useMemo(() => crearTheme(modo), [temaId, modo]);

  return (
    <Ctx.Provider value={{ temaId, tema, cambiarTema }}>
      <ThemeProvider theme={muiTheme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </Ctx.Provider>
  );
}

export const useTema = () => useContext(Ctx) || { temaId: "grimorio", cambiarTema: () => {} };
