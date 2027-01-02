import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getConfig } from "@/lib/supabase/comunidad";
import { createClient, getViewer } from "@/lib/supabase/server";
import AvisoDiscord from "./AvisoDiscord";
import PanelComunidad from "./PanelComunidad";

export const metadata: Metadata = { title: "Comunidad" };

export default async function ComunidadPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/admin/comunidad");
  if (!viewer.profile.is_admin) redirect("/?error=" + encodeURIComponent("Esta sección es solo para la administración."));
  const esDueno = !!viewer.profile.is_owner;
  const { data } = esDueno ? await (await createClient()).rpc("get_discord_aviso") : { data: null };
  const aviso = data as { activo: boolean; rol: string | null } | null;
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin" className="text-sm text-acento hover:underline">Volver a administración</Link>
      <h1 className="titulo mt-2">Comunidad</h1>
      <p className="mt-2 mb-6 text-sm text-suave">El Discord oficial, las redes, los canales que transmiten y el asistente que responde dudas.</p>
      <PanelComunidad config={await getConfig()} esDueno={esDueno} />
      {aviso && <div className="mt-6"><AvisoDiscord key={aviso.activo ? "si" : "no"} activo={aviso.activo} rol={aviso.rol} /></div>}
    </div>
  );
}
