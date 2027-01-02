"use client";

import { useEffect, useRef, useState } from "react";
import { buscarJugadores } from "@/app/acciones";
import Avatar from "@/components/Avatar";
import type { Candidato, Juego } from "@/lib/types";

type Props = { id: string; juego: Juego; etiqueta: string; /** Ya están en la lista. */ elegidos: string[]; ocupado?: boolean; onElegir: (c: Candidato) => void };

/** Busca entre las personas registradas y deja elegir a una. */
export default function BuscarJugador({ id, juego, etiqueta, elegidos, ocupado = false, onElegir }: Props) {
  const [q, setQ] = useState("");
  const [lista, setLista] = useState<Candidato[] | null>(null);
  const turno = useRef(0);

  useEffect(() => {
    const n = ++turno.current;
    if (q.trim().length < 2) { setLista(null); return; }
    const espera = setTimeout(async () => {
      const r = await buscarJugadores(juego, q).catch(() => null);
      if (n === turno.current) setLista(r ?? []);
    }, 300);
    return () => clearTimeout(espera);
  }, [q, juego]);

  return (
    <div>
      <label className="label" htmlFor={id}>{etiqueta}</label>
      <input
        id={id} type="search" className="input" autoComplete="off" value={q} disabled={ocupado} placeholder="Nombre, nick o correo"
        onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
      />
      <div role="status">
        {lista && !lista.length && <p className="mt-2 text-sm text-suave">No encontramos a nadie. Debe estar registrado en la web; el correo se escribe completo.</p>}
        {!!lista?.length && (
          <ul className="mt-2 divide-y divide-borde overflow-hidden rounded-lg border border-borde">
            {lista.map((c) => {
              const ya = elegidos.includes(c.id);
              return (
                <li key={c.id}>
                  <button
                    type="button" disabled={ya || c.ocupado || ocupado} onClick={() => { setQ(""); onElegir(c); }}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm enabled:hover:bg-acento/10 disabled:opacity-60"
                  >
                    <Avatar src={c.avatar} nombre={c.nombre} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{c.nombre}</span>
                      <span className="block truncate text-xs text-suave">{[c.usuario && `@${c.usuario}`, c.pais].filter(Boolean).join(", ")}</span>
                    </span>
                    <span className="shrink-0 text-xs text-acento">{ya ? "Ya está en la lista" : c.ocupado ? "Ya tiene equipo" : "Elegir"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
