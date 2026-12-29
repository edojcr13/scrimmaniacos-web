import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ListaTextos from "@/components/champions/ListaTextos";
import TablaMovimientos from "@/components/champions/TablaMovimientos";
import { urlPersonaje } from "@/lib/catalogo";
import { roles } from "@/lib/champions/ficha";
import { getBase } from "@/lib/champions/servidor";
import { ESTADISTICAS } from "@/lib/champions/tipos";
import { getFilasPersonajes } from "@/lib/supabase/personajes";
import ListaPokemon, { type Tarjeta } from "./ListaPokemon";

export const metadata: Metadata = { title: "Fichas" };

const VISTAS = { pokemon: "Pokémon", movimientos: "Movimientos", habilidades: "Habilidades", objetos: "Objetos", naturalezas: "Naturalezas" } as const;
const GRUPO = { mega: 3, baya: 2, resiste: 2, tipo: 1, otro: 0 };

export default async function FichasPage({ params, searchParams }: { params: Promise<{ juego: string }>; searchParams: Promise<{ ver?: string }> }) {
  const { juego } = await params;
  if (juego !== "champions") notFound();
  const { ver: pedido } = await searchParams;
  const ver = typeof pedido === "string" && Object.hasOwn(VISTAS, pedido) ? (pedido as keyof typeof VISTAS) : "pokemon";
  const [b, filas] = await Promise.all([getBase(), getFilasPersonajes("champions")]);

  let vista: React.ReactNode;
  if (ver === "pokemon") {
    const img = new Map(filas.filter((f) => f.image).map((f) => [f.name, urlPersonaje(f.image!)]));
    const conMega = new Set(b.megas.map((m) => m.de));
    const lista: Tarjeta[] = b.pokemon.map((p) => ({ id: p.id, n: p.n, t: p.t, s: p.s, h: p.h.map((h) => b.habilidades[h].n), roles: roles(p, p.m, b).map((r) => r.titulo), img: img.get(p.n), ...(conMega.has(p.id) && { mega: true as const }) }));
    vista = <ListaPokemon lista={lista} roles={[...new Set(lista.flatMap((p) => p.roles))].sort((x, y) => x.localeCompare(y, "es"))} />;
  } else if (ver === "movimientos") {
    vista = <TablaMovimientos lista={Object.entries(b.movimientos).map(([id, m]) => ({ id, ...m }))} />;
  } else if (ver === "habilidades") {
    const quien = new Map<string, string[]>();
    for (const p of [...b.pokemon, ...b.megas]) for (const h of p.h) quien.set(h, [...(quien.get(h) ?? []), p.n]);
    vista = <ListaTextos que="habilidad" lista={Object.entries(b.habilidades).filter(([id]) => quien.has(id)).map(([id, h]) => ({ id, ...h, extra: quien.get(id)!.join(", ") })).sort((x, y) => x.n.localeCompare(y.n, "es"))} />;
  } else if (ver === "objetos") {
    vista = <ListaTextos que="objeto" lista={Object.entries(b.objetos).sort(([, x], [, y]) => GRUPO[x.g] - GRUPO[y.g] || x.n.localeCompare(y.n, "es")).map(([id, o]) => ({ id, n: o.n, d: o.d }))} />;
  } else {
    vista = <ListaTextos que="naturaleza" lista={Object.entries(b.naturalezas).map(([id, x]) => ({ id, n: x.n, d: x.mas ? `Sube un 10 % ${ESTADISTICAS[x.mas]} y baja un 10 % ${ESTADISTICAS[x.menos!]}.` : "No cambia ninguna estadística." })).sort((x, y) => x.n.localeCompare(y.n, "es"))} />;
  }

  return (
    <div>
      <h1 className="titulo">Fichas de Pokémon Champions</h1>
      <p className="mt-2 mb-6 max-w-3xl text-sm text-suave">Todo lo que permite el reglamento {b.reglamento}, con su efecto en combate. Abre un Pokémon para ver sus funciones, con quién combina y quién lo complica.</p>
      <nav aria-label="Fichas" className="mb-6 flex flex-wrap gap-2">
        {Object.entries(VISTAS).map(([v, t]) => (
          <Link key={v} href={v === "pokemon" ? "/champions/fichas" : `/champions/fichas?ver=${v}`} aria-current={v === ver ? "page" : undefined} className="rounded-lg bg-white/5 px-4 py-2 text-sm font-semibold text-suave hover:text-texto aria-[current=page]:bg-acento aria-[current=page]:text-black">{t}</Link>
        ))}
      </nav>
      {vista}
      <p className="mt-6 text-xs text-suave">Datos del {new Date(b.fecha + "T12:00:00Z").toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" })}, de <a href="https://github.com/smogon/pokemon-showdown" target="_blank" rel="noreferrer" className="underline">Pokémon Showdown</a> (licencia MIT). Las descripciones son propias.</p>
    </div>
  );
}
