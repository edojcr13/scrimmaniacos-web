import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import MarcoJuego from "@/components/MarcoJuego";
import { esJuego } from "@/lib/labels";
import type { Tournament } from "@/lib/types";
import FormTorneo from "../../FormTorneo";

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

  return (
    <MarcoJuego juego={t.game} activo="torneos">
      <div className="mx-auto max-w-3xl">
        <h1 className="titulo mb-6">Editar torneo</h1>
        <FormTorneo t={t} juego={t.game} />
      </div>
    </MarcoJuego>
  );
}
