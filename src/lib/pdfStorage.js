import { supabase } from "./supabase";

// Sube un PDF a la carpeta del usuario y devuelve su ruta interna
export async function subirPDF(file, userId) {
  const id = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36);
  const ruta = `${userId}/${id}.pdf`;
  const { error } = await supabase.storage.from("pdfs").upload(ruta, file, {
    contentType: "application/pdf",
    upsert: false,
  });
  if (error) throw error;
  return ruta;
}

// URL firmada temporal para leer/mostrar un PDF privado (1 hora)
export async function urlFirmadaPDF(ruta) {
  if (!ruta) return null;
  const { data, error } = await supabase.storage.from("pdfs").createSignedUrl(ruta, 3600);
  if (error) { console.error(error); return null; }
  return data?.signedUrl || null;
}

export async function borrarPDF(ruta) {
  if (!ruta) return;
  await supabase.storage.from("pdfs").remove([ruta]);
}
