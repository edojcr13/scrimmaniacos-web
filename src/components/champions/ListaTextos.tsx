"use client";

import { useState } from "react";
import { clave } from "@/lib/catalogo";

/** Lista de nombres con su efecto y un buscador. */
export default function ListaTextos({ lista, que }: { lista: { id: string; n: string; d: string; extra?: string }[]; que: string }) {
  const [q, setQ] = useState("");
  const k = clave(q), vistos = lista.filter((x) => !k || clave(`${x.n} ${x.d} ${x.extra ?? ""}`).includes(k));
  return (
    <div>
      <input type="search" className="input mb-4 sm:w-80" placeholder="Buscar por nombre o efecto" aria-label={`Buscar ${que}`} value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="card divide-y divide-borde">
        {vistos.map((x) => (
          <li key={x.id} className="px-4 py-3 text-sm" style={{ contentVisibility: "auto", containIntrinsicSize: "auto 64px" }}>
            <strong className="text-base">{x.n}</strong><p className="mt-0.5">{x.d}</p>
            {x.extra && <p className="mt-0.5 text-suave">{x.extra}</p>}
          </li>
        ))}
        {!vistos.length && <li className="p-6 text-center text-sm text-suave">Nada coincide.</li>}
      </ul>
    </div>
  );
}
