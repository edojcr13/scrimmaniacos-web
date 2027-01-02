import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { cambiarRolMiembro, editarEquipo, eliminarEquipo, quitarEscudoDe, quitarInvitacion, quitarMiembro } from "@/app/acciones";
import Avatar from "@/components/Avatar";
import MarcoJuego from "@/components/MarcoJuego";
import GameBadge from "@/components/GameBadge";
import SubmitButton from "@/components/SubmitButton";
import Logo from "@/components/TeamLogo";
import CamposRedes from "@/components/equipo/CamposRedes";
import EditorEscudo from "@/components/equipo/EditorEscudo";
import { RespuestaInvitacion } from "@/components/equipo/Invitaciones";
import Invitar from "@/components/equipo/Invitar";
import { REDES_EQUIPO, redesDeEquipo } from "@/lib/comunidad";
import { JUEGOS, MAX_EQUIPO, PUESTOS, esJuego } from "@/lib/labels";
import type { PlayerGame, Profile, Puesto, Team } from "@/lib/types";

type Persona = Pick<Profile, "id" | "display_name" | "avatar_url" | "country">;
type Miembro = { role: Puesto; profile: Persona & { player_games: Pick<PlayerGame, "game" | "role">[] } };
type Pendiente = { role: "subcapitan" | "titular"; profile: Persona };

const ORDEN: Record<Puesto, number> = { capitan: 0, subcapitan: 1, titular: 2, suplente: 3 };

