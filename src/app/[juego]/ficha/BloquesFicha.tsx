"use client";

import { useMemo, useState } from "react";
import CampoPersonaje from "@/components/ElegirPersonaje";
import { buscador, type Personaje } from "@/lib/catalogo";
import type { Ambito } from "@/lib/types";

type FilaHeroe = { hero: string; win_rate: string; matches: string };
export type Bloque = { matches: string; win_rate: string; heroes: FilaHeroe[] };

const TITULO: Record<Ambito, string> = { temporada: "Temporada actual", general: "General" };
const AYUDA: Record<Ambito, string> = {
  temporada: "Solo lo jugado desde que empezó la temporada.",
  general: "Todo tu historial, sumando todas las temporadas.",
};
const n = (s: string) => Number(s) || 0;

/** Los dos juegos de números de la ficha, con avisos mientras se escriben. */
export default function BloquesFicha({ inicial, personajes, lista }: { inicial: Record<Ambito, Bloque>; personajes: string; lista: Personaje[] }) {
  const buscar = useMemo(() => buscador(lista), [lista]);
  const [b, setB] = useState(inicial);
  const poner = (a: Ambito, c: Partial<Bloque>) => setB((v) => ({ ...v, [a]: { ...v[a], ...c } }));
  const ponerHeroe = (a: Ambito, i: number, c: Partial<FilaHeroe>) =>
    setB((v) => ({ ...v, [a]: { ...v[a], heroes: v[a].heroes.map((h, k) => (k === i ? { ...h, ...c } : h)) } }));

  const avisos = (a: Ambito) => {
    const suma = b[a].heroes.reduce((s, h) => s + (h.hero.trim() ? n(h.matches) : 0), 0);
    const r: string[] = [];
    if (b[a].matches && suma > n(b[a].matches)) r.push(`Estos ${personajes === "Pokémon" ? "Pokémon" : "héroes"} suman ${suma} partidas, más que tu total de ${b[a].matches}. Revisa los números.`);
    if (a === "temporada" && b.general.matches && n(b.temporada.matches) > n(b.general.matches)) r.push("Las partidas de la temporada superan a las generales. Revisa los números.");
    return r;
  };

  return (
    <>
      <datalist id="personajes">{lista.map((h) => <option key={h.n} value={h.n} />)}</datalist>
      {(["temporada", "general"] as const).map((a) => (
        <fieldset key={a} className="border-t border-borde pt-5">
          <legend className="sr-only">{TITULO[a]}</legend>
          <h2 className="text-lg font-semibold">{TITULO[a]}</h2>
          <p className="mb-4 text-sm text-suave">{AYUDA[a]}</p>
          <div className="mb-5 grid grid-cols-2 gap-5">
            <div>
              <label className="label" htmlFor={`${a}_matches`}>Partidas jugadas</label>
              <input id={`${a}_matches`} name={`${a}_matches`} type="number" min={0} max={200000} className="input" value={b[a].matches} onChange={(e) => poner(a, { matches: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor={`${a}_win_rate`}>% de victorias</label>
              <input id={`${a}_win_rate`} name={`${a}_win_rate`} type="number" min={0} max={100} step={0.1} className="input" value={b[a].win_rate} onChange={(e) => poner(a, { win_rate: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-[1fr_4rem_4.5rem] gap-x-2 sm:grid-cols-[1fr_5rem_5.5rem] sm:gap-x-3 gap-y-2">
            <span className="label">{personajes} que más usas</span><span className="label">% vict.</span><span className="label">Partidas</span>
            {b[a].heroes.map((h, i) => [
              <CampoPersonaje key={`h${i}`} name={`${a}_heroe_${i + 1}`} list="personajes" maxLength={40} valor={h.hero} onCambio={(hero) => ponerHeroe(a, i, { hero })} personajes={lista} actual={buscar(h.hero)} etiqueta={`${TITULO[a]}, nombre ${i + 1}`} />,
              <input key={`w${i}`} name={`${a}_heroe_wr_${i + 1}`} type="number" min={0} max={100} step={0.1} className="input" value={h.win_rate} onChange={(e) => ponerHeroe(a, i, { win_rate: e.target.value })} aria-label={`${TITULO[a]}, porcentaje de victorias ${i + 1}`} />,
              <input key={`p${i}`} name={`${a}_heroe_partidas_${i + 1}`} type="number" min={0} max={200000} className="input" value={h.matches} onChange={(e) => ponerHeroe(a, i, { matches: e.target.value })} aria-label={`${TITULO[a]}, partidas ${i + 1}`} />,
            ])}
          </div>
          <div role="status">{avisos(a).map((t) => <p key={t} className="mt-3 text-sm text-amber-300">{t}</p>)}</div>
        </fieldset>
      ))}
    </>
  );
}
