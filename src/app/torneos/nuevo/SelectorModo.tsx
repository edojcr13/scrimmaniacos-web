"use client";

import { useState } from "react";
import { JUEGOS, LISTA_JUEGOS } from "@/lib/labels";
import type { Juego } from "@/lib/types";

const modoDe = (j: Juego) => (JUEGOS[j].porEquipos ? "equipos" : "individual");

/** Los MOBA se juegan por equipos; Champions normalmente es individual. */
export default function SelectorModo({ inicial }: { inicial: Juego }) {
  const [modo, setModo] = useState<"equipos" | "individual">(modoDe(inicial));

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="game">Juego</label>
        <select id="game" name="game" className="input" defaultValue={inicial} onChange={(e) => setModo(modoDe(e.target.value as Juego))}>
          {LISTA_JUEGOS.map((j) => <option key={j} value={j}>{JUEGOS[j].nombre}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="mode">Modalidad</label>
        <select id="mode" name="mode" className="input" value={modo} onChange={(e) => setModo(e.target.value as typeof modo)}>
          <option value="equipos">Por equipos</option>
          <option value="individual">Individual</option>
        </select>
      </div>
    </div>
  );
}
