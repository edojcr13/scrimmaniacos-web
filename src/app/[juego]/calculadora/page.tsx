import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBase } from "@/lib/champions/servidor";
import { megasDe, personajesDe } from "@/lib/catalogo";
import { getFilasPersonajes } from "@/lib/supabase/personajes";
import Calculadora from "./Calculadora";

export const metadata: Metadata = { title: "Calculadora de daño", description: "Cuánta vida quita cada ataque en Pokémon Champions, en cuántos golpes derrota al rival y qué puede aumentarlo." };

export default async function CalculadoraPage({ params }: { params: Promise<{ juego: string }> }) {
  const { juego } = await params;
  if (juego !== "champions") notFound();
  const [b, filas] = await Promise.all([getBase(), getFilasPersonajes("champions")]);
  return (
    <div>
      <h1 className="titulo">Calculadora de daño</h1>
      <p className="mt-2 mb-6 max-w-2xl text-sm text-suave">Elige quién ataca y quién recibe. Te mostramos cuánta vida quita cada ataque y, si quieres ir más allá, qué puede hacerlo más fuerte. Reglamento {b.reglamento}.</p>
      <Calculadora b={b} personajes={personajesDe("champions", filas).filter((p) => b.pokemon.some((x) => x.n === p.n))} megas={megasDe(filas)} />
    </div>
  );
}
