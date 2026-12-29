import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Cuadro from "@/components/Cuadro";
import Emblema from "@/components/Emblema";
import LocalTime from "@/components/LocalTime";
import Vacio from "@/components/Vacio";
import { getCuadros } from "@/lib/supabase/cuadros";
import { ESTADO_TORNEO, JUEGOS, esJuego } from "@/lib/labels";
import type { Scrim, Tournament } from "@/lib/types";

type ScrimFila = Scrim & { host_team: { name: string; tag: string } | null; host: { display_name: string } | null };

export default async function JuegoPage({ params }: { params: Promise<{ juego: string }> }) {
  const { juego } = await params;
  if (!esJuego(juego)) notFound();
  const info = JUEGOS[juego];
  const supabase = await createClient();
  const contar = { count: "exact", head: true } as const;

  const [{ data: torneos }, { data: scrims }, { count: jugadores }, { count: equipos }, cuadros] = await Promise.all([
    supabase.from("tournaments").select("*").eq("game", juego).in("status", ["inscripciones", "en_curso"]).order("starts_at", { ascending: true, nullsFirst: false }).limit(4),
    supabase
      .from("scrims")
      .select("*, host_team:teams!scrims_host_team_id_fkey(name, tag), host:profiles!scrims_host_user_id_fkey(display_name)")
      .eq("game", juego).eq("status", "abierta").gte("scheduled_at", new Date().toISOString()).order("scheduled_at").limit(5),
    supabase.from("player_games").select("*", contar).eq("game", juego),
    supabase.from("teams").select("*", contar).eq("game", juego),
    getCuadros(),
  ]);
  const cabecera = cuadros[`cabecera-${juego}`];
  const roles = Object.entries(info.roles);

  return (
    <div className="space-y-12">
      <section className="relative overflow-hidden rounded-2xl border border-acento/40 bg-panel p-6 sm:p-12">
        {cabecera ? (
          <div className="absolute inset-0">
            <Cuadro medio={cabecera}>{null}</Cuadro>
            <div className="absolute inset-0 bg-panel/75 sm:bg-transparent sm:bg-linear-to-r sm:from-panel sm:from-30% sm:via-panel/75 sm:via-60% sm:to-transparent" />
          </div>
        ) : (
          <>
            <div className="absolute inset-0 bg-radial-[at_85%_30%] from-acento/30 to-transparent to-60%" />
            <Emblema juego={juego} className="absolute -right-16 -bottom-20 size-72 text-acento opacity-15 sm:right-8 sm:-bottom-8 sm:size-80 sm:opacity-60" />
          </>
        )}
        <div className="relative">
          <h1 className="max-w-2xl font-display text-3xl leading-tight font-black text-balance uppercase sm:text-5xl">{info.nombre}</h1>
          <p className="mt-4 max-w-lg text-suave">{info.intro}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={`/${juego}/jugadores`} className="btn-primario">Buscar jugadores</Link>
            <Link href={`/${juego}/scrims`} className="btn-secundario">Buscar scrim</Link>
            <Link href={`/${juego}/ficha`} className="btn-secundario">Publicar mi ficha</Link>
            <Link href={`/${juego}/practica`} className="btn-secundario">{juego === "champions" ? "Practicar selección" : "Practicar draft"}</Link>
          </div>
          <p className="mt-8 text-sm font-semibold">
            {jugadores ?? 0} {jugadores === 1 ? "jugador" : "jugadores"}, {equipos ?? 0} {equipos === 1 ? "equipo" : "equipos"}, formato {info.formato}
          </p>
        </div>
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section>
          <Encabezado titulo="Torneos activos" href={`/${juego}/torneos`} enlace="Ver todos" />
          {torneos?.length ? (
            <ul className="card divide-y divide-borde">
              {(torneos as Tournament[]).map((t) => (
                <li key={t.id}>
                  <Link href={`/torneos/${t.id}`} className="block px-5 py-4 hover:bg-white/5">
                    <span className="font-semibold">{t.name}</span>
                    <span className="mt-1 block text-sm text-suave">
                      {ESTADO_TORNEO[t.status]}, Bo{t.best_of}{t.starts_at && <>, <LocalTime iso={t.starts_at} /></>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Vacio>Todavía no hay torneos abiertos de {info.corto}.</Vacio>
          )}
        </section>

        <section>
          <Encabezado titulo="Scrims buscando rival" href={`/${juego}/scrims`} enlace="Publicar una" />
          {scrims?.length ? (
            <ul className="card divide-y divide-borde">
              {(scrims as ScrimFila[]).map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4 text-sm">
                  <span className="font-semibold">{s.host_team ? `[${s.host_team.tag}] ${s.host_team.name}` : s.host?.display_name}</span>
                  <span className="text-suave">Bo{s.best_of}</span>
                  <span className="ml-auto text-suave"><LocalTime iso={s.scheduled_at} /></span>
                </li>
              ))}
            </ul>
          ) : (
            <Vacio>No hay scrims abiertas ahora. Publica la primera.</Vacio>
          )}
        </section>
      </div>

      {roles.length > 0 && (
        <section>
          <h2 className="titulo mb-4">Encuentra jugadores por línea</h2>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-borde bg-borde sm:grid-cols-5">
            {roles.map(([valor, texto]) => (
              <Link key={valor} href={`/${juego}/jugadores?rol=${valor}`} className="bg-panel px-5 py-6 font-rotulo text-2xl font-bold hover:bg-acento hover:text-black">
                {texto}
              </Link>
            ))}
            <span className="bg-panel sm:hidden" />
          </div>
        </section>
      )}
    </div>
  );
}

function Encabezado({ titulo, href, enlace }: { titulo: string; href: string; enlace: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <h2 className="titulo">{titulo}</h2>
      <Link href={href} className="shrink-0 text-sm text-acento hover:underline">{enlace}</Link>
    </div>
  );
}
