import type { Metadata } from "next";
import Link from "next/link";
import TablaRanking from "@/components/TablaRanking";
import Vacio from "@/components/Vacio";
import { JUEGOS, LISTA_JUEGOS } from "@/lib/labels";
import { PUNTOS } from "@/lib/ranking";
import { getRanking } from "@/lib/supabase/ranking";

export const metadata: Metadata = { title: "Ranking de la comunidad", description: "Puntos de equipos y jugadores en todos los torneos de Scrim Maniacos." };

const VER = [["", "Todos"], ["equipos", "Equipos"], ["jugadores", "Jugadores"]] as const;

export default async function RankingComunidad({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  const actual = ver === "equipos" || ver === "jugadores" ? ver : undefined;
  const filas = await getRanking({ ver: actual });
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="titulo mb-2">Ranking de la comunidad</h1>
      <p className="mb-6 text-sm text-suave">Suma todos los torneos oficiales de los tres juegos: {PUNTOS.victoria} puntos por serie ganada y {PUNTOS.titulo} por título. Los pases directos no suman.</p>
      <nav aria-label="Qué mostrar" className="mb-4 flex flex-wrap gap-2">
        {VER.map(([v, t]) => <Link key={v} href={v ? `/ranking?ver=${v}` : "/ranking"} aria-current={(actual ?? "") === v ? "page" : undefined} className="btn-secundario px-3 py-1.5 text-sm aria-[current=page]:border-acento aria-[current=page]:text-acento">{t}</Link>)}
      </nav>
      {filas.length ? <TablaRanking filas={filas} conJuego /> : <Vacio>Se llenará con los resultados del primer torneo.</Vacio>}
      <p className="mt-6 text-sm text-suave">Por juego: {LISTA_JUEGOS.map((j, i) => <span key={j}>{i > 0 && ", "}<Link href={`/${j}/ranking`} className="text-acento hover:underline">{JUEGOS[j].corto}</Link></span>)}</p>
    </div>
  );
}
