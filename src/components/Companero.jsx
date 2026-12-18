import { useEffect, useRef, useState } from "react";
import { Box, Typography } from "@mui/material";
import { COMPANEROS, ACCESORIOS } from "../temas";
import { PALETTE } from "../designTokens";

const OJO = "#1C1020";

function Accesorio({ tipo, color }) {
  if (tipo === "sombrero") return (
    <g><path d="M24 2L13 16h22z" fill={color} /><ellipse cx="24" cy="16" rx="14" ry="3" fill={color} opacity="0.85" />
      <circle cx="24" cy="5" r="1.6" fill="#F0C24B" /></g>
  );
  if (tipo === "gafas") return (
    <g fill="none" stroke={color} strokeWidth="1.8"><circle cx="18" cy="24" r="5" /><circle cx="30" cy="24" r="5" /><path d="M23 24h2" /></g>
  );
  if (tipo === "lazo") return (
    <g><path d="M30 12l5-4v8z" fill={color} /><path d="M38 12l-5-4v8z" fill={color} /><circle cx="34" cy="12" r="1.8" fill={color} /></g>
  );
  if (tipo === "corona") return (
    <g><path d="M15 12l3 6h12l3-6-4 3-3-5-3 5z" fill={color} stroke="#B98F1E" strokeWidth="0.6" /><circle cx="24" cy="13" r="1.3" fill="#E2453F" /></g>
  );
  return null;
}

export function Sprite({ tipo, color, mirando = "der", accesorio = null, tam = 46 }) {
  if (!tipo) return null;
  const flip = mirando === "izq" ? "scale(-1,1) translate(-48,0)" : undefined;
  const acc = ACCESORIOS[accesorio];
  const aura = acc?.tipo === "aura";
  const cuerpo = () => {
    if (tipo === "slime") return (
      <g><path d="M24 10c9 0 15 10 15 19 0 5-6 8-15 8S9 34 9 29c0-9 6-19 15-19z" fill={color} />
        <ellipse cx="18" cy="26" rx="2.4" ry="3" fill={OJO} /><ellipse cx="30" cy="26" rx="2.4" ry="3" fill={OJO} />
        <path d="M20 32q4 3 8 0" stroke={OJO} strokeWidth="1.6" fill="none" strokeLinecap="round" /></g>
    );
    if (tipo === "fantasma") return (
      <g><path d="M24 8c8 0 13 6 13 14v18l-4-3-4 3-5-3-5 3-4-3-4 3V22C11 14 16 8 24 8z" fill={color} opacity="0.92" />
        <circle cx="19" cy="21" r="2.6" fill={OJO} /><circle cx="29" cy="21" r="2.6" fill={OJO} />
        <ellipse cx="24" cy="27" rx="3" ry="2" fill={OJO} opacity="0.75" /></g>
    );
    if (tipo === "buho") return (
      <g><ellipse cx="24" cy="28" rx="13" ry="14" fill={color} /><path d="M12 17l4-7 5 5zM36 17l-4-7-5 5z" fill={color} />
        <circle cx="19" cy="25" r="5" fill="#FFF6E2" /><circle cx="29" cy="25" r="5" fill="#FFF6E2" />
        <circle cx="19" cy="25" r="2.3" fill={OJO} /><circle cx="29" cy="25" r="2.3" fill={OJO} /><path d="M24 29l-3 3h6z" fill="#E0A44A" /></g>
    );
    if (tipo === "dragon") return (
      <g><ellipse cx="22" cy="30" rx="13" ry="10" fill={color} /><circle cx="33" cy="22" r="8" fill={color} />
        <path d="M14 22l-6-6 3 10z" fill={color} opacity="0.8" /><path d="M28 15l3-6 3 6z" fill={color} />
        <circle cx="35" cy="21" r="2.2" fill={OJO} /><path d="M9 32q-5 2-6 6" stroke={color} strokeWidth="3" fill="none" strokeLinecap="round" /></g>
    );
    if (tipo === "gato") return (
      <g><ellipse cx="23" cy="31" rx="12" ry="9" fill={color} /><circle cx="31" cy="22" r="8" fill={color} />
        <path d="M25 15l1-6 4 4zM37 15l-1-6-4 4z" fill={color} /><circle cx="29" cy="21" r="1.9" fill={OJO} /><circle cx="35" cy="21" r="1.9" fill={OJO} />
        <path d="M11 30q-6-2-8-8" stroke={color} strokeWidth="3" fill="none" strokeLinecap="round" /></g>
    );
    return null;
  };
  return (
    <svg width={tam} height={tam} viewBox="0 0 48 48">
      <g transform={flip}>
        {aura && <circle cx="24" cy="26" r="21" fill={acc.color} opacity="0.18" />}
        {cuerpo()}
        {acc?.tipo && !aura && <Accesorio tipo={acc.tipo} color={acc.color} />}
      </g>
    </svg>
  );
}

