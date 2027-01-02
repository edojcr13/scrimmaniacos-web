import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { esJuego } from "@/lib/labels";
import type { Juego } from "@/lib/types";
import FormEquipo from "./FormEquipo";

export const metadata: Metadata = { title: "Crear equipo" };

export default async function NuevoEquipoPage({ searchParams }: { searchParams: Promise<{ juego?: string }> }) {
  const { juego } = await searchParams;
  const inicial = esJuego(juego) ? juego : "hok";
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/equipos/nuevo?juego=${inicial}`)}`);
  const supabase = await createClient();
  const { data } = await supabase.from("team_members").select("game").eq("user_id", viewer.user.id);

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="titulo mb-2">Crear equipo</h1>
      <p className="mb-6 text-sm text-suave">
        Serás el capitán. Para los torneos por equipos de Honor of Kings y Mobile Legends se necesitan al menos 5 integrantes confirmados.
      </p>
      <FormEquipo
        yo={{ id: viewer.user.id, nombre: viewer.profile.display_name, avatar: viewer.profile.avatar_url }} inicial={inicial}
        ocupados={((data ?? []) as { game: Juego }[]).map((m) => m.game)}
      />
    </div>
  );
}
