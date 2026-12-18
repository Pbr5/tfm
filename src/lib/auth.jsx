import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "./supabase";

const AuthCtx = createContext(null);

// --- Acreditacion por dominio de correo UC3M ---
// alumnos.uc3m.es -> alumno ; cualquier otro *.uc3m.es -> profesor ; fuera de UC3M -> no permitido
export function rolDeEmail(email) {
  const dom = (String(email).split("@")[1] || "").trim().toLowerCase();
  if (!dom) return null;
  if (dom === "alumnos.uc3m.es") return "alumno";
  if (dom === "uc3m.es" || dom.endsWith(".uc3m.es")) return "profesor";
  return null; // no es un correo de la UC3M
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(undefined);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setCargando(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) { setProfile(session === null ? null : undefined); return; }
    let vivo = true;
    supabase.from("profiles").select("*").eq("id", session.user.id).single()
      .then(({ data }) => { if (vivo) setProfile(data ?? null); });
    return () => { vivo = false; };
  }, [session]);

  // Registro con correo UC3M. El rol lo decide el dominio; el alumno aporta su NIA.
  // El perfil (nombre/apellidos/rol/nia) lo crea un trigger en la BD a partir de estos datos,
  // porque con confirmacion por correo activada no hay sesion todavia al registrarse.
  const signUp = async (email, password, { nombre, apellidos, nia } = {}) => {
    email = String(email || "").trim().toLowerCase();
    const rol = rolDeEmail(email);
    if (!rol) return { error: { message: "Usa tu correo de la UC3M (los alumnos @alumnos.uc3m.es; el profesorado, cualquier @uc3m.es)." } };
    if (rol === "alumno" && !String(nia || "").trim())
      return { error: { message: "Introduce tu NIA de la UC3M." } };

    // Para alumnos, comprobar que el NIA no este ya en uso (aviso amable; la BD lo garantiza igual)
    if (rol === "alumno") {
      const { data: libre, error: eLibre } = await supabase.rpc("nia_libre", { _nia: String(nia).trim() });
      if (!eLibre && libre === false) return { error: { message: "Ese NIA ya está registrado." } };
    }

    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: {
        data: { nombre, apellidos, nia: rol === "alumno" ? String(nia).trim() : null },
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) {
      const m = /already registered|already exists/i.test(error.message)
        ? "Ya existe una cuenta con ese correo." : error.message;
      return { error: { message: m } };
    }
    // needsConfirm = true cuando Supabase exige confirmar el correo (no hay sesion aun)
    return { data, rol, needsConfirm: !data.session };
  };

  // Login con correo + contrasena (todos).
  const signIn = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(email || "").trim().toLowerCase(), password,
    });
    if (error) {
      const m = /confirm/i.test(error.message)
        ? "Confirma tu correo antes de entrar (revisa tu email)."
        : "Correo o contraseña incorrectos.";
      return { error: { message: m } };
    }
    return { data };
  };

  const nombreCompleto = [profile?.nombre, profile?.apellidos].filter(Boolean).join(" ")
    || session?.user?.user_metadata?.nombre || "";

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    cargando,
    nombre: profile?.nombre || session?.user?.user_metadata?.nombre || "",
    apellidos: profile?.apellidos || "",
    nombreCompleto,
    email: profile?.email || session?.user?.email || "",
    nia: profile?.nia || null,
    esProfesor: profile?.rol === "profesor",
    signUp,
    signIn,
    signOut: () => supabase.auth.signOut(),
  };

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
