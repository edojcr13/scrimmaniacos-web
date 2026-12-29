import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CLASES_DATO, limpiarEdicion, type Clase } from "@/lib/champions/ediciones";
import { ORIGINAL, getEdiciones } from "@/lib/champions/servidor";
import { getViewer } from "@/lib/supabase/server";
import EditorDatos, { type Dato } from "./EditorDatos";

export const metadata: Metadata = { title: "Datos de Champions" };

export default async function DatosChampionsPage({ searchParams }: { searchParams: Promise<{ dato?: string; q?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/admin/champions");
  if (!viewer.profile.is_admin && !viewer.profile.is_designer) redirect("/?error=" + encodeURIComponent("Esta sección es solo para la administración."));
  const { dato, q } = await searchParams;
  const clase: Clase = typeof dato === "string" && Object.hasOwn(CLASES_DATO, dato) ? (dato as Clase) : "pokemon";
  const b = ORIGINAL, ed = new Map((await getEdiciones()).filter((f) => f.kind === clase).map((f) => [f.id, f.data]));
  const comun = (id: string) => ({ id, editado: ed.has(id), edicion: ed.has(id) ? limpiarEdicion(clase, ed.get(id) as Record<string, unknown>, b) : {} });
  const porNombre = (x: { n: string }, y: { n: string }) => x.n.localeCompare(y.n, "es");
  const lista: Dato[] = (
    clase === "pokemon" ? [...b.pokemon.map((p) => ({ ...comun(p.id), n: p.n, s: p.s, t: p.t, h: p.h, m: p.m })), ...b.megas.map((p) => ({ ...comun(p.id), n: p.n, s: p.s, t: p.t, h: p.h, mega: true }))]
    : clase === "movimiento" ? Object.entries(b.movimientos).map(([id, m]) => ({ ...comun(id), n: m.n, d: m.d, tm: m.t, c: m.c, p: m.p, a: m.a, pr: m.pr }))
    : Object.entries(clase === "habilidad" ? b.habilidades : b.objetos).map(([id, x]) => ({ ...comun(id), n: x.n, d: x.d }))
  ).sort(porNombre);
  const opciones = (o: Record<string, { n: string }>) => (clase === "pokemon" ? Object.entries(o).map(([id, x]) => ({ id, n: x.n })).sort(porNombre) : []);

  return (
    <div data-juego="champions" className="space-y-6">
      <div className="max-w-3xl">
        <Link href={viewer.profile.is_admin ? "/admin" : "/admin/apariencia"} className="text-sm text-acento hover:underline">Volver a {viewer.profile.is_admin ? "administración" : "apariencia"}</Link>
        <h1 className="titulo mt-2">Datos de Champions</h1>
        <p className="mt-2 text-sm text-suave">Corrige lo que cambie con un parche. Tus cambios se aplican sobre los datos del juego y puedes deshacerlos cuando quieras. Las imágenes van en <Link href="/admin/personajes?juego=champions" className="text-acento hover:underline">Personajes</Link>.</p>
      </div>
      <nav aria-label="Datos" className="flex flex-wrap gap-2">
        {Object.entries(CLASES_DATO).map(([v, t]) => <Link key={v} href={`/admin/champions?dato=${v}`} aria-current={v === clase ? "page" : undefined} className="rounded-lg bg-white/5 px-4 py-2 text-sm font-semibold text-suave hover:text-texto aria-[current=page]:bg-acento aria-[current=page]:text-black">{t}</Link>)}
      </nav>
      <EditorDatos key={clase} clase={clase} lista={lista} inicial={typeof q === "string" ? q : ""} habilidades={opciones(b.habilidades)} movimientos={opciones(b.movimientos)} />
    </div>
  );
}
