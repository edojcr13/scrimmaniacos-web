import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import Vacio from "@/components/Vacio";
import Invitaciones from "@/components/equipo/Invitaciones";
import Logo from "@/components/TeamLogo";
import { JUEGOS, esJuego } from "@/lib/labels";
import type { Team } from "@/lib/types";

export const metadata: Metadata = { title: "Equipos" };

export default async function EquiposPage({ params }: { params: Promise<{ juego: string }> }) {
  const { juego } = await params;
  if (!esJuego(juego)) notFound();
  const supabase = await createClient();
  const viewer = await getViewer();
  const { data: mia } = viewer ? await supabase.from("team_members").select("team_id").eq("user_id", viewer.user.id).eq("game", juego).maybeSingle() : { data: null };
  const { data } = await supabase.from("teams").select("id, name, tag, game, logo_url, description, team_members(count)").eq("game", juego).order("created_at", { ascending: false });
  const equipos = (data ?? []) as unknown as (Team & { team_members: { count: number }[] })[];

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h1 className="titulo">Equipos</h1>
        <div className="flex gap-2">
          {mia ? <Link href={`/equipos/${mia.team_id}`} className="btn-primario">Mi equipo</Link> : (
            <>
              <Link href="/equipos/unirse" className="btn-secundario">Unirme con código</Link>
              <Link href={`/equipos/nuevo?juego=${juego}`} className="btn-primario">Crear equipo</Link>
            </>
          )}
        </div>
      </div>
      {viewer && <Invitaciones userId={viewer.user.id} juego={juego} />}
      {equipos.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {equipos.map((e) => (
            <Link key={e.id} href={`/equipos/${e.id}`} className="card p-5 transition hover:border-acento">
              <div className="flex items-center gap-3">
                <Logo equipo={e} />
                <div className="min-w-0">
                  <p className="truncate font-semibold">{e.name}</p>
                  <p className="text-xs text-suave">[{e.tag}] {e.team_members[0]?.count === 1 ? "1 integrante" : `${e.team_members[0]?.count ?? 0} integrantes`}</p>
                </div>
              </div>
              {e.description && <p className="mt-3 line-clamp-2 text-sm text-suave">{e.description}</p>}
            </Link>
          ))}
        </div>
      ) : (
        <Vacio>Todavía no hay equipos de {JUEGOS[juego].corto}. Crea el primero.</Vacio>
      )}
    </div>
  );
}
