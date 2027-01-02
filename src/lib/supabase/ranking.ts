import type { FilaRanking, Puntaje } from "@/lib/ranking";
import { LISTA_JUEGOS } from "@/lib/labels";
import type { Juego, Profile, Team } from "@/lib/types";
import { createClient } from "./server";

type Fila = Puntaje & { game: Juego; team_id: string | null; player_id: string | null };

/** Puntos de todos los torneos, de un juego o de toda la comunidad. */
export async function getRanking({ juego, ver }: { juego?: Juego; ver?: "equipos" | "jugadores" }): Promise<FilaRanking[]> {
  const supabase = await createClient();
  let c = supabase.from("ranking").select("*").in("game", juego ? [juego] : LISTA_JUEGOS);
  if (ver === "equipos") c = c.not("team_id", "is", null);
  if (ver === "jugadores") c = c.not("player_id", "is", null);
  const { data } = await c.order("points", { ascending: false }).order("wins", { ascending: false }).order("losses").limit(100);
  const filas = (data ?? []) as Fila[];
  const teamIds = filas.flatMap((f) => (f.team_id ? [f.team_id] : [])), playerIds = filas.flatMap((f) => (f.player_id ? [f.player_id] : []));
  const [{ data: equipos }, { data: jugadores }] = await Promise.all([
    teamIds.length ? supabase.from("teams").select("id, name, tag, logo_url").in("id", teamIds) : Promise.resolve({ data: [] }),
    playerIds.length ? supabase.from("profiles").select("id, display_name, avatar_url").in("id", playerIds) : Promise.resolve({ data: [] }),
  ]);
  const eq = new Map(((equipos ?? []) as Pick<Team, "id" | "name" | "tag" | "logo_url">[]).map((e) => [e.id, e]));
  const ju = new Map(((jugadores ?? []) as Pick<Profile, "id" | "display_name" | "avatar_url">[]).map((p) => [p.id, p]));
  return filas.map((f) => {
    const e = f.team_id ? eq.get(f.team_id) : undefined, p = f.player_id ? ju.get(f.player_id) : undefined;
    return {
      clave: `${f.game}-${f.team_id ?? f.player_id}`, juego: f.game, wins: f.wins, losses: f.losses, titles: f.titles, points: f.points,
      href: e ? `/equipos/${e.id}` : p ? `/jugadores/${p.id}` : null, nombre: e ? `[${e.tag}] ${e.name}` : p?.display_name ?? "Jugador", equipo: e, avatar: p?.avatar_url ?? null,
    };
  });
}
