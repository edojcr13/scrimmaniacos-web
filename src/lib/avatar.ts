import { SUPABASE_URL } from "./supabase/env";

export const BUCKET_AVATAR = "avatares";

export const BUCKET_ESCUDO = "escudos";
export const urlEscudo = (ruta: string) => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET_ESCUDO}/${ruta}`;

/** La foto puede venir de Google, Discord o Twitch (dirección completa) o haberse subido aquí (ruta). */
export function urlAvatar(valor: string) {
  return /^https?:/.test(valor) ? valor : `${SUPABASE_URL}/storage/v1/object/public/${BUCKET_AVATAR}/${valor}`;
}
