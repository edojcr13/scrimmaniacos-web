import { BUCKET_PERSONAJES, clave } from "@/lib/catalogo";
import { createClient } from "@/lib/supabase/client";
import type { Juego } from "@/lib/types";

/** Lado de la imagen guardada. Las fichas de Pokémon la muestran grande. */
export const ladoDe = (juego: Juego) => (juego === "champions" ? 400 : 192);

/** Recorta sola la imagen en un cuadrado: al centro, o más arriba si es alta, donde suele estar la cara. */
export async function aCuadrado(archivo: Blob, tam: number): Promise<Blob> {
  const m = await createImageBitmap(archivo);
  const lado = Math.min(m.width, m.height);
  const c = document.createElement("canvas");
  c.width = c.height = tam;
  c.getContext("2d")!.drawImage(m, (m.width - lado) / 2, (m.height - lado) * 0.15, lado, lado, 0, 0, tam, tam);
  m.close();
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/webp", 0.88));
  if (!blob) throw new Error("Tu navegador no pudo preparar la imagen.");
  return blob;
}

export async function subir(juego: Juego, blob: Blob) {
  const ruta = `${juego}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${blob.type === "image/png" ? "png" : "webp"}`;
  const { error } = await createClient().storage.from(BUCKET_PERSONAJES).upload(ruta, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (error) throw new Error("No se pudo subir la imagen. Revisa tu conexión e intenta de nuevo.");
  return ruta;
}

export const borrarSubidas = (rutas: string[]) => createClient().storage.from(BUCKET_PERSONAJES).remove(rutas);

const plano = (s: string) => clave(s).replace(/[^a-z0-9]/g, "");

/** Adivina el personaje por el nombre del archivo: "hou-yi.png" es Hou Yi. */
export function adivinar(archivo: string, nombres: string[]) {
  const a = plano(archivo.replace(/\.[^.]+$/, ""));
  return nombres.find((n) => plano(n) === a)
    ?? nombres.filter((n) => plano(n).length > 2 && a.includes(plano(n))).sort((x, y) => plano(y).length - plano(x).length)[0]
    ?? "";
}
