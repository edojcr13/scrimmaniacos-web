import Link from "next/link";
import { confirmarEquipo, quitarInvitacion } from "@/app/acciones";
import GameBadge from "@/components/GameBadge";
import SubmitButton from "@/components/SubmitButton";
import Logo from "@/components/TeamLogo";
import { esJuego } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import type { Juego, Team } from "@/lib/types";

type Invitacion = { role: "subcapitan" | "titular"; team: Pick<Team, "id" | "name" | "tag" | "logo_url" | "game"> & { capitan: { display_name: string } | null } };

/** Equipos que seleccionaron a esta persona y esperan su confirmación. Si no hay, no aparece. */
export default async function Invitaciones({ userId, juego }: { userId: string; juego?: Juego }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("team_invites")
    .select("role, team:teams(id, name, tag, logo_url, game, capitan:profiles!teams_captain_id_fkey(display_name))")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  const lista = ((data ?? []) as unknown as Invitacion[]).filter((i) => i.team && esJuego(i.team.game) && (!juego || i.team.game === juego));
  if (!lista.length) return null;

  return (
    <section id="invitaciones" className="card mb-8 scroll-mt-28 border-acento/60 p-6">
      <h2 className="font-semibold">{lista.length === 1 ? "Un equipo te seleccionó" : `${lista.length} equipos te seleccionaron`}</h2>
      <p className="mt-1 text-sm text-suave">Confirma solo si juegas ahí. Puedes estar en un equipo por juego.</p>
      <ul className="mt-4 divide-y divide-borde">
        {lista.map(({ role, team }) => (
          <li key={team.id} className="flex flex-wrap items-center gap-3 py-3">
            <Logo equipo={team} size={44} />
            <div className="min-w-0 flex-1 basis-48">
              <Link href={`/equipos/${team.id}`} className="font-semibold wrap-anywhere hover:text-acento">[{team.tag}] {team.name}</Link>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-suave"><GameBadge game={team.game} /> {role === "subcapitan" ? "Como subcapitán" : "Como jugador"}{team.capitan && `, capitán ${team.capitan.display_name}`}</p>
            </div>
            <RespuestaInvitacion equipo={team.id} nombre={team.name} userId={userId} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RespuestaInvitacion({ equipo, nombre, userId }: { equipo: string; nombre: string; userId: string }) {
  return (
    <div className="flex gap-2">
      <form action={confirmarEquipo}>
        <input type="hidden" name="team_id" value={equipo} />
        <SubmitButton className="btn-primario px-3 py-2 text-sm">Confirmar</SubmitButton>
      </form>
      <form action={quitarInvitacion}>
        <input type="hidden" name="team_id" value={equipo} /><input type="hidden" name="user_id" value={userId} />
        <SubmitButton className="btn-secundario px-3 py-2 text-sm" confirmar={`¿Rechazar la invitación de ${nombre}?`}>Rechazar</SubmitButton>
      </form>
    </div>
  );
}
