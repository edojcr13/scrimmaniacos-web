import Link from "next/link";
import { getConfig, getEnVivo } from "@/lib/supabase/comunidad";
import EnlaceActivo from "./EnlaceActivo";

export const Punto = () => <span aria-hidden className="inline-block size-2 rounded-full bg-red-500 motion-safe:animate-pulse" />;

/** Enlace del menú, con un punto rojo cuando alguien transmite. */
export async function EnlaceEnVivo() {
  const { twitch } = await getConfig();
  if (!twitch.canales.length) return null;
  const vivo = (await getEnVivo()).some((c) => c.vivo);
  return <EnlaceActivo href="/en-vivo" className="inline-flex items-center gap-1.5 whitespace-nowrap hover:text-texto aria-[current=page]:text-acento">{vivo && <Punto />}En vivo{vivo && <span className="sr-only">, transmitiendo ahora</span>}</EnlaceActivo>;
}

/** Aviso de la portada mientras hay transmisión. */
export async function AvisoEnVivo() {
  const vivos = (await getEnVivo()).filter((c) => c.vivo);
  if (!vivos.length) return null;
  return (
    <Link href={`/en-vivo?canal=${vivos[0].canal}`} className="mb-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-3 text-center hover:bg-red-500/20">
      <Punto /><strong>En vivo ahora</strong><span>{vivos.map((c) => c.nota || c.canal).join(", ")}</span><span className="font-semibold text-acento">Ver transmisión</span>
    </Link>
  );
}
