import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase/server";
import { esJuego } from "@/lib/labels";
import FormTorneo from "../FormTorneo";

export const metadata: Metadata = { title: "Crear torneo" };

export default async function NuevoTorneoPage({ searchParams }: { searchParams: Promise<{ juego?: string }> }) {
  const { juego } = await searchParams;
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/torneos/nuevo");
  if (!viewer.profile.is_admin) redirect("/?error=" + encodeURIComponent("Solo los administradores pueden crear torneos."));

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="titulo mb-6">Crear torneo</h1>
      <FormTorneo juego={esJuego(juego) ? juego : "hok"} />
    </div>
  );
}
