import { useState } from "react";
import {
  Box, Typography, TextField, Stack, Button, Accordion, AccordionSummary, AccordionDetails,
  MenuItem, IconButton, Alert, Divider,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMoreRounded";
import DeleteIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import SaveIcon from "@mui/icons-material/SaveRounded";
import { PALETTE, BLOOM } from "../designTokens";

export default function EditorAventura({ data, onGuardar, onCancelar }) {
  const [borrador, setBorrador] = useState(() => JSON.parse(JSON.stringify(data)));
  const [guardado, setGuardado] = useState(false);

  const setAventura = (campo, valor) =>
    setBorrador((b) => ({ ...b, aventura: { ...b.aventura, [campo]: valor } }));

  const setMision = (i, campo, valor) =>
    setBorrador((b) => {
      const ms = [...b.misiones];
      ms[i] = { ...ms[i], [campo]: valor };
      return { ...b, misiones: ms };
    });

  // --- Flashcards ---
  const setFlashcard = (i, j, campo, valor) =>
    setBorrador((b) => {
      const ms = [...b.misiones];
      const fcs = [...(ms[i].flashcards || [])];
      fcs[j] = { ...fcs[j], [campo]: valor };
      ms[i] = { ...ms[i], flashcards: fcs };
      return { ...b, misiones: ms };
    });

  const addFlashcard = (i) =>
    setBorrador((b) => {
      const ms = [...b.misiones];
      ms[i] = { ...ms[i], flashcards: [...(ms[i].flashcards || []), { frente: "", reverso: "" }] };
      return { ...b, misiones: ms };
    });

  const delFlashcard = (i, j) =>
    setBorrador((b) => {
      const ms = [...b.misiones];
      ms[i] = { ...ms[i], flashcards: (ms[i].flashcards || []).filter((_, k) => k !== j) };
      return { ...b, misiones: ms };
    });

  // --- Conceptos (formato nuevo) ---
  const setConcepto = (i, j, campo, valor) =>
    setBorrador((b) => {
      const ms = [...b.misiones];
      const cs = [...(ms[i].conceptos || [])];
      cs[j] = { ...cs[j], [campo]: valor };
      ms[i] = { ...ms[i], conceptos: cs };
      return { ...b, misiones: ms };
    });

  const addConcepto = (i) =>
    setBorrador((b) => {
      const ms = [...b.misiones];
      ms[i] = { ...ms[i], conceptos: [...(ms[i].conceptos || []), { termino: "", explicacion: "" }] };
      return { ...b, misiones: ms };
    });

  const delConcepto = (i, j) =>
    setBorrador((b) => {
      const ms = [...b.misiones];
      ms[i] = { ...ms[i], conceptos: (ms[i].conceptos || []).filter((_, k) => k !== j) };
      return { ...b, misiones: ms };
    });

  const delMision = (i) =>
    setBorrador((b) => {
      const ms = b.misiones.filter((_, k) => k !== i);
      // re-encadenar
      return { ...b, misiones: ms.map((m, k) => ({ ...m, id: `m${k + 1}`, requiere: k === 0 ? [] : [`m${k}`] })) };
    });

  const guardar = async () => {
    await onGuardar(borrador);
    setGuardado(true);
    setTimeout(() => setGuardado(false), 2000);
  };

  return (
    <Box>
      {guardado && <Alert severity="success" sx={{ mb: 2 }}>Cambios guardados.</Alert>}

      <Stack spacing={2} sx={{ mb: 3 }}>
        <TextField label="Titulo de la aventura" value={borrador.aventura?.titulo || ""}
          onChange={(e) => setAventura("titulo", e.target.value)} fullWidth />
        <TextField label="Llamada (intro narrativa)" multiline minRows={2}
          value={borrador.aventura?.arco_narrativo?.llamada || ""}
          onChange={(e) => setAventura("arco_narrativo", { ...borrador.aventura.arco_narrativo, llamada: e.target.value })}
          fullWidth />
        <TextField label="Retorno (cierre narrativo)" multiline minRows={2}
          value={borrador.aventura?.arco_narrativo?.retorno || ""}
          onChange={(e) => setAventura("arco_narrativo", { ...borrador.aventura.arco_narrativo, retorno: e.target.value })}
          fullWidth />
      </Stack>

      <Typography variant="h6" sx={{ mb: 1.5 }}>Misiones ({borrador.misiones?.length || 0})</Typography>

      {(borrador.misiones || []).map((m, i) => {
        const esNuevo = m.pagina_inicio != null;
        return (
          <Accordion key={m.id || i} slotProps={{ transition: { unmountOnExit: true, mountOnEnter: true } }}
            TransitionProps={{ unmountOnExit: true, mountOnEnter: true }}
            sx={{ background: PALETTE.panel, border: `1px solid ${PALETTE.goldLine}`, mb: 1 }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon sx={{ color: PALETTE.textMuted }} />}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ width: "100%", pr: 1 }}>
                <Typography sx={{ flex: 1 }}>{i + 1}. {m.titulo || "(sin titulo)"}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {BLOOM[m.habilidad_bloom]?.label} · {m.xp} XP
                </Typography>
              </Stack>
            </AccordionSummary>
            <AccordionDetails>
              <Stack spacing={2}>
                <TextField label="Titulo" value={m.titulo || ""} size="small" fullWidth
                  onChange={(e) => setMision(i, "titulo", e.target.value)} />

                {esNuevo ? (
                  <>
                    <Stack direction="row" spacing={2}>
                      <TextField label="Pagina inicio" type="number" size="small" sx={{ width: 130 }}
                        value={m.pagina_inicio ?? 1}
                        onChange={(e) => setMision(i, "pagina_inicio", Number(e.target.value))} />
                      <TextField label="Pagina fin" type="number" size="small" sx={{ width: 130 }}
                        value={m.pagina_fin ?? m.pagina_inicio ?? 1}
                        onChange={(e) => setMision(i, "pagina_fin", Number(e.target.value))} />
                    </Stack>
                    <TextField label="Resumen de repaso" value={m.resumen || ""} size="small" fullWidth multiline minRows={3}
                      onChange={(e) => setMision(i, "resumen", e.target.value)} />

                    <Divider sx={{ borderColor: PALETTE.goldLine }} />
                    <Typography variant="subtitle2">Conceptos clave</Typography>
                    {(m.conceptos || []).map((c, j) => (
                      <Stack key={j} direction="row" spacing={1} alignItems="flex-start">
                        <TextField label="Termino" size="small" sx={{ width: 200 }} value={c.termino || ""}
                          onChange={(e) => setConcepto(i, j, "termino", e.target.value)} />
                        <TextField label="Explicacion" size="small" fullWidth multiline value={c.explicacion || ""}
                          onChange={(e) => setConcepto(i, j, "explicacion", e.target.value)} />
                        <IconButton size="small" onClick={() => delConcepto(i, j)} sx={{ color: PALETTE.textMuted, mt: 0.5 }}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                    ))}
                    <Button size="small" startIcon={<AddIcon />} onClick={() => addConcepto(i)}
                      sx={{ alignSelf: "flex-start", color: PALETTE.lantern }}>
                      Anadir concepto
                    </Button>
                  </>
                ) : (
                  <>
                    <TextField label="Resumen" value={m.resumen || ""} size="small" fullWidth multiline
                      onChange={(e) => setMision(i, "resumen", e.target.value)} />
                    <TextField label="Contenido a estudiar (extracto)" value={m.extracto || ""} size="small"
                      fullWidth multiline minRows={4}
                      onChange={(e) => setMision(i, "extracto", e.target.value)} />
                  </>
                )}

                <Stack direction="row" spacing={2}>
                  <TextField select label="Habilidad (Bloom)" size="small" sx={{ minWidth: 160 }}
                    value={m.habilidad_bloom || "comprension"}
                    onChange={(e) => setMision(i, "habilidad_bloom", e.target.value)}>
                    {Object.entries(BLOOM).map(([k, v]) => (
                      <MenuItem key={k} value={k}>{v.label}</MenuItem>
                    ))}
                  </TextField>
                  <TextField label="XP" type="number" size="small" sx={{ width: 100 }}
                    value={m.xp} onChange={(e) => setMision(i, "xp", Number(e.target.value))} />
                  <TextField label="Minutos" type="number" size="small" sx={{ width: 110 }}
                    value={m.minutos_estimados} onChange={(e) => setMision(i, "minutos_estimados", Number(e.target.value))} />
                  <TextField label="Dia" type="number" size="small" sx={{ width: 90 }}
                    value={m.dia || 1} onChange={(e) => setMision(i, "dia", Number(e.target.value))} />
                </Stack>

                <Divider sx={{ borderColor: PALETTE.goldLine }} />
                <Typography variant="subtitle2">Flashcards de repaso</Typography>
                {(m.flashcards || []).map((fc, j) => (
                  <Stack key={j} direction="row" spacing={1} alignItems="center">
                    <TextField label="Pregunta" size="small" fullWidth value={fc.frente || ""}
                      onChange={(e) => setFlashcard(i, j, "frente", e.target.value)} />
                    <TextField label="Respuesta" size="small" fullWidth value={fc.reverso || ""}
                      onChange={(e) => setFlashcard(i, j, "reverso", e.target.value)} />
                    <IconButton size="small" onClick={() => delFlashcard(i, j)} sx={{ color: PALETTE.textMuted }}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                ))}
                <Button size="small" startIcon={<AddIcon />} onClick={() => addFlashcard(i)}
                  sx={{ alignSelf: "flex-start", color: PALETTE.lantern }}>
                  Anadir flashcard
                </Button>

                <Button size="small" color="error" startIcon={<DeleteIcon />} onClick={() => delMision(i)}
                  sx={{ alignSelf: "flex-start" }}>
                  Eliminar mision
                </Button>
              </Stack>
            </AccordionDetails>
          </Accordion>
        );
      })}

      <Stack direction="row" spacing={1} sx={{ mt: 3 }}>
        <Button variant="contained" startIcon={<SaveIcon />} onClick={guardar}>Guardar cambios</Button>
        {onCancelar && <Button onClick={onCancelar}>Cancelar</Button>}
      </Stack>
    </Box>
  );
}
