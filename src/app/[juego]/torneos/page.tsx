import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import Banner from "@/components/torneo/Banner";
import { FORMATOS } from "@/lib/torneos";
import LocalTime from "@/components/LocalTime";
import Vacio from "@/components/Vacio";
import { ESTADO_TORNEO, JUEGOS, esJuego } from "@/lib/labels";
import type { Tournament } from "@/lib/types";

export const metadata: Metadata = { title: "Torneos" };

export default async function TorneosPage({ params }: { params: Promise<{ juego: string }> }) {
  const { juego } = await params;
  if (!esJuego(juego)) notFound();
  const supabase = await createClient();
  const [{ data }, viewer] = await Promise.all([
    supabase.from("tournaments").select("*, registrations!registrations_tournament_id_fkey(confirmed_at)").eq("game", juego).order("created_at", { ascending: false }),
    getViewer(),
  ]);
  const torneos = (data ?? []) as (Tournament & { registrations: { confirmed_at: string | null }[] })[];
  const activos = torneos.filter((t) => t.status !== "finalizado");
  const pasados = torneos.filter((t) => t.status === "finalizado");

  const Lista = ({ items }: { items: typeof torneos }) => (
    <div className="grid gap-4 sm:grid-cols-2">
      {items.map((t) => (
        <Link key={t.id} href={`/torneos/${t.id}`} className="card block overflow-hidden transition hover:border-acento">
          <Banner t={t} />
          <div className="p-5">
          <div className="flex items-center gap-2">
            <span className={`text-xs ${t.status === "inscripciones" ? "text-emerald-300" : "text-suave"}`}>{ESTADO_TORNEO[t.status]}</span>
          </div>
          <h3 className="mt-2 text-lg font-semibold">{t.name}</h3>
          <p className="mt-1 text-sm text-suave">
            {FORMATOS[t.format].nombre}, {t.mode === "equipos" ? "por equipos" : "individual"}, BO{t.best_of}. {t.registrations.filter((r) => r.confirmed_at).length} de {t.max_participants} cupos
          </p>
          {t.starts_at && <p className="mt-1 text-sm text-suave">Inicio: <LocalTime iso={t.starts_at} /></p>}
          </div>
        </Link>
      ))}
    </div>
  );

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="titulo">Torneos</h1>
        {viewer?.profile.is_admin && <Link href={`/torneos/nuevo?juego=${juego}`} className="btn-primario">Crear torneo</Link>}
      </div>
      <section>
        <h2 className="mb-4 font-semibold text-suave">Activos y próximos</h2>
        {activos.length ? <Lista items={activos} /> : <Vacio>No hay torneos activos de {JUEGOS[juego].corto} por ahora.</Vacio>}
      </section>
      {pasados.length > 0 && (
        <section>
          <h2 className="mb-4 font-semibold text-suave">Finalizados</h2>
          <Lista items={pasados} />
        </section>
      )}
    </div>
  );
}
