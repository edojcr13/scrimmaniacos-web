import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Draft from "@/components/practica/Draft";
import Seleccion from "@/components/practica/Seleccion";
import { JUEGOS, esJuego } from "@/lib/labels";
import { HOK } from "@/lib/practica/hok";
import { MLBB } from "@/lib/practica/mlbb";

export const metadata: Metadata = { title: "Práctica" };

export default async function PracticaPage({ params }: { params: Promise<{ juego: string }> }) {
  const { juego } = await params;
  if (!esJuego(juego)) notFound();
  const { roles } = JUEGOS[juego];

  return (
    <div>
      <h1 className="titulo">{juego === "champions" ? "Practica tu selección" : "Practica tu draft"}</h1>
      <p className="mt-2 mb-6 max-w-2xl text-sm text-suave">
        {juego === "champions"
          ? "Escribe tus seis Pokémon y los del rival, y mira a quién conviene llevar al combate."
          : "Toca un héroe para llenar el turno, o una casilla para cambiarla. Las sugerencias se ajustan a cada pick y ban."}
      </p>
      {juego === "champions" ? <Seleccion /> : <Draft key={juego} clave={juego} lineas={roles} datos={juego === "hok" ? HOK : MLBB} />}
    </div>
  );
}
