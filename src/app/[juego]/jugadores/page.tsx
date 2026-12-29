import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import Avatar from "@/components/Avatar";
import Contacto from "@/components/Contacto";
import Estadisticas from "@/components/Estadisticas";
import Vacio from "@/components/Vacio";
import { buscador, personajesDe } from "@/lib/catalogo";
import { getFilasPersonajes } from "@/lib/supabase/personajes";
import { JUEGOS, PAISES, esJuego } from "@/lib/labels";
import type { Ambito, PlayerContact, PlayerGame, PlayerHero, Profile, Team } from "@/lib/types";
import FiltroPersonaje from "./FiltroPersonaje";

export const metadata: Metadata = { title: "Jugadores" };

type Fila = PlayerGame & {
  player_heroes: PlayerHero[];
  profile: Pick<Profile, "id" | "display_name" | "avatar_url" | "country"> & { team_members: { team: Pick<Team, "id" | "name" | "tag" | "game"> | null }[] };
};
type Filtros = { q?: string; rol?: string; heroe?: string; pais?: string; wr?: string; partidas?: string; busca?: string; orden?: string; datos?: string };
type Props = { params: Promise<{ juego: string }>; searchParams: Promise<Filtros> };

const limpio = (s?: string) => (typeof s === "string" ? s.replace(/[%_,()*\\"]/g, "").trim() : "");
const positivo = (s?: string) => { const n = Number(s); return s && Number.isFinite(n) && n > 0 ? n : undefined; };

export default async function JugadoresPage({ params, searchParams }: Props) {
  const { juego } = await params;
  if (!esJuego(juego)) notFound();
  const f = await searchParams;
  const { roles, corto, personajes } = JUEGOS[juego];
  const rol = f.rol && Object.hasOwn(roles, f.rol) ? f.rol : undefined;
  const q = limpio(f.q);
  const heroe = limpio(f.heroe);
  const pais = PAISES.find((p) => p === f.pais);
  const wr = positivo(f.wr);
  const partidas = positivo(f.partidas);
  const ambito: Ambito = f.datos === "temporada" ? "temporada" : "general";
  const colWr = ambito === "temporada" ? "season_win_rate" : "win_rate";
  const colPartidas = ambito === "temporada" ? "season_matches" : "matches";
  const hayFiltros = !!(q || rol || heroe || pais || wr || partidas || f.busca);

  const supabase = await createClient();
  const base = "*, player_heroes(scope, hero, matches, win_rate, position), profile:profiles!inner(id, display_name, avatar_url, country, team_members(team:teams(id, name, tag, game)))";
  // El segundo cruce filtra por personaje sin recortar la lista que se muestra.
  const columnas: string = heroe ? `${base}, filtro:player_heroes!inner(hero)` : base;
  let consulta = supabase.from("player_games").select(columnas).eq("game", juego);
  if (heroe) consulta = consulta.ilike("filtro.hero", `%${heroe}%`).eq("filtro.scope", ambito);
  if (rol) consulta = consulta.eq("role", rol);
  if (q) consulta = consulta.ilike("profile.display_name", `%${q}%`);
  if (pais) consulta = consulta.eq("profile.country", pais);
  if (wr) consulta = consulta.gte(colWr, wr);
  if (partidas) consulta = consulta.gte(colPartidas, partidas);
  if (f.busca) consulta = consulta.eq("looking_for_team", true);
  const columna = f.orden === "partidas" ? colPartidas : f.orden === "recientes" ? "updated_at" : colWr;
  const [{ data, error }, viewer, filas] = await Promise.all([
    consulta.order(columna, { ascending: false, nullsFirst: false }).limit(60),
    getViewer(),
    getFilasPersonajes(juego),
  ]);
  const lista = personajesDe(juego, filas);
  const buscar = buscador(lista);
  const jugadores = (data ?? []) as unknown as Fila[];

  const { data: contactos } = viewer && jugadores.length
    ? await supabase.from("player_contacts").select("*").in("user_id", jugadores.map((j) => j.user_id))
    : { data: [] };
  const contactoDe = new Map(((contactos ?? []) as PlayerContact[]).map((c) => [c.user_id, c]));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h1 className="titulo">Jugadores</h1>
        <Link href={`/${juego}/ficha`} className="btn-primario">Publicar mi ficha</Link>
      </div>

      <form className="card mb-8 grid grid-cols-2 gap-4 p-5 lg:grid-cols-4">
        <Campo id="q" texto="Nick"><input id="q" name="q" defaultValue={q} className="input" /></Campo>
        {Object.keys(roles).length > 0 && (
          <Campo id="rol" texto="Línea">
            <select id="rol" name="rol" defaultValue={rol ?? ""} className="input">
              <option value="">Todas</option>
              {Object.entries(roles).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </Campo>
        )}
        <Campo id="heroe" texto={personajes === "Pokémon" ? "Pokémon" : "Héroe"}>
          <FiltroPersonaje key={heroe} inicial={heroe} personajes={lista} etiqueta={personajes === "Pokémon" ? "Pokémon" : "Héroe"} />
          <datalist id="personajes">{lista.map((h) => <option key={h.n} value={h.n} />)}</datalist>
        </Campo>
        <Campo id="pais" texto="País">
          <select id="pais" name="pais" defaultValue={pais ?? ""} className="input">
            <option value="">Todos</option>
            {PAISES.map((p) => <option key={p}>{p}</option>)}
          </select>
        </Campo>
        <Campo id="datos" texto="Estadísticas de">
          <select id="datos" name="datos" defaultValue={ambito} className="input">
            <option value="general">General</option>
            <option value="temporada">Temporada actual</option>
          </select>
        </Campo>
        <Campo id="wr" texto="Victorias, mínimo %"><input id="wr" name="wr" type="number" min={0} max={100} defaultValue={wr} className="input" /></Campo>
        <Campo id="partidas" texto="Partidas, mínimo"><input id="partidas" name="partidas" type="number" min={0} defaultValue={partidas} className="input" /></Campo>
        <Campo id="orden" texto="Ordenar por">
          <select id="orden" name="orden" defaultValue={f.orden ?? ""} className="input">
            <option value="">% de victorias</option>
            <option value="partidas">Partidas</option>
            <option value="recientes">Más recientes</option>
          </select>
        </Campo>
        <label className="flex cursor-pointer items-center gap-2 self-end py-2 text-sm font-semibold">
          <input type="checkbox" name="busca" value="1" defaultChecked={!!f.busca} className="size-5 accent-acento" />
          Solo quienes buscan equipo
        </label>
        <div className="col-span-full flex gap-3">
          <button className="btn-primario">Filtrar</button>
          {hayFiltros && <Link href={`/${juego}/jugadores`} className="btn-secundario">Quitar filtros</Link>}
        </div>
      </form>

      {error ? (
        <Vacio>No pudimos cargar los jugadores. Vuelve a intentarlo en un momento.</Vacio>
      ) : jugadores.length ? (
        <div className="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3">
          {jugadores.map((j) => {
            const p = j.profile;
            const equipo = p.team_members.find((m) => m.team?.game === juego)?.team;
            return (
              <article key={p.id} className="card space-y-4 p-5">
                <div className="flex items-start gap-3">
                  <Avatar src={p.avatar_url} nombre={p.display_name} size={48} />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold"><Link href={`/jugadores/${p.id}`} className="hover:text-acento">{p.display_name}</Link></h2>
                    <p className="text-sm text-suave">{[j.role && roles[j.role], p.country].filter(Boolean).join(", ")}</p>
                  </div>
                  {j.looking_for_team && <span className="shrink-0 rounded bg-emerald-400 px-2 py-0.5 text-xs font-bold text-black">Busca equipo</span>}
                </div>
                <Estadisticas ambito={ambito} ficha={j} heroes={j.player_heroes} personajes={personajes} buscar={buscar} />
                <div className="space-y-1 border-t border-borde pt-3 text-sm">
                  <p>
                    <span className="text-suave">Equipo:</span>{" "}
                    {equipo ? <Link href={`/equipos/${equipo.id}`} className="font-semibold hover:text-acento">[{equipo.tag}] {equipo.name}</Link> : "sin equipo"}
                  </p>
                  {j.clan && <p><span className="text-suave">Clan:</span> {j.clan}</p>}
                  <Contacto contacto={contactoDe.get(p.id)} conSesion={!!viewer} volver={`/${juego}/jugadores`} />
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Vacio>{hayFiltros ? "Ningún jugador coincide. Prueba con menos filtros." : `Aún no hay fichas de ${corto}. Publica la primera.`}</Vacio>
      )}
      <p className="mt-6 text-xs text-suave">Las estadísticas las escribe cada jugador; Scrim Maniacos no las verifica.</p>
    </div>
  );
}

function Campo({ id, texto, children }: { id: string; texto: string; children: React.ReactNode }) {
  return <div><label className="label" htmlFor={id}>{texto}</label>{children}</div>;
}
