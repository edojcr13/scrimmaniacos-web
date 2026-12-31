import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import Discord from "@/components/Discord";
import { Punto } from "@/components/EnVivo";
import Vacio from "@/components/Vacio";
import { getEnVivo } from "@/lib/supabase/comunidad";

export const metadata: Metadata = { title: "En vivo", description: "Mira las transmisiones de los torneos y scrims de Scrim Maniacos." };

export default async function EnVivoPage({ searchParams }: { searchParams: Promise<{ canal?: string }> }) {
  const [{ canal }, canales, h] = await Promise.all([searchParams, getEnVivo(), headers()]);
  const c = canales.find((x) => x.canal === canal) ?? canales.find((x) => x.vivo) ?? canales[0];
  // Twitch solo se muestra en los dominios que se le indican.
  const parent = [...new Set(["www.scrimmaniacos.com", "scrimmaniacos.com", (h.get("host") ?? "").split(":")[0]])].filter(Boolean).map((d) => `parent=${encodeURIComponent(d)}`).join("&");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="titulo">En vivo</h1>
        <p className="mt-2 text-sm text-suave">Los torneos y scrims que transmiten nuestros casters.</p>
      </div>
      {!c ? <Vacio>Todavía no hay canales de transmisión. Vuelve pronto.</Vacio> : (
        <>
          {canales.length > 1 && (
            <nav aria-label="Canales" className="flex flex-wrap gap-2">
              {canales.map((x) => <Link key={x.canal} href={`/en-vivo?canal=${x.canal}`} aria-current={x.canal === c.canal ? "page" : undefined} className="inline-flex items-center gap-2 rounded-lg bg-white/5 px-4 py-2 text-sm font-semibold text-suave hover:text-texto aria-[current=page]:bg-acento aria-[current=page]:text-black">{x.vivo && <Punto />}{x.canal}{x.vivo && <span className="sr-only">, en vivo</span>}</Link>)}
            </nav>
          )}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
            <div className="min-w-0">
              <div className="h-[300px] w-full sm:aspect-video sm:h-auto overflow-hidden rounded-xl border border-borde bg-black">
                <iframe key={c.canal} title={`Transmisión de ${c.canal}`} src={`https://player.twitch.tv/?channel=${c.canal}&${parent}&muted=true&autoplay=${c.vivo}`} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen className="size-full" />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{c.nota || c.canal}</h2>
                  <p className="text-sm text-suave">{c.vivo ? <span className="inline-flex items-center gap-2 text-red-300"><Punto />Transmitiendo ahora</span> : "No está transmitiendo en este momento."}{c.vivo && " Empieza en silencio: sube el volumen en el reproductor."}</p>
                </div>
                <a href={`https://www.twitch.tv/${c.canal}`} target="_blank" rel="noreferrer" className="btn-secundario">Abrir en Twitch</a>
              </div>
            </div>
            <iframe key={`chat-${c.canal}`} title={`Chat de ${c.canal}`} src={`https://www.twitch.tv/embed/${c.canal}/chat?${parent}&darkpopout`} className="h-[28rem] w-full rounded-xl border border-borde lg:h-full lg:min-h-[28rem]" />
          </div>
        </>
      )}
      <Discord />
    </div>
  );
}
