import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Draft from "@/components/practica/Draft";
import Seleccion from "@/components/practica/Seleccion";
import { JUEGOS, esJuego } from "@/lib/labels";
import { datosMoba, personajesDe } from "@/lib/catalogo";
import { getCruces, getFilasPersonajes } from "@/lib/supabase/personajes";

export const metadata: Metadata = { title: "Práctica" };

export default async function PracticaPage({ params }: { params: Promise<{ juego: string }> }) {
  const { juego } = await params;
  if (!esJuego(juego)) notFound();
  const { roles } = JUEGOS[juego];
  const [filas, cruces] = await Promise.all([getFilasPersonajes(juego), getCruces(juego)]);

  return (
    <div>
      <h1 className="titulo">{juego === "champions" ? "Practica tu selección" : "Practica tu draft"}</h1>
      <p className="mt-2 mb-6 max-w-2xl text-sm text-suave">
        {juego === "champions"
          ? "Elige tus seis Pokémon y los del rival, y mira a quién conviene llevar al combate."
          : "Toca una casilla y elige al héroe por su imagen, o escógelo de la lista de abajo. Las sugerencias se ajustan a cada pick y ban."}
      </p>
      {juego === "champions" ? <Seleccion lista={personajesDe(juego, filas)} /> : <Draft key={juego} clave={juego} lineas={roles} datos={datosMoba(juego, filas, cruces.datos)} />}
    </div>
  );
}
