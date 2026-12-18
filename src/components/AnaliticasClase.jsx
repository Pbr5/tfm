import { useEffect, useMemo, useState } from "react";
import {
  Box, Typography, Paper, CircularProgress, Stack, Chip, Divider,
  Table, TableBody, TableCell, TableHead, TableRow,
} from "@mui/material";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, Legend,
} from "recharts";
import WarningIcon from "@mui/icons-material/WarningAmberRounded";
import { PALETTE } from "../designTokens";
import { analiticasDeClase } from "../lib/analiticas";

const COLS = ["#E8A85A", "#7FB5A6", "#C98B9E", "#8EA6CC", "#D4B483", "#A6C48E"];
const nombreDe = (p) => [p.nombre, p.apellidos].filter(Boolean).join(" ") || p.email || "Alumno";
const corta = (t) => (t && t.length > 22 ? t.slice(0, 22) + "…" : t || "—");

function agregar({ alumnos, asignaciones, eventos }) {
  const nombrePorId = Object.fromEntries(alumnos.map((a) => [a.id, nombreDe(a)]));
  const preguntasPorAsig = {};
  for (const a of (asignaciones || [])) {
    const ps = a.data?.testFijo?.preguntas;
    if (ps) preguntasPorAsig[a.id] = ps.map((p) => p.pregunta || "");
  }
  const falladas = {};
  const porAlumno = {};
  const inic = (id) => porAlumno[id] || (porAlumno[id] = { id, nombre: nombrePorId[id] || "Alumno", tiempo: 0, misiones: 0, pistas: 0, test: null, ultima: null });
  const tiempoTema = {}, pistasTema = {}, dificTema = {};
  const dific = { facil: 0, normal: 0, dificil: 0 };
  const pistasUtiles = { si: 0, no: 0, nouse: 0 };
  const comentarios = [];
  const notas = [];

  for (const e of eventos) {
    const a = inic(e.user_id);
    const d = e.datos || {};
    if (e.creado && (!a.ultima || e.creado > a.ultima)) a.ultima = e.creado;
    if (e.tipo === "tiempo") { a.tiempo += d.segundos || 0; if (d.titulo) tiempoTema[d.titulo] = (tiempoTema[d.titulo] || 0) + (d.segundos || 0); }
    else if (e.tipo === "mision") a.misiones++;
    else if (e.tipo === "pista") { a.pistas++; if (d.titulo) pistasTema[d.titulo] = (pistasTema[d.titulo] || 0) + 1; }
    else if (e.tipo === "test") {
      if (d.total) { const pct = Math.round((d.aciertos / d.total) * 100); a.test = pct; notas.push({ nombre: a.nombre, pct }); }
      (d.fallos || []).forEach((idx) => { const q = preguntasPorAsig[e.asignacion_id]?.[idx]; if (q) falladas[q] = (falladas[q] || 0) + 1; });
    }
    else if (e.tipo === "feedback") {
      if (d.dificultad && dific[d.dificultad] != null) { dific[d.dificultad]++; if (d.titulo && d.dificultad === "dificil") dificTema[d.titulo] = (dificTema[d.titulo] || 0) + 1; }
      if (d.pistasUtiles && pistasUtiles[d.pistasUtiles] != null) pistasUtiles[d.pistasUtiles]++;
      if (d.comentario) comentarios.push({ nombre: a.nombre, texto: d.comentario, sobre: d.titulo || d.sobre || "" });
    }
  }

  const lista = Object.values(porAlumno);
  const notaMedia = notas.length ? Math.round(notas.reduce((s, n) => s + n.pct, 0) / notas.length) : null;
  const tiempoMedioMin = lista.length ? Math.round(lista.reduce((s, a) => s + a.tiempo, 0) / lista.length / 60) : 0;
  const ahora = Date.now();
  const sinEmpezar = alumnos.filter((a) => !porAlumno[a.id]).map((a) => nombrePorId[a.id] || nombreDe(a));
  const inactivos = lista
    .filter((a) => a.ultima)
    .map((a) => ({ nombre: a.nombre, dias: Math.floor((ahora - new Date(a.ultima).getTime()) / 86400000) }))
    .filter((a) => a.dias >= 4)
    .sort((a, b) => b.dias - a.dias);

  return {
    lista: lista.sort((a, b) => b.misiones - a.misiones),
    tiempoTema: Object.entries(tiempoTema).map(([t, seg]) => ({ tema: corta(t), min: Math.round(seg / 60) })).sort((a, b) => b.min - a.min).slice(0, 8),
    pistasTema: Object.entries(pistasTema).map(([t, n]) => ({ tema: corta(t), pistas: n })).sort((a, b) => b.pistas - a.pistas).slice(0, 8),
    notas: notas.slice(0, 20),
    dific: [{ name: "Fácil", v: dific.facil }, { name: "Normal", v: dific.normal }, { name: "Difícil", v: dific.dificil }],
    pistasUtiles: [{ name: "Sí", v: pistasUtiles.si }, { name: "No", v: pistasUtiles.no }, { name: "No usé", v: pistasUtiles.nouse }],
    comentarios,
    totalAlumnos: alumnos.length,
    activos: lista.length,
    falladas: Object.entries(falladas).map(([q, n]) => ({ q: q.length > 44 ? q.slice(0, 44) + "…" : q, n })).sort((a, b) => b.n - a.n).slice(0, 8),
    notaMedia, tiempoMedioMin, sinEmpezar, inactivos,
  };
}

