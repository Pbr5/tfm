import { Box } from "@mui/material";

// Guias con aire de clase de rol clasica. Dibujados a mano en SVG (sin ficheros externos).
// Cada uno usa su paleta propia para que se distingan de un vistazo.
const PIEL = "#E8C49A";
const OJO = "#2A1A1F";

function Cara({ sonrisa = true }) {
  return (
    <g>
      <circle cx="32" cy="30" r="2" fill={OJO} />
      <circle cx="44" cy="30" r="2" fill={OJO} />
      {sonrisa
        ? <path d="M33 36q5 4 10 0" stroke={OJO} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        : <path d="M34 37h8" stroke={OJO} strokeWidth="1.6" strokeLinecap="round" />}
    </g>
  );
}

export function SpriteGuia({ clase = "mago", tam = 84, animado = true }) {
  const comun = { width: tam, height: tam, viewBox: "0 0 76 88" };
  const flota = animado ? { animation: "guiaFlota 3.4s ease-in-out infinite" } : {};

  const cuerpos = {
    mago: (
      <g>
        <path d="M20 84c0-16 7-26 18-26s18 10 18 26z" fill="#5B4B8A" />
        <path d="M24 84c2-12 6-20 14-20s12 8 14 20z" fill="#6E5CA6" />
        <circle cx="38" cy="30" r="13" fill={PIEL} />
        <path d="M38 2L20 24h36z" fill="#4A3D75" />
        <ellipse cx="38" cy="24" rx="19" ry="3.5" fill="#4A3D75" />
        <circle cx="38" cy="9" r="2.2" fill="#F0C24B" />
        <path d="M58 44v34" stroke="#8A6A3B" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="58" cy="42" r="5" fill="#7FD8E8" opacity="0.9" />
        <Cara />
      </g>
    ),
    guerrero: (
      <g>
        <path d="M20 84c0-15 8-24 18-24s18 9 18 24z" fill="#8C3B3B" />
        <rect x="26" y="60" width="24" height="14" rx="3" fill="#A9A9B4" />
        <circle cx="38" cy="30" r="13" fill={PIEL} />
        <path d="M23 26a15 15 0 0 1 30 0z" fill="#B0B0BC" />
        <rect x="23" y="24" width="30" height="4" fill="#8E8E9B" />
        <path d="M60 40l4 4-16 22-5-4z" fill="#C9C9D4" />
        <circle cx="16" cy="56" r="10" fill="#7C4B2A" stroke="#A9A9B4" strokeWidth="2" />
        <Cara sonrisa={false} />
      </g>
    ),
    picaro: (
      <g>
        <path d="M21 84c0-15 7-24 17-24s17 9 17 24z" fill="#2F4A3C" />
        <path d="M21 62q17 8 34 0v6q-17 8-34 0z" fill="#25392E" />
        <circle cx="38" cy="30" r="13" fill={PIEL} />
        <path d="M22 28q16-14 32 0z" fill="#22362C" />
        <path d="M18 30q20-6 40 0" stroke="#22362C" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M56 46l6 6-4 4-6-6z" fill="#C9C9D4" />
        <Cara />
      </g>
    ),
    clerigo: (
      <g>
        <path d="M20 84c0-16 8-26 18-26s18 10 18 26z" fill="#D9CBA8" />
        <path d="M38 60v20M30 68h16" stroke="#C9A227" strokeWidth="3" strokeLinecap="round" />
        <circle cx="38" cy="30" r="13" fill={PIEL} />
        <path d="M25 24q13-10 26 0v3H25z" fill="#E8DCC0" />
        <circle cx="38" cy="16" r="4.5" fill="#F0D77A" />
        <Cara />
      </g>
    ),
    bardo: (
      <g>
        <path d="M20 84c0-15 8-24 18-24s18 9 18 24z" fill="#B5527A" />
        <circle cx="38" cy="30" r="13" fill={PIEL} />
        <path d="M23 25q15-12 30 0z" fill="#7A3B57" />
        <path d="M50 18l10-6-2 8z" fill="#F0C24B" />
        <ellipse cx="24" cy="62" rx="10" ry="12" fill="#C98A4B" />
        <path d="M24 50v-14" stroke="#8A6A3B" strokeWidth="3" strokeLinecap="round" />
        <path d="M20 58v10M24 57v12M28 58v10" stroke="#F5E6C8" strokeWidth="1" />
        <Cara />
      </g>
    ),
    druida: (
      <g>
        <path d="M20 84c0-16 8-26 18-26s18 10 18 26z" fill="#4A6B3A" />
        <circle cx="38" cy="30" r="13" fill={PIEL} />
        <path d="M24 26q14-12 28 0z" fill="#3B5730" />
        <path d="M26 20q4-8 12-8t12 8" stroke="#6FB58C" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="26" cy="19" r="3" fill="#8FD694" />
        <circle cx="50" cy="19" r="3" fill="#8FD694" />
        <path d="M58 40v40" stroke="#7A5A32" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M58 40q8-4 6-12" stroke="#6FB58C" strokeWidth="3" fill="none" strokeLinecap="round" />
        <Cara />
      </g>
    ),
  };

  return (
    <Box sx={{
      display: "flex", alignItems: "flex-end", justifyContent: "center",
      ...flota,
      "@keyframes guiaFlota": {
        "0%,100%": { transform: "translateY(0)" },
        "50%": { transform: "translateY(-4px)" },
      },
    }}>
      <svg {...comun}>{cuerpos[clase] || cuerpos.mago}</svg>
    </Box>
  );
}

export default SpriteGuia;
