import { createTheme } from "@mui/material/styles";
import { PALETTE } from "./designTokens";

const DISPLAY = '"Fraunces", Georgia, serif';       // titulos (legibles)
const ARCANE = '"Cinzel", Georgia, serif';          // toques puntuales

// El tema se CONSTRUYE a partir de la PALETTE actual, para poder cambiar de paleta
// en caliente (ver lib/temaContext.jsx). Antes era un objeto fijo.
export function crearTheme(modo = "dark") {
  return createTheme({
    palette: {
      mode: modo,
      background: { default: PALETTE.twilight, paper: PALETTE.panel },
      primary: { main: PALETTE.lantern, contrastText: modo === "dark" ? "#2A1B08" : "#FFF8EA" },
      secondary: { main: PALETTE.sage, contrastText: modo === "dark" ? "#0E1B14" : "#F2FBF6" },
      text: { primary: PALETTE.text, secondary: PALETTE.textMuted },
      divider: PALETTE.goldLine,
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: '"Atkinson Hyperlegible", system-ui, sans-serif',
      h1: { fontFamily: DISPLAY, fontWeight: 600 },
      h2: { fontFamily: DISPLAY, fontWeight: 600 },
      h3: { fontFamily: DISPLAY, fontWeight: 600, letterSpacing: 0.2 },
      h4: { fontFamily: DISPLAY, fontWeight: 600, letterSpacing: 0.2 },
      h5: { fontFamily: DISPLAY, fontWeight: 600 },
      h6: { fontFamily: DISPLAY, fontWeight: 600 },
      subtitle2: { fontFamily: DISPLAY, fontWeight: 600 },
      overline: { fontFamily: ARCANE, fontWeight: 600, letterSpacing: 2 },
      button: { textTransform: "none", fontWeight: 700 },
    },
    components: {
      MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
      MuiButton: {
        styleOverrides: {
          root: { borderRadius: 10, paddingInline: 18 },
          containedPrimary: { boxShadow: `0 4px 16px ${PALETTE.lantern}33` },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: { backgroundImage: "none", background: PALETTE.panel, border: `1px solid ${PALETTE.goldLine}` },
        },
      },
      MuiChip: {
        styleOverrides: { root: { background: `${PALETTE.text}0f`, border: `1px solid ${PALETTE.goldLine}` } },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: { background: PALETTE.panel, border: `1px solid ${PALETTE.goldLine}`, fontSize: 12, color: PALETTE.text },
          arrow: { color: PALETTE.panel },
        },
      },
    },
  });
}

const theme = crearTheme();
export default theme;
