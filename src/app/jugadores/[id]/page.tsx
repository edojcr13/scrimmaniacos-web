import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { quitarFotoDe } from "@/app/acciones";
import Avatar from "@/components/Avatar";
import Contacto from "@/components/Contacto";
import Estadisticas from "@/components/Estadisticas";
import SubmitButton from "@/components/SubmitButton";
import LocalTime from "@/components/LocalTime";
import GameBadge from "@/components/GameBadge";
import { buscador, personajesDe } from "@/lib/catalogo";
import { getFilasPersonajes } from "@/lib/supabase/personajes";
import { JUEGOS, PUESTOS, esJuego } from "@/lib/labels";
import type { Juego, PlayerContact, PlayerGame, PlayerHero, Profile, Puesto, Team } from "@/lib/types";

type Fila = { game: Juego; wins: number; losses: number; titles: number; points: number };

export default async function JugadorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: perfil } = await supabase.from("profiles").select("*, player_games(*, player_heroes(scope, hero, matches, win_rate, position))").eq("id", id).maybeSingle();
  if (!perfil) notFound();
  const p = perfil as unknown as Profile & { player_games: (PlayerGame & { player_heroes: PlayerHero[] })[] };

  const [{ data: membresias }, { data: ranking }, { data: contacto }, viewer, filas] = await Promise.all([
    supabase.from("team_members").select("role, team:teams(id, name, tag, game)").eq("user_id", id),
    supabase.from("ranking").select("game, wins, losses, titles, points").eq("player_id", id),
    supabase.from("player_contacts").select("*").eq("user_id", id).maybeSingle(),
    getViewer(),
    getFilasPersonajes(),
  ]);
  const equipos = (membresias ?? []) as unknown as { role: Puesto; team: Pick<Team, "id" | "name" | "tag" | "game"> }[];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="card flex flex-wrap items-center gap-5 p-6">
        <Avatar src={p.avatar_url} nombre={p.display_name} size={80} />
        <div className="space-y-1">
          <h1 className="titulo">{p.display_name}</h1>
          {p.username && <p className="text-sm text-suave">@{p.username}</p>}
          <p className="flex flex-wrap items-center gap-2 text-sm text-suave">
            {p.country}
          </p>
          <Contacto contacto={(contacto as unknown as PlayerContact | null) ?? undefined} conSesion={!!viewer} volver={`/jugadores/${id}`} />
        </div>
        {viewer?.profile.is_admin && viewer.user.id !== id && p.avatar_url && (
          <form action={quitarFotoDe} className="ml-auto">
            <input type="hidden" name="user_id" value={id} />
            <SubmitButton className="btn-peligro" confirmar={`¿Quitar la foto de ${p.display_name}?`}>Quitar foto</SubmitButton>
          </form>
        )}
      </div>

      {p.bio && <p className="card p-6 text-sm whitespace-pre-line">{p.bio}</p>}

      {p.player_games.filter((g) => esJuego(g.game)).map((g) => (
        <section key={g.game} data-juego={g.game} className="card border-t-4 border-t-acento p-6">
          <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <h2 className="font-semibold">{JUEGOS[g.game].nombre}</h2>
            {g.role && <span className="text-sm text-acento">{JUEGOS[g.game].roles[g.role]}</span>}
            {g.game_id && <span className="font-mono text-sm text-suave">{g.game_id}</span>}
            {g.clan && <span className="text-sm text-suave">Clan {g.clan}</span>}
            {g.looking_for_team && <span className="rounded bg-emerald-400 px-2 py-0.5 text-xs font-bold text-black">Busca equipo</span>}
            {viewer?.user.id === id && <Link href={`/${g.game}/ficha`} className="ml-auto text-sm text-acento hover:underline">Editar</Link>}
          </div>
          <div className="grid gap-8 sm:grid-cols-2">
            {(["temporada", "general"] as const).map((a) => (
              <Estadisticas key={a} ambito={a} ficha={g} heroes={g.player_heroes} personajes={JUEGOS[g.game].personajes} buscar={buscador(personajesDe(g.game, filas))} />
            ))}
          </div>
          <p className="mt-4 text-xs text-suave">Actualizada el <LocalTime iso={g.updated_at} conHora={false} />.</p>
        </section>
      ))}

      <section className="card p-6">
        <h2 className="mb-3 font-semibold">Equipos</h2>
        {equipos.length ? (
          <ul className="space-y-2">
            {equipos.map((m) => (
              <li key={m.team.id} className="flex items-center gap-2 text-sm">
                <GameBadge game={m.team.game} />
                <Link href={`/equipos/${m.team.id}`} className="font-semibold hover:text-acento">[{m.team.tag}] {m.team.name}</Link>
                <span className="text-suave">· {PUESTOS[m.role]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-suave">Todavía no pertenece a ningún equipo.</p>
        )}
      </section>

      <section className="card p-6">
        <h2 className="mb-3 font-semibold">Estadísticas individuales en torneos</h2>
        {ranking?.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {(ranking as Fila[]).filter((r) => esJuego(r.game)).map((r) => (
              <li key={r.game} className="rounded-lg bg-fondo p-4 text-sm">
                <p className="font-semibold">{JUEGOS[r.game].nombre}</p>
                <p className="text-suave">{r.wins}V · {r.losses}D · {r.titles} títulos · <span className="text-acento">{r.points} pts</span></p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-suave">Aún no tiene partidas oficiales en torneos individuales.</p>
        )}
      </section>
    </div>
  );
}