function Kpi({ etiqueta, valor }) {
  return (
    <Paper elevation={0} sx={{ p: 2, flex: 1, minWidth: 130, border: `1px solid ${PALETTE.goldLine}`, textAlign: "center" }}>
      <Typography variant="h5" sx={{ fontFamily: '"Fraunces", serif', color: PALETTE.goldSoft }}>{valor}</Typography>
      <Typography variant="caption" color="text.secondary">{etiqueta}</Typography>
    </Paper>
  );
}

function Grafico({ titulo, children }) {
  return (
    <Paper elevation={0} sx={{ p: 2, border: `1px solid ${PALETTE.goldLine}`, flex: 1, minWidth: 300 }}>
      <Typography variant="subtitle2" sx={{ mb: 1.5 }}>{titulo}</Typography>
      <ResponsiveContainer width="100%" height={240}>{children}</ResponsiveContainer>
    </Paper>
  );
}

const ejeComun = { tick: { fill: PALETTE.textMuted, fontSize: 11 } };

export default function AnaliticasClase({ claseId }) {
  const [datos, setDatos] = useState(null);
  useEffect(() => {
    let vivo = true;
    (async () => { const d = await analiticasDeClase(claseId); if (vivo) setDatos(d); })();
    return () => { vivo = false; };
  }, [claseId]);

  const ag = useMemo(() => (datos ? agregar(datos) : null), [datos]);

  if (!datos) return <Box sx={{ display: "flex", justifyContent: "center", p: 6 }}><CircularProgress /></Box>;
  if (!datos.eventos.length) {
    return (
      <Paper elevation={0} sx={{ p: 4, border: `1px solid ${PALETTE.goldLine}`, textAlign: "center" }}>
        <Typography color="text.secondary">
          Aún no hay datos de analítica. Aparecerán aquí cuando tus alumnos empiecen a usar las aventuras asignadas.
        </Typography>
      </Paper>
    );
  }

  return (
    <Stack spacing={3}>
      <Stack direction="row" spacing={2} sx={{ flexWrap: "wrap", gap: 2 }}>
        <Kpi etiqueta="Alumnos con actividad" valor={`${ag.activos} / ${ag.totalAlumnos}`} />
        <Kpi etiqueta="Nota media del test" valor={ag.notaMedia != null ? `${ag.notaMedia}%` : "—"} />
        <Kpi etiqueta="Tiempo medio por alumno" valor={`${ag.tiempoMedioMin} min`} />
        <Kpi etiqueta="Comentarios recibidos" valor={ag.comentarios.length} />
      </Stack>

      {(ag.sinEmpezar.length > 0 || ag.inactivos.length > 0) && (
        <Paper elevation={0} sx={{ p: 2, border: "1px solid #8a6d1f", background: "#4a3a0f22" }}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
            <WarningIcon sx={{ color: "#E8A85A" }} />
            <Typography variant="subtitle2">Alumnos a los que echar un ojo</Typography>
          </Stack>
          {ag.sinEmpezar.length > 0 && (
            <Typography variant="body2" sx={{ mb: ag.inactivos.length ? 0.5 : 0 }}>
              <b>Aún no han empezado ({ag.sinEmpezar.length}):</b> {ag.sinEmpezar.join(", ")}
            </Typography>
          )}
          {ag.inactivos.length > 0 && (
            <Typography variant="body2">
              <b>Sin actividad reciente:</b> {ag.inactivos.map((a) => `${a.nombre} (${a.dias} días)`).join(", ")}
            </Typography>
          )}
        </Paper>
      )}

      <Stack direction="row" spacing={3} sx={{ flexWrap: "wrap", gap: 3 }}>
        <Grafico titulo="Tiempo por tema (qué cuesta más)">
          <BarChart data={ag.tiempoTema} margin={{ left: -10, bottom: 40 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.goldLine} />
            <XAxis dataKey="tema" angle={-30} textAnchor="end" interval={0} {...ejeComun} height={60} />
            <YAxis {...ejeComun} />
            <Tooltip contentStyle={{ background: PALETTE.twilight, border: `1px solid ${PALETTE.goldLine}` }} />
            <Bar dataKey="min" name="minutos" fill={COLS[0]} radius={[4, 4, 0, 0]} />
          </BarChart>
        </Grafico>

        <Grafico titulo="Pistas pedidas por tema/ejercicio">
          <BarChart data={ag.pistasTema} margin={{ left: -10, bottom: 40 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.goldLine} />
            <XAxis dataKey="tema" angle={-30} textAnchor="end" interval={0} {...ejeComun} height={60} />
            <YAxis {...ejeComun} allowDecimals={false} />
            <Tooltip contentStyle={{ background: PALETTE.twilight, border: `1px solid ${PALETTE.goldLine}` }} />
            <Bar dataKey="pistas" name="pistas" fill={COLS[1]} radius={[4, 4, 0, 0]} />
          </BarChart>
        </Grafico>
      </Stack>

      <Stack direction="row" spacing={3} sx={{ flexWrap: "wrap", gap: 3 }}>
        <Grafico titulo="Dificultad percibida (feedback)">
          <PieChart>
            <Pie data={ag.dific} dataKey="v" nameKey="name" outerRadius={85} label>
              {ag.dific.map((_, i) => <Cell key={i} fill={COLS[i % COLS.length]} />)}
            </Pie>
            <Legend /><Tooltip />
          </PieChart>
        </Grafico>

        <Grafico titulo="¿Las pistas ayudaron?">
          <BarChart data={ag.pistasUtiles}>
            <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.goldLine} />
            <XAxis dataKey="name" {...ejeComun} />
            <YAxis {...ejeComun} allowDecimals={false} />
            <Tooltip contentStyle={{ background: PALETTE.twilight, border: `1px solid ${PALETTE.goldLine}` }} />
            <Bar dataKey="v" name="respuestas" fill={COLS[2]} radius={[4, 4, 0, 0]} />
          </BarChart>
        </Grafico>

        <Grafico titulo="Notas del test por alumno">
          <BarChart data={ag.notas} margin={{ left: -10, bottom: 40 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.goldLine} />
            <XAxis dataKey="nombre" angle={-30} textAnchor="end" interval={0} {...ejeComun} height={60} />
            <YAxis domain={[0, 100]} {...ejeComun} />
            <Tooltip contentStyle={{ background: PALETTE.twilight, border: `1px solid ${PALETTE.goldLine}` }} />
            <Bar dataKey="pct" name="% aciertos" fill={COLS[3]} radius={[4, 4, 0, 0]} />
          </BarChart>
        </Grafico>
      </Stack>

      {ag.falladas.length > 0 && (
        <Paper elevation={0} sx={{ p: 2, border: `1px solid ${PALETTE.goldLine}` }}>
          <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Preguntas del test que más se fallan</Typography>
          <ResponsiveContainer width="100%" height={Math.max(180, ag.falladas.length * 42)}>
            <BarChart layout="vertical" data={ag.falladas} margin={{ left: 10, right: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.goldLine} />
              <XAxis type="number" allowDecimals={false} tick={{ fill: PALETTE.textMuted, fontSize: 11 }} />
              <YAxis type="category" dataKey="q" width={200} tick={{ fill: PALETTE.textMuted, fontSize: 11 }} />
              <Tooltip contentStyle={{ background: PALETTE.twilight, border: `1px solid ${PALETTE.goldLine}` }} />
              <Bar dataKey="n" name="alumnos que la fallaron" fill="#C98B9E" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Paper>
      )}

      <Paper elevation={0} sx={{ p: 2, border: `1px solid ${PALETTE.goldLine}` }}>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>Resumen por alumno</Typography>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Alumno</TableCell>
                <TableCell align="right">Misiones</TableCell>
                <TableCell align="right">Tiempo</TableCell>
                <TableCell align="right">Test</TableCell>
                <TableCell align="right">Pistas</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {ag.lista.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>{a.nombre}</TableCell>
                  <TableCell align="right">{a.misiones}</TableCell>
                  <TableCell align="right">{Math.round(a.tiempo / 60)} min</TableCell>
                  <TableCell align="right">{a.test != null ? `${a.test}%` : "—"}</TableCell>
                  <TableCell align="right">{a.pistas}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Paper>

      {ag.comentarios.length > 0 && (
        <Paper elevation={0} sx={{ p: 2, border: `1px solid ${PALETTE.goldLine}` }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>Comentarios de los alumnos</Typography>
          <Stack spacing={1}>
            {ag.comentarios.map((c, i) => (
              <Box key={i} sx={{ borderLeft: `3px solid ${PALETTE.lantern}`, pl: 1.5 }}>
                <Typography variant="body2">“{c.texto}”</Typography>
                <Typography variant="caption" color="text.secondary">{c.nombre}{c.sobre ? ` · ${corta(c.sobre)}` : ""}</Typography>
              </Box>
            ))}
          </Stack>
        </Paper>
      )}
    </Stack>
  );
}
