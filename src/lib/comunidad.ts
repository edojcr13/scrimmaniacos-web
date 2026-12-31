export type Canal = { canal: string; nota: string };
export type Config = { discord: { codigo: string } | null; twitch: { canales: Canal[] }; bot: { nombre: string; saludo: string; activo: boolean; propias: { p: string; r: string }[] } };

export const BOT: Config["bot"] = { nombre: "MANNY", saludo: "¡Hola! Soy MANNY. Pregúntame por torneos, scrims, héroes, Pokémon o cómo usar la página.", activo: true, propias: [] };
export const MAX_CANALES = 8;
export const MAX_PROPIAS = 40;

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const lista = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

/** Código de una invitación de Discord, venga como enlace o suelto. */
export const codigoDiscord = (v: string) => /^(?:(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord\.com\/invite)\/)?([A-Za-z0-9-]{2,40})\/?(?:\?.*)?$/.exec(v.trim())?.[1] ?? null;
/** Nombre de un canal de Twitch, venga como enlace o suelto. */
export const canalTwitch = (v: string) => /^(?:(?:https?:\/\/)?(?:(?:www|m)\.)?twitch\.tv\/|@)?([A-Za-z0-9_]{3,25})\/?(?:\?.*)?$/.exec(v.trim())?.[1].toLowerCase() ?? null;
export const urlDiscord = (codigo: string) => `https://discord.gg/${codigo}`;

export function limpiarConfig<K extends keyof Config>(clave: K, v: Record<string, unknown> | null | undefined): Config[K] {
  const x = v ?? {};
  if (clave === "discord") { const c = codigoDiscord(texto(x.codigo, 200)); return (c ? { codigo: c } : null) as Config[K]; }
  if (clave === "twitch") {
    const vistos = new Set<string>();
    return { canales: lista(x.canales).flatMap((c) => { const n = canalTwitch(texto(c.canal, 100)); return n && !vistos.has(n) && vistos.add(n) ? [{ canal: n, nota: texto(c.nota, 60) }] : []; }).slice(0, MAX_CANALES) } as Config[K];
  }
  return { nombre: texto(x.nombre, 24) || BOT.nombre, saludo: texto(x.saludo, 200) || BOT.saludo, activo: x.activo !== false, propias: lista(x.propias).map((q) => ({ p: texto(q.p, 150), r: texto(q.r, 600) })).filter((q) => q.p && q.r).slice(0, MAX_PROPIAS) } as Config[K];
}
