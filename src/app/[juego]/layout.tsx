import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MarcoJuego from "@/components/MarcoJuego";
import { JUEGOS, esJuego } from "@/lib/labels";

type Props = { params: Promise<{ juego: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { juego } = await params;
  if (!esJuego(juego)) return {};
  const { nombre, intro } = JUEGOS[juego];
  return { title: { default: nombre, template: `%s de ${nombre} · Scrim Maníacos` }, description: intro };
}

export default async function JuegoLayout({ params, children }: Props & { children: React.ReactNode }) {
  const { juego } = await params;
  if (!esJuego(juego)) notFound();
  return <MarcoJuego juego={juego}>{children}</MarcoJuego>;
}
