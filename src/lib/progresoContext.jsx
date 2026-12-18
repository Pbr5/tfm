import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { Snackbar, Alert } from "@mui/material";
import { useAuth } from "./auth";
import { cargarProgreso, guardarProgresoJugador, nivelDeXP, monedasPorMision } from "./jugador";
import { LOGROS, evaluarLogros } from "./logros";
import { useTema } from "./temaContext";

const Ctx = createContext(null);

function hoyISO() { return new Date().toISOString().slice(0, 10); }
function diffDias(a, b) {
  const da = new Date(a + "T00:00:00");
  const db = new Date(b + "T00:00:00");
  return Math.round((db - da) / 86400000);
}

export function ProgresoProvider({ children }) {
  const { user } = useAuth();
  const [progreso, setProgreso] = useState(null);
  const [logroNuevo, setLogroNuevo] = useState(null);
  const { temaId, cambiarTema } = useTema();

  useEffect(() => {
    if (!user) { setProgreso(null); return; }
    cargarProgreso(user.id).then((p) => {
      setProgreso(p);
      // Aplicar el tema que el usuario tenga equipado (solo si es distinto del actual)
      const t = p?.equipado?.tema;
      if (t && t !== temaId) cambiarTema(t);
    });
    // eslint-disable-next-line
  }, [user]);

  // Permite actualizar el progreso desde fuera (por ejemplo, tras comprar en la tienda)
  const refrescar = useCallback((nuevo) => {
    if (nuevo) setProgreso(nuevo);
    else if (user) cargarProgreso(user.id).then(setProgreso);
  }, [user]);

  const otorgarPorMision = useCallback(async (mision) => {
    if (!user || !progreso) return;
    const hoy = hoyISO();

    // Racha amable: +1 si fue ayer, se mantiene si se salto 1 dia (gracia), reinicia si mas.
    let racha = progreso.racha || 0;
    if (!progreso.ultimo_dia) racha = 1;
    else {
      const d = diffDias(progreso.ultimo_dia, hoy);
      if (d === 0) { /* ya contado hoy */ }
      else if (d === 1) racha += 1;
      else if (d === 2) { /* dia de gracia: se mantiene */ }
      else racha = 1;
    }

    const xp = (progreso.xp || 0) + (mision.xp || 0);
    const monedas = (progreso.monedas || 0) + monedasPorMision(mision.xp || 0);
    const habilidades = { ...(progreso.habilidades || {}) };
    if (mision.habilidad_bloom) {
      habilidades[mision.habilidad_bloom] = (habilidades[mision.habilidad_bloom] || 0) + 1;
    }
    const misionesTotales = Object.values(habilidades).reduce((s, v) => s + v, 0);

    const stats = { xp, nivel: nivelDeXP(xp), monedas, racha, habilidades, misionesTotales };
    const nuevos = evaluarLogros(stats, progreso.logros || []);
    const logros = [...(progreso.logros || []), ...nuevos];

    const actualizado = await guardarProgresoJugador(user.id, {
      xp, monedas, racha, ultimo_dia: hoy, habilidades, logros,
    });
    setProgreso(actualizado || { ...progreso, xp, monedas, racha, ultimo_dia: hoy, habilidades, logros });

    if (nuevos.length) {
      const def = LOGROS.find((l) => l.id === nuevos[0]);
      if (def) setLogroNuevo(def);
    }
  }, [user, progreso]);

  const value = {
    progreso,
    nivel: progreso ? nivelDeXP(progreso.xp) : 1,
    otorgarPorMision,
    refrescar,
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      <Snackbar open={!!logroNuevo} autoHideDuration={4000} onClose={() => setLogroNuevo(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" variant="filled" onClose={() => setLogroNuevo(null)} sx={{ fontWeight: 600 }}>
          ¡Logro desbloqueado: {logroNuevo?.titulo}!
        </Alert>
      </Snackbar>
    </Ctx.Provider>
  );
}

export const useProgreso = () => useContext(Ctx);
