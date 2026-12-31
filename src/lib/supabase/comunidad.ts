import { unstable_cache } from "next/cache";
import { cache } from "react";
import { limpiarConfig, type Canal, type Config } from "@/lib/comunidad";
import { createClient } from "./server";

export const getConfig = cache(async (): Promise<Config> => {
  const supabase = await createClient();
  const { data } = await supabase.from("site_config").select("key, value");
  const de = (k: string) => (data ?? []).find((f) => f.key === k)?.value as Record<string, unknown> | undefined;
  return { redes: limpiarConfig("redes", de("redes")), discord: limpiarConfig("discord", de("discord")), twitch: limpiarConfig("twitch", de("twitch")), bot: limpiarConfig("bot", de("bot")) };
});

/** Twitch redirige la miniatura del directo cuando el canal no está transmitiendo. */
const transmite = unstable_cache(async (canal: string) => {
  try {
    const r = await fetch(`https://static-cdn.jtvnw.net/previews-ttv/live_user_${canal}-320x180.jpg`, { method: "HEAD", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(2500) });
    return r.status === 200;
  } catch {
    return false;
  }
}, ["twitch-en-vivo"], { revalidate: 60 });

export const getEnVivo = cache(async (): Promise<(Canal & { vivo: boolean })[]> => {
  const { twitch } = await getConfig();
  return Promise.all(twitch.canales.map(async (c) => ({ ...c, vivo: await transmite(c.canal) })));
});

export type Servidor = { nombre: string; icono: string | null; miembros: number; enLinea: number; vence: string | null; voz: { nombre: string; gente: number }[] };

/** Datos públicos del servidor. Los canales de voz solo llegan si el servidor activó su widget. */
export async function consultarDiscord(codigo: string): Promise<Servidor | "invalida" | null> {
  const pedir = (ruta: string) => fetch(`https://discord.com/api/v10/${ruta}`, { cache: "no-store", signal: AbortSignal.timeout(3000) });
  try {
    const r = await pedir(`invites/${encodeURIComponent(codigo)}?with_counts=true&with_expiration=true`);
    if (r.status === 404) return "invalida";
    if (!r.ok) return null;
    const i = (await r.json()) as { guild?: { id: string; name: string; icon: string | null }; approximate_member_count?: number; approximate_presence_count?: number; expires_at?: string | null };
    if (!i.guild) return "invalida";
    let voz: Servidor["voz"] = [];
    try {
      const w = await pedir(`guilds/${i.guild.id}/widget.json`);
      if (w.ok) {
        const d = (await w.json()) as { channels?: { id: string; name: string; position: number }[]; members?: { channel_id?: string }[] };
        voz = (d.channels ?? []).sort((a, b) => a.position - b.position).slice(0, 12).map((c) => ({ nombre: c.name, gente: (d.members ?? []).filter((m) => m.channel_id === c.id).length }));
      }
    } catch { /* El widget es opcional. */ }
    return { nombre: i.guild.name, icono: i.guild.icon ? `https://cdn.discordapp.com/icons/${i.guild.id}/${i.guild.icon}.webp?size=128` : null, miembros: i.approximate_member_count ?? 0, enLinea: i.approximate_presence_count ?? 0, vence: i.expires_at ?? null, voz };
  } catch {
    return null;
  }
}
const discordGuardado = unstable_cache(consultarDiscord, ["discord-servidor"], { revalidate: 120 });
export async function getDiscord() {
  const { discord } = await getConfig();
  if (!discord) return null;
  const s = await discordGuardado(discord.codigo);
  return { codigo: discord.codigo, servidor: s === "invalida" ? null : s };
}
