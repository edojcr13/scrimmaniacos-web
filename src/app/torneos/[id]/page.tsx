import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { cambiarEstadoTorneo, eliminarTorneo, inscribirse, moverTorneo, retirarInscripcion } from "@/app/acciones";
import Avatar from "@/components/Avatar";
import { Llave } from "@/components/Bracket";
import { DiscordCorto } from "@/components/Discord";
import GameBadge from "@/components/GameBadge";
import MarcoJuego from "@/components/MarcoJuego";
import LocalTime from "@/components/LocalTime";
import SubmitButton from "@/components/SubmitButton";
import TablaRanking from "@/components/TablaRanking";
import Logo from "@/components/TeamLogo";
import Banner from "@/components/torneo/Banner";
import Fases from "@/components/torneo/Fases";
import { inscripcionesDe, nombreInscripcion } from "@/lib/datos";
import { ESTADO_TORNEO, JUEGOS, esJuego } from "@/lib/labels";
import { PUNTOS, tablaTorneo } from "@/lib/ranking";
import { FORMATOS, MINIMO_EQUIPO, detalleFormato, nombreEtapa } from "@/lib/torneos";
import type { Match, Posicion, Registration, Team, Tournament } from "@/lib/types";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("tournaments").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Torneo" };
}

export default async function TorneoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  await supabase.rpc("confirm_due");
  const [{ data: torneo }, viewer, inscripciones, { data: partidas }, { data: posiciones }] = await Promise.all([
    supabase.from("tournaments").select("*").eq("id", id).maybeSingle(),
    getViewer(),
    inscripcionesDe(supabase, id),
    supabase.from("matches").select("*").eq("tournament_id", id).order("round").order("position"),
    supabase.rpc("standings", { p_tournament: id }),
  ]);
  if (!torneo || !esJuego(torneo.game)) notFound();
  const t = torneo as Tournament;
  const matches = (partidas ?? []) as Match[];
  const porId = new Map(inscripciones.map((r) => [r.id, r]));
  const yo = viewer?.user.id;
  const esAdmin = !!viewer?.profile.is_admin;
  const abierto = t.status === "inscripciones" || t.status === "borrador";
  const firmes = inscripciones.filter((r) => r.confirmed_at), previas = inscripciones.filter((r) => !r.confirmed_at);

  // Equipo de este juego que dirijo, como capitán o subcapitán.
  const { data: dirijo } = yo && t.mode === "equipos"
    ? await supabase.from("team_members").select("team:teams(id, name, tag)").eq("user_id", yo).eq("game", t.game).in("role", ["capitan", "subcapitan"]).maybeSingle()
    : { data: null };
  const equipo = (dirijo as unknown as { team: Pick<Team, "id" | "name" | "tag"> } | null)?.team;
  const mia = inscripciones.find((r) => (yo && r.player_id === yo) || (equipo && r.team_id === equipo.id));
  const mias = new Set(mia ? [mia.id] : []);
  const misLlaves = matches.filter((m) => m.a_id && m.b_id && m.status !== "confirmado" && (mias.has(m.a_id) || mias.has(m.b_id)));
  const campeon = t.champion_id ? porId.get(t.champion_id) : undefined;
  const detalle = detalleFormato(t);

  const porJugar = matches.filter((m) => m.status !== "confirmado");
  const revisar = porJugar.filter((m) => m.help_at || m.status === "disputa");
  const faltaFase = t.status === "en_curso" && !porJugar.length && (t.format === "suizo" || (t.format === "grupos" && !matches.some((m) => m.bracket === "w")));
  const sinResultados = !matches.some((m) => m.a_id && m.b_id && (m.status !== "pendiente" || m.score_a !== null));

  const mover = (que: string, texto: string, confirmar: string, clase = "btn-primario") => (
    <form action={moverTorneo}>
      <input type="hidden" name="tournament_id" value={t.id} /><input type="hidden" name="que" value={que} />
      <SubmitButton className={clase} confirmar={confirmar}>{texto}</SubmitButton>
    </form>
  );

  return (
    <MarcoJuego juego={t.game} activo="torneos">
    <div className="space-y-8">
      <header className="card overflow-hidden">
        <Banner t={t} />
        <div className="p-6">
          <div className="flex flex-wrap items-center gap-2">
            <GameBadge game={t.game} />
            <span className="text-sm text-suave">{ESTADO_TORNEO[t.status]}</span>
          </div>
          <h1 className="titulo mt-2 wrap-anywhere">{t.name}</h1>
          <p className="mt-2 text-sm">{FORMATOS[t.format].nombre}{detalle && `: ${detalle}`}</p>
          <p className="mt-1 text-sm text-suave">{FORMATOS[t.format].texto}</p>
          <p className="mt-3 text-sm text-suave">
            {t.mode === "equipos" ? "Por equipos" : "Individual"}, llaves a BO{t.best_of}, {firmes.length} de {t.max_participants} cupos{abierto && previas.length > 0 && ` y ${previas.length === 1 ? "1 preinscrito" : `${previas.length} preinscritos`}`}
          </p>
          {t.starts_at && <p className="mt-1 text-sm">Inicio: <LocalTime iso={t.starts_at} /></p>}
          {campeon && <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-acento/15 px-4 py-2 font-semibold text-acento">🏆 Campeón: {nombreInscripcion(campeon)}</p>}
        </div>
      </header>

      {misLlaves.length > 0 && (
        <section className="card border-acento/60 p-6">
          <h2 className="font-semibold">{misLlaves.length === 1 ? "Tu llave por jugar" : "Tus llaves por jugar"}</h2>
          <p className="mt-1 mb-4 text-sm text-suave">Ábrela para hablar con tu rival{t.captains_manage ? " y poner los resultados" : ""}.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {misLlaves.map((m) => <div key={m.id}><p className="mb-1 text-sm text-suave">{nombreEtapa(m, matches, t.format)}</p><Llave m={m} porId={porId} mias={mias} /></div>)}
          </div>
        </section>
      )}

      {t.status === "inscripciones" && (
        <section className="card p-6">
          <h2 className="mb-3 font-semibold">Inscripción</h2>
          {!viewer ? (
            <Link href={`/login?next=/torneos/${t.id}`} className="btn-primario">Entra para inscribirte</Link>
          ) : mia ? (
            <div className="space-y-3 text-sm">
              {mia.confirmed_at ? <p className="text-emerald-300">✓ Inscripción formalizada: {nombreInscripcion(mia)}</p> : <Falta r={mia} t={t} lleno={firmes.length >= t.max_participants} />}
              <form action={retirarInscripcion}>
                <input type="hidden" name="tournament_id" value={t.id} /><input type="hidden" name="registration_id" value={mia.id} />
                <SubmitButton className="btn-peligro px-3 py-1.5 text-xs" confirmar="¿Retirar la inscripción?">Retirar inscripción</SubmitButton>
              </form>
            </div>
          ) : t.mode === "individual" || equipo ? (
            <form action={inscribirse}>
              <input type="hidden" name="tournament_id" value={t.id} />{equipo && <input type="hidden" name="team_id" value={equipo.id} />}
              <SubmitButton>{equipo && t.mode === "equipos" ? `Inscribir a ${equipo.name}` : "Inscribirme"}</SubmitButton>
              <p className="mt-3 text-sm text-suave">
                {t.mode === "equipos" && t.game !== "champions" && `Si aún no tienen ${MINIMO_EQUIPO} jugadores confirmados, quedan preinscritos y se formaliza sola cuando los completen. `}
                {firmes.length >= t.max_participants && "Los cupos están completos: quedarías en espera por si alguien se retira."}
              </p>
            </form>
          ) : (
            <p className="text-sm text-suave">
              Inscribe el capitán o el subcapitán de un equipo de {JUEGOS[t.game].corto}. <Link href={`/equipos/nuevo?juego=${t.game}`} className="text-acento hover:underline">Crear equipo</Link>
            </p>
          )}
        </section>
      )}

      {t.status !== "finalizado" && <DiscordCorto>Los avisos del torneo van por nuestro Discord oficial.</DiscordCorto>}

      {(t.description || t.rules) && (
        <section className="grid gap-4 md:grid-cols-2">
          {t.description && <div className="card p-6"><h2 className="mb-2 font-semibold">Información</h2><p className="text-sm whitespace-pre-line text-suave wrap-anywhere">{t.description}</p></div>}
          {t.rules && <div className="card p-6"><h2 className="mb-2 font-semibold">Reglas</h2><p className="text-sm whitespace-pre-line text-suave wrap-anywhere">{t.rules}</p></div>}
        </section>
      )}

      {matches.length > 0 ? (
        <>
          <section>
            <h2 className="titulo mb-4">{t.format === "simple" ? "Llaves" : t.format === "doble" ? "Llaves" : "Posiciones y llaves"}</h2>
            <Fases t={t} matches={matches} porId={porId} mias={mias} tabla={(posiciones ?? []) as Posicion[]} />
          </section>
          <section>
            <h2 className="titulo mb-2">Ranking del torneo</h2>
            <p className="mb-4 text-sm text-suave">{PUNTOS.victoria} puntos por llave ganada y {PUNTOS.titulo} por el título. También suman al <Link href={`/${t.game}/ranking`} className="text-acento hover:underline">ranking de {JUEGOS[t.game].corto}</Link> y al <Link href="/ranking" className="text-acento hover:underline">de toda la comunidad</Link>.</p>
            <TablaRanking filas={tablaTorneo(matches, firmes, t.champion_id)} />
          </section>
        </>
      ) : (
        <section className="card p-6">
          <h2 className="mb-4 font-semibold">Inscritos ({firmes.length})</h2>
          {firmes.length ? <Lista items={firmes} /> : <p className="text-sm text-suave">Aún no hay inscripciones formalizadas.</p>}
          {previas.length > 0 && (
            <div className="mt-6 border-t border-borde pt-5">
              <h3 className="mb-4 font-semibold">Preinscritos ({previas.length})</h3>
              <Lista items={previas} nota={(r) => (r.team ? `${r.team.team_members?.[0]?.count ?? 0} de ${MINIMO_EQUIPO} jugadores` : "En espera de cupo")} />
            </div>
          )}
          <p className="mt-5 text-sm text-suave">Cuando la administración haga el sorteo, los cruces aparecerán aquí para todos.</p>
        </section>
      )}

      {esAdmin && (
        <section className="card border-violeta/60 p-6">
          <h2 className="mb-4 font-semibold text-violet-300">Administrar el torneo</h2>
          {revisar.length > 0 && (
            <div className="mb-6">
              <h3 className="mb-3 text-sm font-semibold text-red-300">{revisar.length === 1 ? "1 llave te necesita" : `${revisar.length} llaves te necesitan`}</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{revisar.map((m) => <Llave key={m.id} m={m} porId={porId} mias={new Set()} />)}</div>
            </div>
          )}
          {faltaFase && <p className="mb-4 text-sm">{t.format === "suizo" ? "Terminó la ronda. Revisa los resultados y sortea la siguiente." : "Terminaron los grupos. Revisa las tablas y arma las llaves finales."}</p>}
          <div className="flex flex-wrap gap-3">
            {abierto && mover("sortear", "Cerrar inscripciones y sortear", `Se cerrarán las inscripciones y se publicará el sorteo con ${firmes.length} participantes.${previas.length ? ` Quedan fuera ${previas.length} preinscritos sin formalizar.` : ""} ¿Continuar?`)}
            {faltaFase && (t.format === "suizo" ? mover("seguir", "Sortear la siguiente ronda", "Ya no se podrán corregir los resultados de la ronda anterior. ¿Continuar?") : mover("seguir", "Armar las llaves finales", "Ya no se podrán corregir los resultados de los grupos. ¿Continuar?"))}
            {t.status === "borrador" || (abierto && !matches.length) ? (
              <form action={cambiarEstadoTorneo}>
                <input type="hidden" name="tournament_id" value={t.id} /><input type="hidden" name="status" value={t.status === "borrador" ? "inscripciones" : "borrador"} />
                <SubmitButton className="btn-secundario">{t.status === "borrador" ? "Publicar y abrir inscripciones" : "Ocultar (pasar a borrador)"}</SubmitButton>
              </form>
            ) : null}
            {t.status === "en_curso" && sinResultados && mover("deshacer", "Deshacer el sorteo", "Se borran los cruces y se reabren las inscripciones. ¿Continuar?", "btn-secundario")}
            <Link href={`/torneos/${t.id}/editar`} className="btn-secundario">Editar torneo</Link>
            <form action={eliminarTorneo}>
              <input type="hidden" name="game" value={t.game} /><input type="hidden" name="tournament_id" value={t.id} />
              <SubmitButton className="btn-peligro" confirmar="Se borrará el torneo con sus llaves, capturas y puntos del ranking. ¿Seguro?">Eliminar torneo</SubmitButton>
            </form>
          </div>
          {matches.length > 0 && <p className="mt-4 text-sm text-suave">Para poner un resultado, corregirlo o programar la hora, abre la llave.</p>}
        </section>
      )}
    </div>
    </MarcoJuego>
  );
}

