import { useState } from "react";
import {
  Box, Typography, Card, CardContent, Button, Chip, Tabs, Tab, Snackbar, Alert, Tooltip,
} from "@mui/material";
import CheckIcon from "@mui/icons-material/CheckRounded";
import AccessibilityNewIcon from "@mui/icons-material/AccessibilityNewRounded";
import StorefrontIcon from "@mui/icons-material/StorefrontRounded";
import { useNavigate } from "react-router-dom";
import { PALETTE } from "../designTokens";
import { COMPANEROS } from "../temas";
import { Sprite } from "../components/Companero";
import { useProgreso } from "../lib/progresoContext";
import { useTema } from "../lib/temaContext";
import { equiparItem, tieneItem, catalogoDe } from "../lib/tienda";
import { useAuth } from "../lib/auth";
import { Vista } from "../components/VistaItem";

// Aqui NO van los titulos: esos se ven y se eligen en el Perfil (pase de niveles).
const CATS = [
  { id: "tema", label: "Temas" },
  { id: "companero", label: "Companeros" },
  { id: "accesorio", label: "Accesorios" },
  { id: "marco", label: "Marcos" },
  { id: "mapa", label: "Mapas" },
  { id: "guia", label: "Guias" },
];

export default function Personalizacion() {
  const { user } = useAuth();
  const { progreso, refrescar, nivel } = useProgreso();
  const { temaId, cambiarTema } = useTema();
  const navegar = useNavigate();
  const [catIdx, setCatIdx] = useState(0);
  const [aviso, setAviso] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const cat = CATS[catIdx].id;
  const inventario = progreso?.inventario;
  const equipado = progreso?.equipado || {};

  const equipar = async (id) => {
    if (!user || !progreso) return;
    setOcupado(true);
    const r = await equiparItem(user.id, progreso, cat, id, nivel);
    setOcupado(false);
    if (!r.ok) { setAviso({ tipo: "error", texto: r.error }); return; }
    refrescar?.(r.progreso);
    if (cat === "tema") cambiarTema(id);
    setAviso({ tipo: "success", texto: "Equipado." });
  };

  const mios = Object.entries(catalogoDe(cat)).filter(([id]) => tieneItem(inventario, cat, id, nivel));

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 2, mb: 1 }}>
        <Box>
          <Typography variant="h4">Personalizacion</Typography>
          <Typography variant="body2" color="text.secondary">
            Lo que ya es tuyo. Elige con que te quedas.
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<StorefrontIcon />} onClick={() => navegar("/tienda")}>
          Ir a la tienda
        </Button>
      </Box>

      <Tabs value={catIdx} onChange={(_e, v) => setCatIdx(v)} variant="scrollable" scrollButtons="auto"
        sx={{ mb: 2, borderBottom: `1px solid ${PALETTE.goldLine}`,
          "& .MuiTab-root": { color: PALETTE.textMuted, textTransform: "none", minHeight: 42 },
          "& .Mui-selected": { color: `${PALETTE.lantern} !important` },
          "& .MuiTabs-indicator": { background: PALETTE.lantern } }}>
        {CATS.map((c) => <Tab key={c.id} label={c.label} />)}
      </Tabs>

      {mios.length === 0 ? (
        <Box sx={{ p: 4, textAlign: "center", border: `1px dashed ${PALETTE.goldLine}`, borderRadius: 2 }}>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            Todavia no tienes nada de esta categoria.
          </Typography>
          <Button variant="contained" startIcon={<StorefrontIcon />} onClick={() => navegar("/tienda")}>
            Ver la tienda
          </Button>
        </Box>
      ) : (
        <Box sx={{ display: "grid", gap: 2,
          gridTemplateColumns: { xs: "1fr", sm: "repeat(2,1fr)", md: "repeat(3,1fr)", lg: "repeat(4,1fr)" } }}>
          {mios.map(([id, item]) => {
            const actual = cat === "tema" ? (equipado.tema || temaId) : (equipado[cat] || (item.gratis ? id : null));
            const puesto = actual === id;
            return (
              <Card key={id} sx={{ height: "100%", border: `1px solid ${puesto ? PALETTE.lantern : PALETTE.goldLine}` }}>
                <CardContent sx={{ display: "flex", flexDirection: "column", gap: 1.2, height: "100%" }}>
                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="h6" sx={{ lineHeight: 1.2 }}>{item.nombre}</Typography>
                    {item.accesibilidad && (
                      <Tooltip title="Accesibilidad: siempre gratis">
                        <AccessibilityNewIcon sx={{ fontSize: 18, color: PALETTE.sage }} />
                      </Tooltip>
                    )}
                  </Box>
                  <Vista cat={cat} id={id} item={item} companeroActual={equipado.companero || "slime"} />
                  {item.descripcion && (
                    <Typography variant="body2" color="text.secondary">{item.descripcion}</Typography>
                  )}
                  <Box sx={{ flex: 1 }} />
                  {puesto ? (
                    <Chip icon={<CheckIcon />} label="En uso" sx={{ alignSelf: "flex-start",
                      background: `${PALETTE.lantern}22`, border: `1px solid ${PALETTE.lantern}` }} />
                  ) : (
                    <Button variant="outlined" disabled={ocupado} onClick={() => equipar(id)}>Equipar</Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </Box>
      )}

      <Snackbar open={!!aviso} autoHideDuration={3000} onClose={() => setAviso(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity={aviso?.tipo || "info"} variant="filled" onClose={() => setAviso(null)}>{aviso?.texto}</Alert>
      </Snackbar>
    </Box>
  );
}