export default async function EquipoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: equipo }, viewer, { data: invitados }, { data: ranking }] = await Promise.all([
    supabase.from("teams").select("id, name, tag, game, logo_url, description, captain_id, created_at, redes, members:team_members(role, profile:profiles(id, display_name, avatar_url, country, player_games(game, role)))").eq("id", id).maybeSingle(),
    getViewer(),
    supabase.from("team_invites").select("role, profile:profiles(id, display_name, avatar_url, country)").eq("team_id", id).order("created_at"),
    supabase.from("ranking").select("wins, losses, titles, points").eq("team_id", id).maybeSingle(),
  ]);
  if (!equipo || !esJuego(equipo.game)) notFound();
  const e = equipo as unknown as Team & { members: Miembro[] };
  const miembros = [...e.members].sort((a, b) => ORDEN[a.role] - ORDEN[b.role]);
  const pendientes = (invitados ?? []) as unknown as Pendiente[];
  const linea = (m: Miembro) => {
    const rol = m.profile.player_games.find((g) => g.game === e.game)?.role;
    return rol ? JUEGOS[e.game].roles[rol] : undefined;
  };
  const yo = viewer?.user.id;
  const miPuesto = miembros.find((m) => m.profile.id === yo)?.role;
  const esCapitan = miPuesto === "capitan";
  const dirige = esCapitan || miPuesto === "subcapitan";
  const miInvitacion = pendientes.find((p) => p.profile.id === yo);
  const libres = Math.max(0, MAX_EQUIPO - miembros.length - pendientes.length);
  const redes = redesDeEquipo(e.redes);
  const { data: codigo } = dirige ? await supabase.rpc("team_code", { p_team: id }) : { data: null };

  const rol = (m: Miembro, role: Puesto, texto: string) => (
    <form action={cambiarRolMiembro}>
      <input type="hidden" name="team_id" value={e.id} />
      <input type="hidden" name="user_id" value={m.profile.id} />
      <input type="hidden" name="role" value={role} />
      <SubmitButton className="btn-secundario px-2 py-1 text-xs">{texto}</SubmitButton>
    </form>
  );

  return (
    <MarcoJuego juego={e.game} activo="equipos">
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="card flex flex-wrap items-center gap-5 p-6">
        <Logo equipo={e} size={80} />
        <div className="min-w-0 flex-1">
          <h1 className="titulo wrap-anywhere">{e.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-suave"><GameBadge game={e.game} /> [{e.tag}] · {miembros.length === 1 ? "1 integrante" : `${miembros.length} integrantes`}</p>
          {ranking && (
            <p className="mt-1 text-sm text-suave">{ranking.wins}V · {ranking.losses}D · {ranking.titles === 1 ? "1 título" : `${ranking.titles} títulos`} · <span className="text-acento">{ranking.points} pts</span></p>
          )}
          {redes.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
              {redes.map((r) => <li key={r.red}><a href={r.url} target="_blank" rel="noreferrer nofollow" className="text-acento hover:underline">{REDES_EQUIPO[r.red].nombre}</a></li>)}
            </ul>
          )}
        </div>
        {viewer?.profile.is_admin && !esCapitan && e.logo_url && (
          <form action={quitarEscudoDe}>
            <input type="hidden" name="team_id" value={e.id} />
            <SubmitButton className="btn-peligro" confirmar={`¿Quitar la imagen de ${e.name}?`}>Quitar imagen</SubmitButton>
          </form>
        )}
      </div>

      {miInvitacion && yo && (
        <section className="card flex flex-wrap items-center justify-between gap-4 border-acento/60 p-6">
          <div>
            <h2 className="font-semibold">Este equipo te seleccionó como {miInvitacion.role === "subcapitan" ? "subcapitán" : "jugador"}</h2>
            <p className="mt-1 text-sm text-suave">Confirma si eres parte de {e.name}.</p>
          </div>
          <RespuestaInvitacion equipo={e.id} nombre={e.name} userId={yo} />
        </section>
      )}

      {e.description && <p className="card p-6 text-sm whitespace-pre-line wrap-anywhere">{e.description}</p>}

      <section className="card p-6">
        <h2 className="mb-4 font-semibold">Plantilla</h2>
        <ul className="divide-y divide-borde">
          {miembros.map((m) => (
            <li key={m.profile.id} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar src={m.profile.avatar_url} nombre={m.profile.display_name} size={36} />
              <div className="min-w-0 flex-1 basis-40">
                <Link href={`/jugadores/${m.profile.id}`} className="font-semibold wrap-anywhere hover:text-acento">{m.profile.display_name}</Link>
                <p className="text-xs text-suave">
                  <span className={ORDEN[m.role] < 2 ? "text-acento" : ""}>{PUESTOS[m.role]}</span>
                  {linea(m) && ` · ${linea(m)}`}
                  {m.profile.country && ` · ${m.profile.country}`}
                </p>
              </div>
              {dirige && m.role !== "capitan" && m.profile.id !== yo && (
                <div className="flex flex-wrap gap-2">
                  {esCapitan && (m.role === "subcapitan" ? rol(m, "titular", "Quitar subcapitanía") : <>{rol(m, "subcapitan", "Hacer subcapitán")}{m.role === "titular" ? rol(m, "suplente", "Pasar a suplente") : rol(m, "titular", "Pasar a titular")}</>)}
                  <form action={quitarMiembro}>
                    <input type="hidden" name="team_id" value={e.id} />
                    <input type="hidden" name="user_id" value={m.profile.id} />
                    <SubmitButton className="btn-peligro px-2 py-1 text-xs" confirmar={`¿Quitar a ${m.profile.display_name} del equipo?`}>Quitar</SubmitButton>
                  </form>
                </div>
              )}
            </li>
          ))}
          {miPuesto && pendientes.map((p) => (
            <li key={p.profile.id} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar src={p.profile.avatar_url} nombre={p.profile.display_name} size={36} />
              <div className="min-w-0 flex-1 basis-40">
                <Link href={`/jugadores/${p.profile.id}`} className="font-semibold wrap-anywhere hover:text-acento">{p.profile.display_name}</Link>
                <p className="text-xs text-suave">{p.role === "subcapitan" ? "Subcapitán" : "Jugador"} · <span className="text-sky-300">Falta que confirme</span></p>
              </div>
              {dirige && (
                <form action={quitarInvitacion}>
                  <input type="hidden" name="team_id" value={e.id} /><input type="hidden" name="user_id" value={p.profile.id} />
                  <SubmitButton className="btn-peligro px-2 py-1 text-xs">Retirar</SubmitButton>
                </form>
              )}
            </li>
          ))}
        </ul>
        {miPuesto && !esCapitan && yo && (
          <form action={quitarMiembro} className="mt-4">
            <input type="hidden" name="team_id" value={e.id} />
            <input type="hidden" name="user_id" value={yo} />
            <SubmitButton className="btn-peligro" confirmar="¿Seguro que quieres salir del equipo?">Salir del equipo</SubmitButton>
          </form>
        )}
      </section>

      {dirige && (
        <section className="card border-acento/40 space-y-5 p-6">
          <div>
            <h2 className="font-semibold">Agregar jugadores</h2>
            <p className="mt-1 text-sm text-suave">
              {libres ? `${libres === 1 ? "Queda 1 puesto" : `Quedan ${libres} puestos`} de ${MAX_EQUIPO}. Cada jugador debe confirmar en la web.` : `Los ${MAX_EQUIPO} puestos están ocupados. Quita a alguien para agregar a otro.`}
            </p>
          </div>
          {libres > 0 && (
            <>
              <Invitar
                equipo={e.id} juego={e.game} elegidos={[...miembros, ...pendientes].map((m) => m.profile.id)}
                faltaSub={![...miembros, ...pendientes].some((m) => m.role === "subcapitan")}
              />
              {codigo && (
                <div className="border-t border-borde pt-4 text-sm text-suave">
                  <p>También pueden entrar con este enlace, sin que los busques. Compártelo solo con tu equipo.</p>
                  <p className="mt-2 break-all text-texto select-all">www.scrimmaniacos.com/equipos/unirse?codigo={codigo as string}</p>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {esCapitan && yo && (
        <section className="card p-6">
          <h2 className="mb-4 font-semibold">Editar equipo</h2>
          <EditorEscudo equipo={e} userId={yo} />
          <form action={editarEquipo} className="mt-6 space-y-5">
            <input type="hidden" name="team_id" value={e.id} />
            <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
              <div><label className="label" htmlFor="name">Nombre</label><input id="name" name="name" className="input" defaultValue={e.name} required minLength={3} maxLength={40} /></div>
              <div><label className="label" htmlFor="tag">Tag</label><input id="tag" name="tag" className="input uppercase" defaultValue={e.tag} required pattern="[A-Za-z0-9]{2,5}" /></div>
            </div>
            <div><label className="label" htmlFor="description">Descripción</label><textarea id="description" name="description" className="input min-h-20" defaultValue={e.description ?? ""} maxLength={300} /></div>
            <CamposRedes valores={Object.fromEntries(redes.map((r) => [r.red, r.url]))} />
            <SubmitButton>Guardar</SubmitButton>
          </form>
          <form action={eliminarEquipo} className="mt-6 border-t border-borde pt-4">
            <input type="hidden" name="game" value={e.game} />
            <input type="hidden" name="team_id" value={e.id} />
            <SubmitButton className="btn-peligro" confirmar="Esto elimina el equipo, sus inscripciones y sus puntos del ranking. ¿Continuar?">Eliminar equipo</SubmitButton>
          </form>
        </section>
      )}
    </div>
    </MarcoJuego>
  );
}
