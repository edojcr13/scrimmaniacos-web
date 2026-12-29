import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase/server";
import { getCruces, getFilasPersonajes } from "@/lib/supabase/personajes";
import { datosMoba, nombresDeFabrica, personajesDe } from "@/lib/catalogo";
import { JUEGOS, LISTA_JUEGOS, esJuego } from "@/lib/labels";
import type { Completo } from "./Editor";
import Panel from "./Panel";
import TraerCruces from "./TraerCruces";

export const metadata: Metadata = { title: "Personajes" };
/** Traer los cruces consulta un servicio externo y puede tardar. */
export const maxDuration = 60;

export default async function PersonajesPage({ searchParams }: { searchParams: Promise<{ juego?: string }> }) {
  const { juego: pedido } = await searchParams;
  const juego = typeof pedido === "string" && esJuego(pedido) ? pedido : "hok";
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/admin/personajes");
  if (!viewer.profile.is_admin && !viewer.profile.is_designer) redirect("/?error=" + encodeURIComponent("Esta sección es solo para la administración."));

  const [filas, cruces] = await Promise.all([getFilasPersonajes(juego), getCruces(juego)]);
  const fabrica = new Set(nombresDeFabrica(juego));
  const cambiados = new Set(filas.filter((f) => f.data).map((f) => f.name));
  const heroes = juego === "champions" ? null : new Map(datosMoba(juego, filas, cruces.datos).heroes.map((h) => [h.n, h]));
  const lista: Completo[] = personajesDe(juego, filas).map((p) => {
    const h = heroes?.get(p.n);
    return {
      ...p, agregado: !fabrica.has(p.n), cambiado: cambiados.has(p.n),
      heroe: h && { l: h.l, tier: h.tier, d: h.d, frente: h.frente, control: h.control, clase: h.clase, por: h.por, contra: h.contra },
      pokemon: p.t1 && { t1: p.t1, t2: p.t2 ?? "" },
    };
  });

  return (
    <div data-juego={juego} className="space-y-6">
      <div className="max-w-3xl">
        <Link href={viewer.profile.is_admin ? "/admin" : "/admin/apariencia"} className="text-sm text-acento hover:underline">Volver a {viewer.profile.is_admin ? "administración" : "apariencia"}</Link>
        <h1 className="titulo mt-2">Personajes</h1>
        <p className="mt-2 text-sm text-suave">Toca uno para ponerle imagen o corregir sus datos. Sube arte propio o que tengas permiso de usar.</p>
      </div>
      <nav aria-label="Juego" className="flex flex-wrap gap-2">
        {LISTA_JUEGOS.map((j) => (
          <Link key={j} href={`/admin/personajes?juego=${j}`} aria-current={j === juego ? "page" : undefined} className="rounded-lg bg-white/5 px-4 py-2 text-sm font-semibold text-suave hover:text-texto aria-[current=page]:bg-acento aria-[current=page]:text-black">{JUEGOS[j].corto}</Link>
        ))}
      </nav>
      {juego === "mlbb" && <TraerCruces ultima={cruces.fecha} faltan={nombresDeFabrica("mlbb").filter((n) => !cruces.datos[n]).length} />}
      <Panel key={juego} juego={juego} lista={lista} />
    </div>
  );
}
