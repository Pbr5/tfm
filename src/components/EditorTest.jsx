import { useState } from "react";
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Box, Typography, Button,
  TextField, IconButton, Radio, Stack, Tooltip,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/DeleteRounded";
import AddIcon from "@mui/icons-material/AddRounded";
import { PALETTE } from "../designTokens";

const nuevaPregunta = () => ({ pregunta: "", opciones: ["", ""], correcta: 0, explicacion: "" });

// Editor del test fijo (lo hacen todos los alumnos). preguntas = [{pregunta, opciones[], correcta, explicacion}]
export default function EditorTest({ abierto, preguntas: inicial = [], onGuardar, onCancelar }) {
  const [preguntas, setPreguntas] = useState(() => JSON.parse(JSON.stringify(inicial || [])));

  const setP = (i, campo, valor) => setPreguntas((ps) => ps.map((p, k) => (k === i ? { ...p, [campo]: valor } : p)));
  const setOpcion = (i, j, valor) => setPreguntas((ps) => ps.map((p, k) => (k === i ? { ...p, opciones: p.opciones.map((o, m) => (m === j ? valor : o)) } : p)));
  const addOpcion = (i) => setPreguntas((ps) => ps.map((p, k) => (k === i ? { ...p, opciones: [...p.opciones, ""] } : p)));
  const quitarOpcion = (i, j) => setPreguntas((ps) => ps.map((p, k) => {
    if (k !== i) return p;
    const opciones = p.opciones.filter((_, m) => m !== j);
    let correcta = p.correcta;
    if (j === correcta) correcta = 0; else if (j < correcta) correcta -= 1;
    return { ...p, opciones, correcta };
  }));
  const quitarPregunta = (i) => setPreguntas((ps) => ps.filter((_, k) => k !== i));
  const addPregunta = () => setPreguntas((ps) => [...ps, nuevaPregunta()]);

  const guardar = () => {
    const limpio = preguntas
      .map((p) => ({ ...p, opciones: p.opciones.filter((o) => (o || "").trim() !== "") }))
      .filter((p) => (p.pregunta || "").trim() && p.opciones.length >= 2)
      .map((p) => ({ ...p, correcta: Math.min(p.correcta || 0, p.opciones.length - 1) }));
    onGuardar?.(limpio);
  };

  return (
    <Dialog open={abierto} onClose={onCancelar} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontFamily: '"Fraunces", serif' }}>Revisar y editar el test</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Este test lo harán <b>todos</b> los alumnos de la clase. Edítalo a tu gusto; marca la opción correcta con el círculo de la izquierda.
        </Typography>
        {preguntas.map((p, i) => (
          <Box key={i} sx={{ border: `1px solid ${PALETTE.goldLine}`, borderRadius: 2, p: 2, mb: 2 }}>
            <Stack direction="row" alignItems="flex-start" spacing={1}>
              <Typography sx={{ mt: 1.2, color: PALETTE.goldSoft, fontWeight: 700 }}>{i + 1}.</Typography>
              <TextField fullWidth multiline size="small" label="Pregunta" value={p.pregunta || ""}
                onChange={(e) => setP(i, "pregunta", e.target.value)} />
              <Tooltip title="Quitar pregunta">
                <IconButton onClick={() => quitarPregunta(i)} sx={{ color: PALETTE.textMuted }}><DeleteIcon /></IconButton>
              </Tooltip>
            </Stack>
            <Box sx={{ pl: 3.5, mt: 1 }}>
              {p.opciones.map((o, j) => (
                <Stack key={j} direction="row" alignItems="center" spacing={0.5} sx={{ mb: 0.5 }}>
                  <Tooltip title="Marcar como correcta">
                    <Radio size="small" checked={p.correcta === j} onChange={() => setP(i, "correcta", j)} />
                  </Tooltip>
                  <TextField fullWidth size="small" value={o || ""} onChange={(e) => setOpcion(i, j, e.target.value)}
                    label={`Opción ${String.fromCharCode(65 + j)}`} />
                  {p.opciones.length > 2 && (
                    <IconButton size="small" onClick={() => quitarOpcion(i, j)} sx={{ color: PALETTE.textMuted }}><DeleteIcon fontSize="small" /></IconButton>
                  )}
                </Stack>
              ))}
              <Button size="small" startIcon={<AddIcon />} onClick={() => addOpcion(i)} sx={{ mt: 0.5 }}>Añadir opción</Button>
              <TextField fullWidth multiline size="small" label="Explicación (opcional)" value={p.explicacion || ""}
                onChange={(e) => setP(i, "explicacion", e.target.value)} sx={{ mt: 1 }} />
            </Box>
          </Box>
        ))}
        <Button startIcon={<AddIcon />} variant="outlined" onClick={addPregunta}>Añadir pregunta</Button>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancelar}>Cancelar</Button>
        <Button variant="contained" onClick={guardar} disabled={preguntas.length === 0}>Guardar test</Button>
      </DialogActions>
    </Dialog>
  );
}
