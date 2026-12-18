import { useState } from "react";
import {
  Box, Typography, Card, CardContent, Button, Chip, Tabs, Tab, Snackbar, Alert, Tooltip,
} from "@mui/material";
import DiamondIcon from "@mui/icons-material/DiamondRounded";
import LockIcon from "@mui/icons-material/LockRounded";
import AccessibilityNewIcon from "@mui/icons-material/AccessibilityNewRounded";
import PaletteIcon from "@mui/icons-material/PaletteRounded";
import { useNavigate } from "react-router-dom";
import { PALETTE } from "../designTokens";
import { useProgreso } from "../lib/progresoContext";
import { comprarItem, tieneItem, precioDe, catalogoDe } from "../lib/tienda";
import { useAuth } from "../lib/auth";
import { Vista } from "../components/VistaItem";

// En la tienda solo hay cosas comprables. Los titulos se ganan por nivel (ver Perfil).
const CATS = [
  { id: "tema", label: "Temas" },
  { id: "companero", label: "Companeros" },
  { id: "accesorio", label: "Accesorios" },
  { id: "marco", label: "Marcos" },
  { id: "mapa", label: "Mapas" },
  { id: "guia", label: "Guias" },
];

export default function Tienda() {
  const { user } = useAuth();
  const { progreso, refrescar, nivel } = useProgreso();
  const navegar = useNavigate();
  const [catIdx, setCatIdx] = useState(0);
  const [aviso, setAviso] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const cat = CATS[catIdx].id;
  const gemas = progreso?.monedas || 0;
  const inventario = progreso?.inventario;
  const equipado = progreso?.equipado || {};

  const comprar = async (id) => {
    if (!user || !progreso) return;
    setOcupado(true);
    const r = await comprarItem(user.id, progreso, cat, id);
    setOcupado(false);
    if (!r.ok) { setAviso({ tipo: "error", texto: r.error }); return; }
    refrescar?.(r.progreso);
    setAviso({ tipo: "success", texto: "¡Comprado! Ya puedes ponertelo en Personalizacion." });
  };

  // Solo lo que AUN NO tienes
  const enVenta = Object.entries(catalogoDe(cat)).filter(([id]) => !tieneItem(inventario, cat, id, nivel));

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 2, mb: 1 }}>
        <Box>
          <Typography variant="h4">Tienda</Typography>
          <Typography variant="body2" color="text.secondary">
            Solo decoracion. Lo que ayuda a estudiar es gratis y ya lo tienes.
          </Typography>
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <Chip icon={<DiamondIcon />} label={`${gemas} gemas`}
            sx={{ background: `${PALETTE.lantern}22`, border: `1px solid ${PALETTE.lantern}55`, fontWeight: 700 }} />
          <Button variant="outlined" startIcon={<PaletteIcon />} onClick={() => navegar("/personalizar")}>
            Personalizar
          </Button>
        </Box>
      </Box>

      <Tabs value={catIdx} onChange={(_e, v) => setCatIdx(v)} variant="scrollable" scrollButtons="auto"
        sx={{ mb: 2, borderBottom: `1px solid ${PALETTE.goldLine}`,
          "& .MuiTab-root": { color: PALETTE.textMuted, textTransform: "none", minHeight: 42 },
          "& .Mui-selected": { color: `${PALETTE.lantern} !important` },
          "& .MuiTabs-indicator": { background: PALETTE.lantern } }}>
        {CATS.map((c) => <Tab key={c.id} label={c.label} />)}
      </Tabs>

      {enVenta.length === 0 ? (
        <Box sx={{ p: 4, textAlign: "center", border: `1px dashed ${PALETTE.goldLine}`, borderRadius: 2 }}>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            ¡Los tienes todos! No queda nada por comprar aqui.
          </Typography>
          <Button variant="contained" startIcon={<PaletteIcon />} onClick={() => navegar("/personalizar")}>
            Ir a personalizar
          </Button>
        </Box>
      ) : (
        <Box sx={{ display: "grid", gap: 2,
          gridTemplateColumns: { xs: "1fr", sm: "repeat(2,1fr)", md: "repeat(3,1fr)", lg: "repeat(4,1fr)" } }}>
          {enVenta.map(([id, item]) => {
            const precio = precioDe(cat, id);
            const puede = gemas >= precio;
            return (
              <Card key={id} sx={{ height: "100%", border: `1px solid ${PALETTE.goldLine}` }}>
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
                  <Button variant="contained" disabled={ocupado || !puede}
                    startIcon={puede ? <DiamondIcon /> : <LockIcon />}
                    onClick={() => comprar(id)}>
                    {puede ? `${precio} gemas` : `Faltan ${precio - gemas}`}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </Box>
      )}

      <Snackbar open={!!aviso} autoHideDuration={3500} onClose={() => setAviso(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity={aviso?.tipo || "info"} variant="filled" onClose={() => setAviso(null)}>{aviso?.texto}</Alert>
      </Snackbar>
    </Box>
  );
}
