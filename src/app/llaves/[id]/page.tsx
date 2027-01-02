import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { accionLlave, fijarResultado, programarPartida } from "@/app/acciones";
import Avatar from "@/components/Avatar";
import { ESTADO_LLAVE } from "@/components/Bracket";
import DateTimeInput from "@/components/DateTimeInput";
import LocalTime from "@/components/LocalTime";
import MarcoJuego from "@/components/MarcoJuego";
import SubmitButton from "@/components/SubmitButton";
import Logo from "@/components/TeamLogo";
import { SELECT_INSCRIPCION, nombreInscripcion } from "@/lib/datos";
import { esJuego } from "@/lib/labels";
import { nombreEtapa, urlCaptura } from "@/lib/torneos";
import type { Match, MatchGame, Registration, Tournament } from "@/lib/types";
import Chat from "./Chat";
import PonerRonda from "./PonerRonda";

export const metadata: Metadata = { title: "Llave" };

export default async function LlavePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  await supabase.rpc("confirm_due");
  const [{ data: fila }, viewer, { data: rondas }] = await Promise.all([
    supabase.from("matches").select("*, t:tournaments!matches_tournament_id_fkey(*)").eq("id", id).maybeSingle(),
    getViewer(),
    supabase.from("match_games").select("match_id, n, winner, image, side").eq("match_id", id).order("n"),
  ]);
  const m = fila as unknown as (Match & { t: Tournament | null }) | null;
  if (!m?.t || !esJuego(m.t.game) || !m.a_id || !m.b_id) notFound();
  const t = m.t, juegos = (rondas ?? []) as MatchGame[];
  const [{ data: lados }, { data: todas }, { data: lado }, { data: dentro }] = await Promise.all([
    supabase.from("registrations").select(SELECT_INSCRIPCION).in("id", [m.a_id, m.b_id]),
    supabase.from("matches").select("bracket, round").eq("tournament_id", t.id),
    viewer ? supabase.rpc("match_side", { p_match: id }) : Promise.resolve({ data: null }),
    viewer ? supabase.rpc("in_match", { p_match: id }) : Promise.resolve({ data: false }),
  ]);
  const regs = (lados ?? []) as unknown as Registration[], a = regs.find((r) => r.id === m.a_id), b = regs.find((r) => r.id === m.b_id);
  const nombre = { a: nombreInscripcion(a), b: nombreInscripcion(b) };
  const miLado = lado as "a" | "b" | null, esAdmin = !!viewer?.profile.is_admin;
  const meta = Math.floor(t.best_of / 2) + 1, final = m.status === "confirmado";
  const pone = m.status === "pendiente" && t.status === "en_curso" && (esAdmin || (!!miLado && t.captains_manage));
  const ultima = juegos.at(-1);
  const quita = !final && !!ultima && (esAdmin || (!!miLado && (ultima.side === miLado || m.status === "disputa")));
  const responde = m.status === "reportado" && !!miLado && miLado !== m.reported_side;
  const limite = m.reported_at && t.confirm_minutes > 0 && !m.help_at ? new Date(Date.parse(m.reported_at) + t.confirm_minutes * 60000).toISOString() : null;
  const gano = m.winner_id === m.a_id ? "a" : m.winner_id === m.b_id ? "b" : null;

  const accion = (que: string, texto: string, clase: string, confirmar?: string) => (
    <form action={accionLlave}>
      <input type="hidden" name="match_id" value={m.id} /><input type="hidden" name="que" value={que} />
      <SubmitButton className={clase} confirmar={confirmar}>{texto}</SubmitButton>
    </form>
  );
  const cara = (r: Registration | undefined, l: "a" | "b") => (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
      {r?.team ? <Logo equipo={r.team} size={64} /> : <Avatar src={r?.player?.avatar_url ?? null} nombre={nombre[l]} size={64} />}
      <Link href={r?.team ? `/equipos/${r.team.id}` : `/jugadores/${r?.player?.id}`} className={`max-w-full text-sm font-semibold wrap-anywhere hover:text-acento sm:text-base ${gano === l ? "text-acento" : ""}`}>{nombre[l]}</Link>
      {miLado === l && <span className="text-xs text-suave">Tu lado</span>}
    </div>
  );

  return (
    <MarcoJuego juego={t.game} activo="torneos">
      <div className="mb-6 text-sm">
        <Link href={`/torneos/${t.id}`} className="text-acento hover:underline">{t.name}</Link>
        <span className="text-suave">, {nombreEtapa(m, (todas ?? []) as Match[], t.format)}</span>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="min-w-0 space-y-6">
          <section className="card p-6">
            <h1 className="sr-only">{nombre.a} contra {nombre.b}</h1>
            <div className="flex items-start justify-center gap-3 sm:gap-8">
              {cara(a, "a")}
              <div className="shrink-0 pt-3 text-center">
                <p className="font-display text-3xl font-black tabular-nums sm:text-4xl">{m.score_a ?? 0} - {m.score_b ?? 0}</p>
                <p className="mt-1 text-xs text-suave">BO{t.best_of}</p>
              </div>
              {cara(b, "b")}
            </div>
            <p className={`mt-5 text-center text-sm ${ESTADO_LLAVE[m.status].clase}`}>
              {final ? `Ganó ${nombre[gano ?? "a"]}` : m.status === "pendiente" ? (juegos.length ? "En juego" : "Por jugar") : ESTADO_LLAVE[m.status].texto}
            </p>
            {m.scheduled_at && !final && <p className="mt-1 text-center text-sm text-suave">Programada: <LocalTime iso={m.scheduled_at} /></p>}
            {m.help_at && !final && <p className="mt-3 text-center text-sm text-red-300">La administración ya fue avisada y revisará esta llave.</p>}
          </section>

          {m.status === "reportado" && (
            <section className="card border-sky-400/50 p-6">
              <h2 className="font-semibold">{responde ? "¿El resultado es correcto?" : "Esperando la confirmación del rival"}</h2>
              <p className="mt-1 text-sm text-suave">
                {nombre.a} {m.score_a} - {m.score_b} {nombre.b}. {limite && <>Si nadie responde antes del <LocalTime iso={limite} />, queda confirmado solo.</>}
              </p>
              {responde && (
                <div className="mt-4 flex flex-wrap gap-3">
                  {accion("confirmar", "Sí, confirmar", "btn-primario")}
                  {accion("disputar", "No es correcto", "btn-peligro", "Se avisará a la administración para que revise la llave. ¿Continuar?")}
                </div>
              )}
            </section>
          )}

          <section className="card p-6">
            <h2 className="font-semibold">Rondas</h2>
            <p className="mt-1 mb-4 text-sm text-suave">{t.best_of === 1 ? "Se juega una sola ronda." : `Gana la llave quien llegue primero a ${meta} rondas.`}</p>
            {juegos.length ? (
              <ul className="divide-y divide-borde">
                {juegos.map((j) => (
                  <li key={j.n} className="flex items-center gap-4 py-3">
                    {j.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <a href={urlCaptura(j.image)} target="_blank" rel="noreferrer" aria-label={`Ver la captura de la ronda ${j.n}`} className="shrink-0 overflow-hidden rounded-lg border border-borde hover:border-acento"><img src={urlCaptura(j.image)} alt="" loading="lazy" className="h-14 w-24 object-cover" /></a>
                    ) : <span className="flex h-14 w-24 shrink-0 items-center justify-center rounded-lg border border-dashed border-borde text-xs text-suave">Sin captura</span>}
                    <div className="min-w-0 flex-1 text-sm"><p className="text-suave">Ronda {j.n}</p><p className="font-semibold wrap-anywhere">Ganó {nombre[j.winner]}</p></div>
                    <span className="font-mono text-lg">{j.winner === "a" ? "1-0" : "0-1"}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-suave">{final ? "La administración fijó el marcador directamente." : "Todavía no hay rondas registradas."}</p>}
            {quita && <div className="mt-3">{accion("quitar", `Quitar la ronda ${ultima!.n}`, "btn-secundario px-3 py-1.5 text-xs", `¿Quitar el resultado de la ronda ${ultima!.n}?`)}</div>}
            {pone && viewer && <PonerRonda key={juegos.length} llave={m.id} userId={viewer.user.id} n={juegos.length + 1} nombres={nombre} exige={t.require_proof && !esAdmin} />}
            {m.status === "pendiente" && !!miLado && !t.captains_manage && !esAdmin && <p className="mt-4 text-sm text-suave">En este torneo los resultados los pone la administración.</p>}
          </section>

          {esAdmin && (
            <section className="card space-y-5 border-violeta/60 p-6">
              <h2 className="font-semibold text-violet-300">Administración</h2>
              {m.help_at && !final && accion("atender", "Cerrar el llamado", "btn-secundario")}
              {final ? accion("reabrir", "Reabrir para corregir", "btn-secundario", "Se quitará al ganador de la llave siguiente, si todavía no empezó. ¿Continuar?") : (
                <>
                  <form action={fijarResultado} className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="match_id" value={m.id} />
                    {(["a", "b"] as const).map((l) => (
                      <div key={l}><label className="label" htmlFor={`score_${l}`}>{nombre[l]}</label><select id={`score_${l}`} name={`score_${l}`} className="input w-24" defaultValue={(l === "a" ? m.score_a : m.score_b) ?? 0}>{Array.from({ length: meta + 1 }, (_, i) => <option key={i}>{i}</option>)}</select></div>
                    ))}
                    <SubmitButton confirmar="El marcador quedará confirmado. ¿Continuar?">Fijar marcador</SubmitButton>
                  </form>
                  <p className="text-sm text-suave">Úsalo si un equipo no llegó o hay un desacuerdo. Si no coincide con las rondas registradas, esas rondas se borran.</p>
                  <form action={programarPartida} className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="match_id" value={m.id} />
                    <div><p className="label">Hora de la llave (tu hora local)</p><DateTimeInput name="scheduled_at" defaultValue={m.scheduled_at ?? undefined} /></div>
                    <SubmitButton className="btn-secundario">Guardar hora</SubmitButton>
                  </form>
                </>
              )}
            </section>
          )}
        </div>

        {dentro ? (
          <Chat llave={m.id} yo={viewer!.user.id} escribe={!!miLado || esAdmin} esAdmin={esAdmin} ayuda={!!miLado && !final && !m.help_at} version={m.updated_at} />
        ) : (
          <aside className="card p-6 text-sm text-suave">El chat de esta llave solo lo ven los dos participantes y la administración.{!viewer && <> <Link href={`/login?next=/llaves/${m.id}`} className="text-acento hover:underline">Entrar</Link></>}</aside>
        )}
      </div>
    </MarcoJuego>
  );
}
