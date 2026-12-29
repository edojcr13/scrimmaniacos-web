"use client";

import { useMemo, useState } from "react";
import CampoPersonaje from "@/components/ElegirPersonaje";
import { buscador, type Personaje } from "@/lib/catalogo";

export default function FiltroPersonaje({ inicial, personajes, etiqueta }: { inicial: string; personajes: Personaje[]; etiqueta: string }) {
  const [valor, setValor] = useState(inicial);
  const buscar = useMemo(() => buscador(personajes), [personajes]);
  return <CampoPersonaje id="heroe" name="heroe" list="personajes" valor={valor} onCambio={setValor} personajes={personajes} actual={buscar(valor)} etiqueta={etiqueta} />;
}
