import Link from "next/link";
import { Suspense } from "react";
import Discord from "@/components/Discord";
import { AvisoEnVivo } from "@/components/EnVivo";
import Cuadro from "@/components/Cuadro";
import Redes from "@/components/Redes";
import Emblema from "@/components/Emblema";
import { JUEGOS, LISTA_JUEGOS } from "@/lib/labels";
import { getCuadros } from "@/lib/supabase/cuadros";

export default async function Portada() {
  const cuadros = await getCuadros();
  return (
    <div className="py-4 sm:py-8">
      <Suspense><AvisoEnVivo /></Suspense>
      <header className="mx-auto mb-10 max-w-3xl text-center sm:mb-14">
        <p className="font-rotulo text-lg font-bold text-violet-300">Temporada competitiva {new Date().getFullYear()}</p>
        <h1 className="mt-3 font-display text-3xl leading-tight font-black text-balance uppercase sm:text-5xl">
          ¿Qué juego <span className="bg-linear-to-r from-white via-acento to-purple-500 bg-clip-text text-transparent">escoges?</span>
        </h1>
        <p className="mt-4 text-suave sm:text-lg">Batalla por la gloria. Selecciona tu arena competitiva.</p>
      </header>

      <div className="grid gap-6 md:grid-cols-3">
        {LISTA_JUEGOS.map((j) => (
          <Link
            key={j}
            href={`/${j}`}
            data-juego={j}
            className="group relative flex flex-col items-center overflow-hidden rounded-2xl border border-borde border-t-4 border-t-acento bg-panel p-6 text-center transition duration-300 hover:-translate-y-2 hover:border-acento hover:shadow-[0_20px_45px_-10px] hover:shadow-acento/40 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-acento motion-reduce:transform-none"
          >
            <span className="mb-5 font-rotulo font-bold text-acento">{JUEGOS[j].etiqueta}</span>
            <span className="mb-6 flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-borde bg-black/50">
              <Cuadro medio={cuadros[`portada-${j}`]} className="transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none">
                <Emblema juego={j} className="size-32 text-acento transition-transform duration-300 group-hover:scale-110 motion-reduce:transform-none" />
              </Cuadro>
            </span>
            <span className="font-display text-lg leading-snug font-bold text-balance lg:text-xl">{JUEGOS[j].nombre}</span>
            <span className="mt-2 mb-6 text-sm text-suave">{JUEGOS[j].lema}</span>
            <span className="mt-auto w-full rounded-xl border border-acento/40 bg-acento/10 py-3 font-rotulo text-base font-bold text-acento transition-colors group-hover:bg-acento group-hover:text-black">
              Entrar a la arena
            </span>
          </Link>
        ))}
      </div>
      <div className="mt-10 space-y-6"><Suspense><Discord /></Suspense><Suspense><Redes /></Suspense></div>
    </div>
  );
}
