import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Box, Typography, Paper, CircularProgress, Chip } from "@mui/material";
import GroupsIcon from "@mui/icons-material/GroupsRounded";
import { PALETTE } from "../designTokens";
import { useAuth } from "../lib/auth";
import { misClasesComoAlumno, misClases } from "../lib/clases";

// Página puente: elige a qué foro de clase entrar. Si solo hay una clase, entra directa.
export default function ForoAcceso() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const pregunta = params.get("pregunta");
  const sufijo = pregunta ? `?pregunta=${encodeURIComponent(pregunta)}` : "";
  const { esProfesor } = useAuth();
  const [clases, setClases] = useState([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    (async () => {
      let lista = [];
      try {
        lista = esProfesor ? await misClases() : await misClasesComoAlumno();
      } catch (e) { console.error(e); }
      setClases(lista);
      setCargando(false);
    })();
    // eslint-disable-next-line
  }, [esProfesor]);

  if (cargando) return <Box sx={{ display: "flex", justifyContent: "center", p: 8 }}><CircularProgress /></Box>;

  return (
    <Box sx={{ maxWidth: 700, mx: "auto", p: { xs: 2, md: 3 } }}>
      <Typography variant="h4" sx={{ mb: 2 }}>Foros de dudas</Typography>
      {clases.length === 0 ? (
        <Box sx={{ p: 4, textAlign: "center", border: `1px dashed ${PALETTE.goldLine}`, borderRadius: 2 }}>
          <Typography color="text.secondary">
            {esProfesor ? "Aún no has creado clases." : "No estás en ninguna clase. Únete con un código desde tu Perfil."}
          </Typography>
        </Box>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Elige la clase del foro de dudas</Typography>
          {clases.map((c) => (
            <Paper key={c.id} elevation={0} onClick={() => nav(`/foro/${c.id}${sufijo}`)} sx={{
              p: 2, cursor: "pointer", border: `1px solid ${PALETTE.goldLine}`,
              display: "flex", alignItems: "center", gap: 1.5,
              "&:hover": { borderColor: `${PALETTE.lantern}66` },
            }}>
              <GroupsIcon sx={{ color: PALETTE.sage }} />
              <Typography sx={{ flex: 1, fontWeight: 600 }}>{c.nombre}</Typography>
              {c.codigo && <Chip size="small" label={c.codigo} sx={{ fontFamily: '"Cinzel", serif', letterSpacing: 1 }} />}
            </Paper>
          ))}
        </Box>
      )}
    </Box>
  );
}
