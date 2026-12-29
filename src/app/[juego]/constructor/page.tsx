import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { limpiarEquipo, type Equipo } from "@/lib/champions/equipo";
import { getBase } from "@/lib/champions/servidor";
import { megasDe, personajesDe } from "@/lib/catalogo";
import { getFilasPersonajes } from "@/lib/supabase/personajes";
import { createClient, getViewer } from "@/lib/supabase/server";
import Constructor from "./Constructor";

export const metadata: Metadata = { title: "Constructor" };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export default async function ConstructorPage({ params, searchParams }: { params: Promise<{ juego: string }>; searchParams: Promise<{ equipo?: string }> }) {
  const { juego } = await params;
  if (juego !== "champions") notFound();
  const { equipo } = await searchParams;
  const [b, filas, viewer, supabase] = await Promise.all([getBase(), getFilasPersonajes("champions"), getViewer(), createClient()]);

  const { data } = viewer ? await supabase.from("champions_teams").select("id, name, format, shared, data").order("updated_at", { ascending: false }) : { data: [] };
  const mios = ((data ?? []) as unknown as Equipo[]).map((e) => ({ ...e, data: limpiarEquipo(e.data, b) }));

  let inicial: Equipo | null = null, de = "", aviso = "";
  if (typeof equipo === "string") {
    inicial = mios.find((e) => e.id === equipo) ?? null;
    if (!inicial && UUID.test(equipo)) {
      const { data: x } = await supabase.rpc("shared_champions_team", { p_id: equipo }).maybeSingle();
      const c = x as { name: string; format: Equipo["format"]; data: unknown; owner: string } | null;
      if (c) { inicial = { id: null, name: c.name, format: c.format, shared: false, data: limpiarEquipo(c.data, b) }; de = c.owner; }
    }
    if (!inicial) aviso = "Ese equipo no existe o su dueño dejó de compartirlo.";
  }

  return (
    <div>
      <h1 className="titulo">Constructor de equipos</h1>
      <p className="mt-2 mb-6 max-w-2xl text-sm text-suave">Arma tus seis Pokémon con las reglas del reglamento {b.reglamento}. Te avisamos de lo que choca y de lo que combina mientras lo armas.</p>
      {aviso && <p role="alert" className="mb-6 text-sm text-red-300">{aviso}</p>}
      <Constructor b={b} personajes={personajesDe("champions", filas).filter((p) => b.pokemon.some((x) => x.n === p.n))} megas={megasDe(filas)} mios={mios} inicial={inicial} de={de} conSesion={!!viewer} />
    </div>
  );
}
