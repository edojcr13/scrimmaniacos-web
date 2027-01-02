import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import GameBadge from "@/components/GameBadge";
import Vacio from "@/components/Vacio";
import { ESTADO_TORNEO } from "@/lib/labels";
import type { Tournament } from "@/lib/types";

export const metadata: Metadata = { title: "Administración" };

type Quien = { team: { name: string } | null; player: { display_name: string } | null } | null;
const quien = (q: Quien) => q?.team?.name ?? q?.player?.display_name ?? "Retirado";

export default async function AdminPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/admin");
  if (!viewer.profile.is_admin) redirect("/?error=" + encodeURIComponent("Esta sección es solo para administradores."));

  const supabase = await createClient();
  const [{ data: torneos }, { data: pendientes }] = await Promise.all([
    supabase.from("tournaments").select("*").neq("status", "finalizado").order("created_at", { ascending: false }),
    supabase.from("matches").select("id, status, help_at, tournament:tournaments!matches_tournament_id_fkey(id, name), a:registrations!matches_a_id_fkey(team:teams(name), player:profiles!registrations_player_id_fkey(display_name)), b:registrations!matches_b_id_fkey(team:teams(name), player:profiles!registrations_player_id_fkey(display_name))").or("status.in.(disputa,reportado),help_at.not.is.null").order("help_at", { nullsFirst: false }),
  ]);
  const revisar = (pendientes ?? []) as unknown as { id: string; status: string; help_at: string | null; tournament: { id: string; name: string }; a: Quien; b: Quien }[];
  const disputas = revisar.filter((m) => m.status === "disputa" || m.help_at);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="titulo">Administración</h1>
        <div className="flex flex-wrap gap-3">
          {(viewer.profile.is_owner || viewer.profile.is_designer) && <Link href="/admin/apariencia" className="btn-secundario">Apariencia</Link>}
          <Link href="/admin/personajes" className="btn-secundario">Personajes</Link>
          <Link href="/admin/champions" className="btn-secundario">Datos de Champions</Link>
          <Link href="/admin/comunidad" className="btn-secundario">Comunidad</Link>
          <Link href="/admin/usuarios" className="btn-secundario">Personas registradas</Link>
          <Link href="/admin/staff" className="btn-secundario">Staff y registro</Link>
          <Link href="/torneos/nuevo" className="btn-primario">Crear torneo</Link>
        </div>
      </div>

      <section>
        <h2 className="mb-3 font-semibold">Llaves que necesitan ayuda ({disputas.length})</h2>
        {disputas.length ? (
          <ul className="card divide-y divide-borde text-sm">
            {disputas.map((m) => (
              <li key={m.id} className="flex items-center justify-between px-4 py-3">
                <span className="min-w-0"><span className="block font-semibold wrap-anywhere">{quien(m.a)} contra {quien(m.b)}</span><span className="block text-suave">{m.tournament.name}, {m.status === "disputa" ? "resultado en disputa" : "llamaron a la administración"}</span></span>
                <Link href={`/llaves/${m.id}`} className="shrink-0 pl-4 text-acento hover:underline">Abrir llave</Link>
              </li>
            ))}
          </ul>
        ) : (
          <Vacio>Nadie necesita ayuda ahora.</Vacio>
        )}
        {revisar.length > disputas.length && (
          <p className="mt-2 text-xs text-suave">{revisar.length - disputas.length} resultados esperan la confirmación del rival.</p>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Torneos activos y borradores</h2>
        {torneos?.length ? (
          <ul className="card divide-y divide-borde text-sm">
            {(torneos as Tournament[]).map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <GameBadge game={t.game} />
                <Link href={`/torneos/${t.id}`} className="font-semibold hover:text-acento">{t.name}</Link>
                <span className="ml-auto text-suave">{ESTADO_TORNEO[t.status]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Vacio>No hay torneos activos.</Vacio>
        )}
      </section>
    </div>
  );
}
