import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import TablaRanking from "@/components/TablaRanking";
import Vacio from "@/components/Vacio";
import { inscripcionesDe } from "@/lib/datos";
import { ESTADO_TORNEO, JUEGOS, esJuego } from "@/lib/labels";
import { PUNTOS, tablaTorneo } from "@/lib/ranking";
import { getRanking } from "@/lib/supabase/ranking";
import type { Match, Tournament } from "@/lib/types";

export const metadata: Metadata = { title: "Ranking" };

export default async function RankingPage({ params, searchParams }: { params: Promise<{ juego: string }>; searchParams: Promise<{ torneo?: string }> }) {
  const [{ juego }, { torneo }] = await Promise.all([params, searchParams]);
  if (!esJuego(juego)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("tournaments").select("id, name, status, champion_id").eq("game", juego).in("status", ["en_curso", "finalizado"]).order("created_at", { ascending: false }).limit(50);
  const torneos = (data ?? []) as Pick<Tournament, "id" | "name" | "status" | "champion_id">[];
  const t = torneos.find((x) => x.id === torneo);

  const filas = t
    ? await Promise.all([supabase.from("matches").select("*").eq("tournament_id", t.id), inscripcionesDe(supabase, t.id)]).then(([m, i]) => tablaTorneo((m.data ?? []) as Match[], i.filter((r) => r.confirmed_at), t.champion_id))
    : await getRanking({ juego });

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="titulo mb-2">{t ? `Ranking de ${t.name}` : `Ranking de ${JUEGOS[juego].corto}`}</h1>
      <p className="mb-6 text-sm text-suave">{PUNTOS.victoria} puntos por cada serie ganada en torneos oficiales y {PUNTOS.titulo} por cada título. Los pases directos no suman. <Link href="/ranking" className="text-acento hover:underline">Ver el ranking de toda la comunidad</Link></p>
      {torneos.length > 0 && (
        <form className="mb-6 flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-56">
            <label className="label" htmlFor="torneo">Mostrar</label>
            <select id="torneo" name="torneo" className="input" defaultValue={t?.id ?? ""} key={t?.id ?? ""}>
              <option value="">Todos los torneos de {JUEGOS[juego].corto}</option>
              {torneos.map((x) => <option key={x.id} value={x.id}>{x.name} ({ESTADO_TORNEO[x.status].toLowerCase()})</option>)}
            </select>
          </div>
          <button className="btn-secundario">Ver</button>
          {t && <Link href={`/torneos/${t.id}`} className="py-2 text-sm text-acento hover:underline">Abrir el torneo</Link>}
        </form>
      )}
      {filas.length ? <TablaRanking filas={filas} /> : <Vacio>El ranking de {JUEGOS[juego].nombre} se llenará con los resultados del primer torneo.</Vacio>}
    </div>
  );
}
