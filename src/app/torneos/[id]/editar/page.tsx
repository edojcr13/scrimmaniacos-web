import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { editarTorneo } from "@/app/acciones";
import DateTimeInput from "@/components/DateTimeInput";
import MarcoJuego from "@/components/MarcoJuego";
import SubmitButton from "@/components/SubmitButton";
import { esJuego } from "@/lib/labels";
import type { Tournament } from "@/lib/types";

export const metadata: Metadata = { title: "Editar torneo" };

export default async function EditarTorneoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=/torneos/${id}/editar`);
  if (!viewer.profile.is_admin) redirect(`/torneos/${id}`);
  const supabase = await createClient();
  const { data } = await supabase.from("tournaments").select("*").eq("id", id).maybeSingle();
  const t = data as unknown as Tournament | null;
  if (!t || !esJuego(t.game)) notFound();
  const abierto = t.status === "inscripciones" || t.status === "borrador";

  return (
    <MarcoJuego juego={t.game} activo="torneos">
      <div className="mx-auto max-w-2xl">
        <h1 className="titulo mb-6">Editar torneo</h1>
        <form action={editarTorneo} className="card space-y-5 p-6">
          <input type="hidden" name="tournament_id" value={t.id} />
          <div>
            <label className="label" htmlFor="name">Nombre</label>
            <input id="name" name="name" className="input" required minLength={3} maxLength={80} defaultValue={t.name} />
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="best_of">Partidas por serie</label>
              <select id="best_of" name="best_of" className="input" defaultValue={t.best_of} disabled={!abierto}>
                {[1, 3, 5, 7].map((n) => <option key={n} value={n}>Bo{n}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="max_participants">Cupos</label>
              <input id="max_participants" name="max_participants" type="number" min={2} max={128} required defaultValue={t.max_participants} disabled={!abierto} className="input" />
            </div>
            <div>
              <label className="label">Inicio</label>
              <DateTimeInput name="starts_at" defaultValue={t.starts_at ?? undefined} />
            </div>
          </div>
          {!abierto && <p className="text-sm text-suave">El bracket ya se sorteó, por eso no se cambian los cupos ni las partidas por serie.</p>}
          <div>
            <label className="label" htmlFor="description">Descripción y premios</label>
            <textarea id="description" name="description" className="input min-h-20" defaultValue={t.description ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="rules">Reglamento</label>
            <textarea id="rules" name="rules" className="input min-h-32" defaultValue={t.rules ?? ""} />
          </div>
          <SubmitButton>Guardar cambios</SubmitButton>
        </form>
      </div>
    </MarcoJuego>
  );
}
