import Link from "next/link";
import Emblema from "@/components/Emblema";
import { JUEGOS, LISTA_JUEGOS } from "@/lib/labels";

export default function Portada() {
  return (
    <div className="mx-[calc(50%-50vw)] -my-8 flex min-h-[calc(100svh-4rem)] flex-col">
      <header className="px-4 py-8 text-center sm:py-10">
        <h1 className="font-display text-4xl leading-none font-bold text-balance uppercase sm:text-6xl">Elige tu juego</h1>
        <p className="mx-auto mt-3 max-w-xl text-suave">Torneos, scrims, equipos y ranking para la comunidad competitiva de Latinoamérica.</p>
      </header>
      <div className="grid flex-1 md:grid-cols-3">
        {LISTA_JUEGOS.map((j) => (
          <Link
            key={j}
            href={`/${j}`}
            data-juego={j}
            className="group relative flex min-h-52 flex-col justify-end overflow-hidden bg-acento p-6 text-black outline-offset-[-8px] focus-visible:outline-4 focus-visible:outline-black sm:p-8 md:min-h-[26rem]"
          >
            <Emblema
              juego={j}
              className="absolute -top-6 -right-10 size-64 opacity-25 transition-transform duration-500 group-hover:scale-110 motion-reduce:transition-none md:top-8 md:right-auto md:left-1/2 md:size-[22rem] md:-translate-x-1/2"
            />
            <span className="relative font-display text-4xl leading-[0.95] font-bold text-balance uppercase lg:text-5xl">{JUEGOS[j].nombre}</span>
            <span className="relative mt-3 font-medium">{JUEGOS[j].lema}</span>
            <span className="relative mt-5 self-start rounded-lg bg-black px-5 py-2.5 text-sm font-semibold text-white">Entrar a {JUEGOS[j].corto}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
