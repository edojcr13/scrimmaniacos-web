export type Canal = { canal: string; nota: string };
/** Redes que se pueden enlazar, con los dominios que acepta cada una. */
export const REDES = {
  instagram: { nombre: "Instagram", que: "Fotos y anuncios", sitios: ["instagram.com"] },
  tiktok: { nombre: "TikTok", que: "Clips y jugadas", sitios: ["tiktok.com"] },
  facebook: { nombre: "Facebook", que: "Grupo de la comunidad", sitios: ["facebook.com", "fb.com"] },
  youtube: { nombre: "YouTube", que: "Videos y repeticiones", sitios: ["youtube.com", "youtu.be"] },
} as const;
export type Red = keyof typeof REDES;
export const LISTA_REDES = Object.keys(REDES) as Red[];
export type Config = { redes: Partial<Record<Red, string>>; discord: { codigo: string } | null; twitch: { canales: Canal[] }; bot: { nombre: string; saludo: string; activo: boolean; propias: { p: string; r: string }[] } };

export const BOT: Config["bot"] = { nombre: "MANNY", saludo: "¡Hola! Soy MANNY. Pregúntame por torneos, scrims, héroes, Pokémon o cómo usar la página.", activo: true, propias: [] };
export const MAX_CANALES = 8;
export const MAX_PROPIAS = 40;

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const lista = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

/** Código de una invitación de Discord, venga como enlace o suelto. */
export const codigoDiscord = (v: string) => /^(?:(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord\.com\/invite)\/)?([A-Za-z0-9-]{2,40})\/?(?:\?.*)?$/.exec(v.trim())?.[1] ?? null;
/** Nombre de un canal de Twitch, venga como enlace o suelto. */
export const canalTwitch = (v: string) => /^(?:(?:https?:\/\/)?(?:(?:www|m)\.)?twitch\.tv\/|@)?([A-Za-z0-9_]{3,25})\/?(?:\?.*)?$/.exec(v.trim())?.[1].toLowerCase() ?? null;
/** Enlace seguro a una red, solo si lleva a su propio sitio. */
export function urlRed(red: Red, v: string) {
  try {
    const u = new URL(/^https?:\/\//i.test(v.trim()) ? v.trim() : `https://${v.trim()}`), h = u.hostname.toLowerCase();
    if (!REDES[red].sitios.some((s) => h === s || h.endsWith(`.${s}`)) || u.pathname.length < 2 || u.username || u.port) return null;
    return `https://${h}${u.pathname}${red === "facebook" && u.pathname === "/profile.php" ? u.search : ""}`.slice(0, 200);
  } catch {
    return null;
  }
}
export const urlDiscord = (codigo: string) => `https://discord.gg/${codigo}`;

export function limpiarConfig<K extends keyof Config>(clave: K, v: Record<string, unknown> | null | undefined): Config[K] {
  const x = v ?? {};
  if (clave === "discord") { const c = codigoDiscord(texto(x.codigo, 200)); return (c ? { codigo: c } : null) as Config[K]; }
  if (clave === "redes") return Object.fromEntries(LISTA_REDES.flatMap((r) => { const u = urlRed(r, texto(x[r], 300)); return u ? [[r, u]] : []; })) as Config[K];
  if (clave === "twitch") {
    const vistos = new Set<string>();
    return { canales: lista(x.canales).flatMap((c) => { const n = canalTwitch(texto(c.canal, 100)); return n && !vistos.has(n) && vistos.add(n) ? [{ canal: n, nota: texto(c.nota, 60) }] : []; }).slice(0, MAX_CANALES) } as Config[K];
  }
  return { nombre: texto(x.nombre, 24) || BOT.nombre, saludo: texto(x.saludo, 200) || BOT.saludo, activo: x.activo !== false, propias: lista(x.propias).map((q) => ({ p: texto(q.p, 150), r: texto(q.r, 600) })).filter((q) => q.p && q.r).slice(0, MAX_PROPIAS) } as Config[K];
}