const GESTOS = { buho: "aletear", slime: "botar", gato: "estirar", dragon: "rugir", fantasma: "desvanecer" };
const FRASES = ["¡Vamos bien!", "Un ratito mas y descansas", "Estoy contigo", "¿Seguimos?", "Que bien lo haces", "Respira, no hay prisa", "¡Buen trabajo!"];

export default function Companero({ id = "ninguno", accesorio = "ninguno" }) {
  const def = COMPANEROS[id];
  const [x, setX] = useState(15);
  const [mirando, setMirando] = useState("der");
  const [andando, setAndando] = useState(true);
  const [frase, setFrase] = useState(null);
  const [saltando, setSaltando] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [pos, setPos] = useState(null);
  const [cayendo, setCayendo] = useState(false);
  const [caidaPx, setCaidaPx] = useState(0);
  const [caidaAltura, setCaidaAltura] = useState(0);
  const destino = useRef(70);
  const inicio = useRef(null);

  useEffect(() => {
    if (!def?.tipo || arrastrando || cayendo) return;
    let vivo = true;
    const t = setInterval(() => {
      if (!vivo) return;
      setX((actual) => {
        const d = destino.current;
        if (Math.abs(actual - d) < 1.2) {
          setAndando(false);
          setTimeout(() => {
            if (!vivo) return;
            const nuevo = 8 + Math.random() * 78;
            destino.current = nuevo;
            setMirando(nuevo > actual ? "der" : "izq");
            setAndando(true);
          }, 1600 + Math.random() * 3000);
          return actual;
        }
        return actual + (d > actual ? 0.35 : -0.35);
      });
    }, 60);
    return () => { vivo = false; clearInterval(t); };
  }, [def, arrastrando, cayendo]);

  if (!def?.tipo) return null;

  const onDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    inicio.current = { x: e.clientX, y: e.clientY, t: Date.now(), movido: false };
  };
  const onMove = (e) => {
    if (!inicio.current) return;
    const dx = e.clientX - inicio.current.x, dy = e.clientY - inicio.current.y;
    if (!inicio.current.movido && Math.hypot(dx, dy) < 8) return;
    inicio.current.movido = true;
    setArrastrando(true);
    setPos({ x: e.clientX, y: e.clientY });
  };
  const onUp = (e) => {
    const info = inicio.current;
    inicio.current = null;
    if (!info) return;

    if (!info.movido) {
      // Toque: reacciona
      setSaltando(true);
      setFrase(FRASES[Math.floor(Math.random() * FRASES.length)]);
      setTimeout(() => setSaltando(false), 700);
      setTimeout(() => setFrase(null), 2600);
      return;
    }
    // Soltar: cae EN VERTICAL desde la altura exacta a la que estaba, sin moverse en horizontal.
    // caidaPx = X ya centrada (misma cuenta que el arrastre); caidaAltura = cuanto baja hasta el suelo.
    const px = Math.min(window.innerWidth - 46, Math.max(6, e.clientX - 23));
    const pct = Math.min(92, Math.max(4, ((px + 23) / window.innerWidth) * 100));
    const bordeInferiorAlSoltar = e.clientY - 23 + 46; // borde de abajo del bicho donde lo soltaste
    const suelo = window.innerHeight - 6;              // donde debe aterrizar
    const alturaCaida = Math.max(0, suelo - bordeInferiorAlSoltar);

    setArrastrando(false);
    setPos(null);
    setCaidaPx(px);
    setCaidaAltura(alturaCaida);
    setCayendo(true);
    setTimeout(() => {
      setX(pct);
      destino.current = pct;
      setCayendo(false);
      setAndando(true);
    }, 620);
  };

  // Posicionamiento segun estado
  const estilo = cayendo
    ? { position: "fixed", left: caidaPx, bottom: 6, top: "auto", "--caida": `${caidaAltura}px` }
    : arrastrando && pos
    ? { position: "fixed", left: pos.x - 23, top: pos.y - 23, bottom: "auto" }
    : { position: "fixed", left: `${x}%`, bottom: 6, top: "auto" };

  const interactuando = arrastrando || cayendo || saltando || !!frase;

  return (
    <Box
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      sx={{
        ...estilo, zIndex: 30, cursor: arrastrando ? "grabbing" : "grab",
        touchAction: "none", userSelect: "none",
        // Semitransparente mientras pasea (para no tapar el texto), opaco al interactuar
        opacity: interactuando ? 1 : 0.55,
        transition: arrastrando ? "opacity .2s" : "left .06s linear, opacity .25s",
        animation: arrastrando ? "none"
          : cayendo ? "caer .62s cubic-bezier(.4,0,.5,1)"
          : saltando ? (GESTOS[def.tipo] || "brinco") + " .7s ease"
          : andando ? "andar .5s ease-in-out infinite"
          : "respirar 2.6s ease-in-out infinite",
        "&:hover": { opacity: 1 },
        "@keyframes andar": { "0%,100%": { transform: "translateY(0) rotate(-2deg)" }, "50%": { transform: "translateY(-4px) rotate(2deg)" } },
        "@keyframes respirar": { "0%,100%": { transform: "scale(1)" }, "50%": { transform: "scale(1.05)" } },
        "@keyframes brinco": { "0%,100%": { transform: "translateY(0) scale(1)" }, "35%": { transform: "translateY(-18px) scale(1.12)" }, "70%": { transform: "translateY(0) scale(0.95)" } },
        "@keyframes caer": {
          "0%": { transform: "translateY(calc(-1 * var(--caida, 40px)))" },
          "65%": { transform: "translateY(0)" },
          "80%": { transform: "translateY(-11px) scaleY(0.9)" },
          "92%": { transform: "translateY(0) scaleY(1.06)" },
          "100%": { transform: "translateY(0) scaleY(1)" },
        },
        "@keyframes aletear": { "0%,100%": { transform: "translateY(0) rotate(0)" }, "25%": { transform: "translateY(-10px) rotate(-6deg)" }, "50%": { transform: "translateY(-14px)" }, "75%": { transform: "translateY(-10px) rotate(6deg)" } },
        "@keyframes botar": { "0%,100%": { transform: "translateY(0) scaleY(1)" }, "30%": { transform: "translateY(0) scaleY(0.7) scaleX(1.2)" }, "60%": { transform: "translateY(-22px) scaleY(1.15) scaleX(0.9)" } },
        "@keyframes estirar": { "0%,100%": { transform: "scaleX(1) scaleY(1)" }, "40%": { transform: "scaleX(1.25) scaleY(0.85) translateX(6px)" }, "70%": { transform: "scaleX(0.95) scaleY(1.08)" } },
        "@keyframes rugir": { "0%,100%": { transform: "scale(1)" }, "30%": { transform: "scale(1.18) rotate(-3deg)" }, "55%": { transform: "scale(1.1) rotate(3deg)" } },
        "@keyframes desvanecer": { "0%,100%": { opacity: 1, transform: "translateY(0)" }, "50%": { opacity: 0.25, transform: "translateY(-12px)" } },
        filter: arrastrando ? "drop-shadow(0 10px 10px rgba(0,0,0,0.5))" : "drop-shadow(0 3px 5px rgba(0,0,0,0.4))",
      }}>
      {frase && (
        <Box sx={{ position: "absolute", bottom: "100%", left: "50%", transform: "translateX(-50%)", mb: 0.5, px: 1.2, py: 0.5,
          borderRadius: 2, whiteSpace: "nowrap", background: PALETTE.panel, border: `1px solid ${PALETTE.goldLine}`,
          boxShadow: "0 4px 12px rgba(0,0,0,0.4)", pointerEvents: "none" }}>
          <Typography variant="caption" sx={{ color: PALETTE.text }}>{frase}</Typography>
        </Box>
      )}
      <Sprite tipo={def.tipo} color={def.color} mirando={mirando} accesorio={accesorio} />
    </Box>
  );
}