function Falta({ r, t, lleno }: { r: Registration; t: Tournament; lleno: boolean }) {
  const n = r.team?.team_members?.[0]?.count ?? 0, falta = MINIMO_EQUIPO - n;
  const incompleto = !!r.team && t.game !== "champions" && falta > 0;
  return (
    <div className="rounded-lg border border-sky-400/40 bg-sky-400/10 p-4">
      <p className="font-semibold text-sky-300">{nombreInscripcion(r)} está preinscrito</p>
      <p className="mt-1">
        {incompleto ? <>{falta === 1 ? "Falta 1 jugador confirmado" : `Faltan ${falta} jugadores confirmados`} para formalizar la inscripción (van {n} de {MINIMO_EQUIPO}). <Link href={`/equipos/${r.team!.id}`} className="text-acento hover:underline">Agregar jugadores</Link></>
          : lleno ? "Los cupos están completos. Entra solo si alguien se retira." : "Se formalizará en un momento."}
      </p>
      {incompleto && <p className="mt-1 text-suave">Mientras tanto no ocupan un cupo.</p>}
    </div>
  );
}

function Lista({ items, nota }: { items: Registration[]; nota?: (r: Registration) => string }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((r) => (
        <li key={r.id} className="flex min-w-0 items-center gap-3 text-sm">
          {r.team ? <Logo equipo={r.team} size={32} /> : <Avatar src={r.player?.avatar_url ?? null} nombre={nombreInscripcion(r)} size={32} />}
          <div className="min-w-0">
            <Link href={r.team ? `/equipos/${r.team.id}` : `/jugadores/${r.player?.id}`} className="block truncate hover:text-acento">{nombreInscripcion(r)}</Link>
            {nota && <p className="text-xs text-suave">{nota(r)}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
