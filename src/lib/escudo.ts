import { BUCKET_ESCUDO } from "@/lib/avatar";
import { createClient } from "@/lib/supabase/client";

/** Sube la imagen ya recortada a la carpeta del capitán. */
export async function subirEscudo(userId: string, blob: Blob): Promise<{ ruta: string } | { error: string }> {
  const ruta = `${userId}/${Date.now()}.jpg`;
  const { error } = await createClient().storage.from(BUCKET_ESCUDO).upload(ruta, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  return error ? { error: "No se pudo subir la imagen. Revisa tu conexión e intenta de nuevo." } : { ruta };
}
