import { useState, useEffect } from "react";
import {
  Typography, Box, Button, Stack, IconButton, Tooltip, Chip, Badge, Menu, MenuItem,
  Drawer, List, ListItemButton, ListItemText, Divider,
  Dialog, DialogTitle, DialogContent, DialogActions,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import LogoutIcon from "@mui/icons-material/Logout";
import MenuIcon from "@mui/icons-material/MenuRounded";
import MonetizationOnIcon from "@mui/icons-material/MonetizationOnRounded";
import LocalFireDepartmentIcon from "@mui/icons-material/LocalFireDepartmentRounded";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { PALETTE } from "../designTokens";
import { useAuth } from "../lib/auth";
import { obtenerIA } from "../lib/iaConfig";
import OnboardingIA from "./OnboardingIA";
import NotificationsIcon from "@mui/icons-material/NotificationsRounded";
import { misNotificaciones, contarNoLeidas, marcarLeida, marcarTodasLeidas } from "../lib/notificaciones";
import { misClases } from "../lib/clases";
import { useProgreso } from "../lib/progresoContext";
import Companero from "./Companero";

function Emblema() {
  return (
    <Box component="svg" width={26} height={26} viewBox="0 0 24 24" sx={{ color: PALETTE.lantern, flexShrink: 0, display: "block" }}>
      <path transform="translate(0,0.6)" d="M12 1l2.3 7.7L22 11l-7.7 2.3L12 21l-2.3-7.7L2 11l7.7-2.3z" fill="currentColor" />
    </Box>
  );
}

export default function Layout() {
  const nav = useNavigate();
  const { user, nombre, esProfesor, signOut } = useAuth();
  const [sinIA, setSinIA] = useState(!obtenerIA());
  const [noLeidas, setNoLeidas] = useState(0);
  const [notifs, setNotifs] = useState([]);
  const [anchorNotif, setAnchorNotif] = useState(null);
  useEffect(() => {
    if (!user) return;
    let vivo = true;
    const refrescar = async () => { const c = await contarNoLeidas(); if (vivo) setNoLeidas(c); };
    refrescar();
    const t = setInterval(refrescar, 30000);
    return () => { vivo = false; clearInterval(t); };
  }, [user]);
  const abrirNotifs = async (e) => { setAnchorNotif(e.currentTarget); setNotifs(await misNotificaciones()); };
  const abrirNotif = async (n) => {
    setAnchorNotif(null);
    if (!n.leida) { await marcarLeida(n.id); setNoLeidas((x) => Math.max(0, x - 1)); }
    if (n.clase_id) navegar(`/foro/${n.clase_id}`);
  };
  const leerTodas = async () => { await marcarTodasLeidas(); setNoLeidas(0); setNotifs((ns) => ns.map((n) => ({ ...n, leida: true }))); };
  const navegar = useNavigate();
  const [pickerAbierto, setPickerAbierto] = useState(false);
  const [clasesProf, setClasesProf] = useState([]);
  const abrirPicker = async () => {
    setPickerAbierto(true);
    try { setClasesProf(await misClases()); } catch { setClasesProf([]); }
  };
  const irACrear = (claseId) => { setPickerAbierto(false); setMenuAbierto(false); navegar(`/profesor/clase/${claseId}?crear=1`); };
  // Alumno: preparar examen propio necesita SU clave de IA. Si no la tiene, avisamos antes.
  const [avisoExamen, setAvisoExamen] = useState(false);
  const irAExamen = () => {
    setMenuAbierto(false);
    if (obtenerIA()) navegar("/nueva");
    else setAvisoExamen(true);
  };
  const { progreso, nivel } = useProgreso();
  const [menuAbierto, setMenuAbierto] = useState(false);

  const links = [
    { to: "/", label: "Aventuras", end: true },
    { to: "/planificador", label: "Planificador" },
    ...(esProfesor ? [{ to: "/profesor", label: "Profesor" }] : []),
    { to: "/foro", label: "Foro" },
    { to: "/perfil", label: "Perfil" },
    { to: "/personalizar", label: "Personalizar" },
    { to: "/tienda", label: "Tienda" },
  ];

  const salir = async () => {
    await signOut();
    nav("/login");
  };

  // Clave de IA OBLIGATORIA solo para el PROFESOR (genera todo el contenido con su clave).
  // El alumno estudia las aventuras ya generadas sin clave; solo la necesita para preparar examen.
  if (esProfesor && sinIA) return <OnboardingIA onListo={() => setSinIA(false)} />;

  return (
    <Box sx={{
      height: "100vh", display: "flex", flexDirection: "column",
      background: `radial-gradient(1100px 520px at 50% -25%, ${PALETTE.horizon}, ${PALETTE.twilight} 60%)`,
    }}>
      <Box component="header" sx={{
        flexShrink: 0, height: { xs: 64, md: 76 }, display: "flex", alignItems: "center", gap: 1,
        px: { xs: 2, md: 3.5 }, overflow: "hidden",
        background: `${PALETTE.panel}CC`, backdropFilter: "blur(10px)", borderBottom: `1px solid ${PALETTE.lantern}22`,
      }}>
        <IconButton onClick={() => setMenuAbierto(true)} aria-label="Menu"
          sx={{ color: PALETTE.text, display: { xs: "inline-flex", sm: "none" }, flexShrink: 0 }}>
          <MenuIcon />
        </IconButton>

        <Box component={NavLink} to="/" sx={{ display: "flex", alignItems: "center", gap: 1.2, textDecoration: "none", flexShrink: 0, outline: "none" }}>
          <Emblema />
          <Typography sx={{ fontFamily: '"Fraunces", serif', fontWeight: 600, fontSize: { xs: 18, md: 21 }, color: PALETTE.text, letterSpacing: 0.3, whiteSpace: "nowrap" }}>
            Estudio <Box component="span" sx={{ color: PALETTE.lantern }}>RPG</Box>
          </Typography>
        </Box>

        <Box sx={{ display: { xs: "none", sm: "flex" }, alignItems: "center", gap: 0.5, ml: { xs: 1, md: 2 }, flexShrink: 0 }}>
          {links.map((l) => (
            <Button key={l.to} component={NavLink} to={l.to} end={l.end} disableRipple
              sx={{
                color: PALETTE.textMuted, fontWeight: 600, borderRadius: 0, minWidth: "auto",
                px: 1.2, borderBottom: "2px solid transparent", whiteSpace: "nowrap", flexShrink: 0,
                "&:hover": { color: PALETTE.text, background: "transparent" },
                "&.active": { color: PALETTE.text, borderBottomColor: PALETTE.lantern },
              }}>
              {l.label}
            </Button>
          ))}
        </Box>

        <Box sx={{ flex: 1, minWidth: 8 }} />

        {/* Cluster derecho: centrado vertical garantizado */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexShrink: 0 }}>
          {progreso && (
            <>
              <Chip size="small" label={`Nv ${nivel}`}
                sx={{ background: `${PALETTE.lantern}22`, border: `1px solid ${PALETTE.lantern}55`, fontWeight: 700 }} />
              <Chip size="small" icon={<MonetizationOnIcon sx={{ color: PALETTE.lantern + " !important" }} />}
                label={progreso.monedas} sx={{ background: "#F2E9D80f", display: { xs: "none", sm: "inline-flex" } }} />
              {progreso.racha > 0 && (
                <Chip size="small" icon={<LocalFireDepartmentIcon sx={{ color: "#E88A5A !important" }} />}
                  label={progreso.racha} sx={{ background: "#F2E9D80f", display: { xs: "none", lg: "inline-flex" } }} />
              )}
            </>
          )}

          {esProfesor ? (
            <Button onClick={abrirPicker} variant="contained" startIcon={<AddIcon />}
              sx={{ flexShrink: 0, whiteSpace: "nowrap", height: 38, display: { xs: "none", sm: "inline-flex" } }}>
              Nueva
            </Button>
          ) : (
            <Button onClick={irAExamen} variant="contained" startIcon={<AddIcon />}
              sx={{ flexShrink: 0, whiteSpace: "nowrap", height: 38, display: { xs: "none", sm: "inline-flex" } }}>
              Nueva
            </Button>
          )}

          {user && (
            <>
              <Tooltip title="Notificaciones">
                <IconButton onClick={abrirNotifs} sx={{ color: PALETTE.textMuted, flexShrink: 0 }} aria-label="Notificaciones">
                  <Badge badgeContent={noLeidas} color="error"><NotificationsIcon fontSize="small" /></Badge>
                </IconButton>
              </Tooltip>
              <Menu anchorEl={anchorNotif} open={!!anchorNotif} onClose={() => setAnchorNotif(null)}
                slotProps={{ paper: { sx: { maxWidth: 340, maxHeight: 440 } } }}>
                <Box sx={{ px: 2, py: 1, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <Typography variant="subtitle2">Notificaciones</Typography>
                  {noLeidas > 0 && <Button size="small" onClick={leerTodas}>Marcar leídas</Button>}
                </Box>
                {notifs.length === 0 ? (
                  <MenuItem disabled><Typography variant="body2" color="text.secondary">No tienes notificaciones</Typography></MenuItem>
                ) : notifs.map((n) => (
                  <MenuItem key={n.id} onClick={() => abrirNotif(n)}
                    sx={{ whiteSpace: "normal", background: n.leida ? "transparent" : `${PALETTE.lantern}14`, maxWidth: 340 }}>
                    <Box>
                      <Typography variant="body2">{n.texto}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {new Date(n.creado).toLocaleString("es-ES", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </Typography>
                    </Box>
                  </MenuItem>
                ))}
              </Menu>
              {nombre && (
                <Typography variant="body2" sx={{ color: PALETTE.text, whiteSpace: "nowrap", ml: 0.5, display: { xs: "none", lg: "flex" }, alignItems: "center" }}>
                  Bienvenid@,&nbsp;<Box component="span" sx={{ color: PALETTE.lantern, fontWeight: 700 }}>{nombre}</Box>
                </Typography>
              )}
              <Tooltip title="Cerrar sesion">
                <IconButton onClick={salir} sx={{ color: PALETTE.textMuted, flexShrink: 0 }} aria-label="Cerrar sesion">
                  <LogoutIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </>
          )}
        </Box>
      </Box>

      {/* Menu lateral para movil */}
      <Drawer anchor="left" open={menuAbierto} onClose={() => setMenuAbierto(false)}
        slotProps={{ paper: { sx: { width: 260, background: PALETTE.panel, borderRight: `1px solid ${PALETTE.goldLine}` } } }}>
        <Box sx={{ p: 2, display: "flex", alignItems: "center", gap: 1 }}>
          <Emblema />
          <Typography sx={{ fontFamily: '"Fraunces", serif', fontWeight: 600, fontSize: 20 }}>
            Estudio <Box component="span" sx={{ color: PALETTE.lantern }}>RPG</Box>
          </Typography>
        </Box>
        {nombre && (
          <Typography variant="body2" sx={{ px: 2, pb: 1, color: PALETTE.textMuted }}>
            Bienvenid@, <Box component="span" sx={{ color: PALETTE.lantern }}>{nombre}</Box>
          </Typography>
        )}
        <Divider sx={{ borderColor: PALETTE.goldLine }} />
        <List>
          {links.map((l) => (
            <ListItemButton key={l.to} component={NavLink} to={l.to} end={l.end}
              onClick={() => setMenuAbierto(false)}
              sx={{ "&.active": { background: `${PALETTE.lantern}18`, borderLeft: `3px solid ${PALETTE.lantern}` } }}>
              <ListItemText primary={l.label} />
            </ListItemButton>
          ))}
          {esProfesor ? (
            <ListItemButton onClick={() => { setMenuAbierto(false); abrirPicker(); }}>
              <AddIcon sx={{ mr: 1, color: PALETTE.lantern }} />
              <ListItemText primary="Nueva aventura" />
            </ListItemButton>
          ) : (
            <ListItemButton onClick={irAExamen}>
              <AddIcon sx={{ mr: 1, color: PALETTE.lantern }} />
              <ListItemText primary="Preparar examen" />
            </ListItemButton>
          )}
        </List>
        <Divider sx={{ borderColor: PALETTE.goldLine }} />
        <List>
          <ListItemButton onClick={() => { setMenuAbierto(false); salir(); }}>
            <LogoutIcon sx={{ mr: 1, color: PALETTE.textMuted }} fontSize="small" />
            <ListItemText primary="Cerrar sesion" />
          </ListItemButton>
        </List>
      </Drawer>

      <Companero id={progreso?.equipado?.companero || "ninguno"} accesorio={progreso?.equipado?.accesorio || "ninguno"} />

      <Box component="main" sx={{ flex: 1, minHeight: 0, overflow: "auto" }}>
        <Outlet />

      {/* Aviso al alumno: preparar examen propio necesita su clave de IA */}
      <Dialog open={avisoExamen} onClose={() => setAvisoExamen(false)} maxWidth="sm" fullWidth
        scroll="body">
        <DialogContent sx={{ p: 0 }}>
          <OnboardingIA embebido contexto="examen"
            onListo={() => { setAvisoExamen(false); navegar("/nueva"); }}
            onCancelar={() => setAvisoExamen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={pickerAbierto} onClose={() => setPickerAbierto(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontFamily: '"Fraunces", serif' }}>¿Para qué clase?</DialogTitle>
        <DialogContent>
          {clasesProf.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              Aún no tienes clases. Crea una primero en la sección <b>Profesor</b>.
            </Typography>
          ) : (
            <Stack spacing={1}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Elige la clase a la que asignar la aventura:
              </Typography>
              {clasesProf.map((c) => (
                <Button key={c.id} variant="outlined" onClick={() => irACrear(c.id)}
                  sx={{ justifyContent: "space-between", textTransform: "none" }}>
                  <span>{c.nombre}</span>
                  <span style={{ opacity: 0.6, fontSize: 12 }}>{c.codigo}</span>
                </Button>
              ))}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPickerAbierto(false)}>Cancelar</Button>
          {clasesProf.length === 0 && (
            <Button variant="contained" onClick={() => { setPickerAbierto(false); navegar("/profesor"); }}>Ir a Profesor</Button>
          )}
        </DialogActions>
      </Dialog>
      </Box>
    </Box>
  );
}
