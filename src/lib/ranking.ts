import type { Juego, Match, Registration } from "./types";

export const PUNTOS = { victoria: 3, titulo: 10 };
export type Puntaje = { wins: number; losses: number; titles: number; points: number };
export type FilaRanking = Puntaje & {
  clave: string; href: string | null; nombre: string; juego?: Juego;
  equipo?: { tag: string; logo_url: string | null }; avatar?: string | null;
};

/** Tabla de un solo torneo, solo con inscripciones formalizadas y con las mismas reglas del ranking general. Los pases directos no suman. */
export function tablaTorneo(partidas: Match[], inscritos: Registration[], campeon: string | null): FilaRanking[] {
  const t = new Map(inscritos.map((r) => [r.id, { wins: 0, losses: 0, dif: 0 }]));
  for (const m of partidas) {
    if (m.status !== "confirmado" || !m.a_id || !m.b_id || !m.winner_id) continue;
    const a = t.get(m.a_id), b = t.get(m.b_id), dif = (m.score_a ?? 0) - (m.score_b ?? 0), ganaA = m.winner_id === m.a_id;
    if (a) { a.dif += dif; if (ganaA) a.wins++; else a.losses++; }
    if (b) { b.dif -= dif; if (ganaA) b.losses++; else b.wins++; }
  }
  return inscritos
    .map((r) => {
      const { wins, losses, dif } = t.get(r.id)!, titles = r.id === campeon ? 1 : 0;
      return {
        dif, fila: {
          clave: r.id, wins, losses, titles, points: wins * PUNTOS.victoria + titles * PUNTOS.titulo,
          href: r.team ? `/equipos/${r.team.id}` : r.player ? `/jugadores/${r.player.id}` : null,
          nombre: r.team ? `[${r.team.tag}] ${r.team.name}` : r.player?.display_name ?? "Retirado",
          equipo: r.team ?? undefined, avatar: r.player?.avatar_url ?? null,
        } satisfies FilaRanking,
      };
    })
    .sort((x, y) => y.fila.points - x.fila.points || x.fila.losses - y.fila.losses || y.dif - x.dif || x.fila.nombre.localeCompare(y.fila.nombre))
    .map((x) => x.fila);
}
