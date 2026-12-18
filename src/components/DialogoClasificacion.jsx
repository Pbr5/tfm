import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, Typography,
  ToggleButtonGroup, ToggleButton, Stack, CircularProgress, IconButton, Tooltip,
} from "@mui/material";
import MenuBookIcon from "@mui/icons-material/MenuBookRounded";
import FunctionsIcon from "@mui/icons-material/FunctionsRounded";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineRounded";
import { PALETTE } from "../designTokens";

// Muestra los documentos detectados y deja: (1) cambiar cada uno entre teoria y ejercicios,
// (2) QUITAR un documento que se colo (no se procesara con la IA), antes de generar.
// docs: [{ nombre, desde, hasta, tipo, nProblemas }].
export default function DialogoClasificacion({ open, docs = [], onCambiar, onBorrar, onConfirmar, onCancelar, cargando, estado }) {
  const nTeoria = docs.filter((d) => d.tipo === "teoria").length;
  const nEjer = docs.filter((d) => d.tipo === "ejercicios").length;

  return (
    <Dialog open={open} onClose={cargando ? undefined : onCancelar} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontFamily: '"Fraunces", serif' }}>Revisa qué es teoría y qué ejercicios</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Miré tus documentos por encima. Esto es lo que detecté; corrige lo que haga falta,
          quita lo que se haya colado, y luego genero la aventura.
        </Typography>

        <Stack spacing={1.25}>
          {docs.map((d, i) => (
            <Box key={i} sx={{
              display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap",
              p: 1.2, border: `1px solid ${PALETTE.goldLine}`, borderRadius: 1.5,
            }}>
              <Box sx={{ minWidth: 150, flex: 1 }}>
                <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{d.nombre}</Typography>
                <Typography variant="caption" color="text.secondary">
                  págs {d.desde}–{d.hasta}
                  {d.nProblemas ? ` · ${d.nProblemas} posible(s) ejercicio(s) detectado(s)` : " · sin ejercicios numerados"}
                </Typography>
              </Box>
              <Stack direction="row" spacing={0.5} alignItems="center">
                <ToggleButtonGroup exclusive size="small" value={d.tipo} disabled={cargando}
                  onChange={(e, v) => v && onCambiar(i, v)}>
                  <ToggleButton value="teoria" sx={{ px: 1.2 }}>
                    <MenuBookIcon fontSize="small" sx={{ mr: 0.5 }} /> Teoría
                  </ToggleButton>
                  <ToggleButton value="ejercicios" sx={{ px: 1.2 }}>
                    <FunctionsIcon fontSize="small" sx={{ mr: 0.5 }} /> Ejercicios
                  </ToggleButton>
                </ToggleButtonGroup>
                <Tooltip title="Quitar (no se procesará)">
                  <span>
                    <IconButton size="small" onClick={() => onBorrar?.(i)} disabled={cargando}
                      sx={{ color: PALETTE.textMuted, "&:hover": { color: "#e57373" } }}>
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </Stack>
            </Box>
          ))}
        </Stack>

        {docs.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            No queda ningún documento. Cancela y vuelve a subir los PDF.
          </Typography>
        )}

        {docs.length > 0 && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>
            {nTeoria} de teoría · {nEjer} de ejercicios.
            {nTeoria === 0 && " Ojo: sin teoría no habrá misiones de estudio."}
          </Typography>
        )}

        {cargando && estado && (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 2 }}>
            <CircularProgress size={16} />
            <Typography variant="caption" color="text.secondary">{estado}</Typography>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancelar} disabled={cargando}>Cancelar</Button>
        <Button variant="contained" onClick={onConfirmar} disabled={cargando || nTeoria + nEjer === 0}>
          {cargando ? "Generando..." : "Generar aventura"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
