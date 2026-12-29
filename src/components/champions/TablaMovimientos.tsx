"use client";

import { useMemo, useState } from "react";
import { EtiquetaTipo } from "@/components/champions/Tipos";
import { clave } from "@/lib/catalogo";
import type { Categoria, Movimiento } from "@/lib/champions/tipos";
import { TIPOS } from "@/lib/practica/pokemon";

const CATEGORIA: Record<Categoria, string> = { F: "Físico", E: "Especial", X: "Estado" };
const ALCANCE: Partial<Record<Movimiento["o"], string>> = { rivales: "a los dos rivales", todos: "a todos, también al aliado" };

/** Movimientos con filtros. */
export default function TablaMovimientos({ lista, propios = [] }: { lista: (Movimiento & { id: string })[]; propios?: string[] }) {
  const [q, setQ] = useState(""), [tipo, setTipo] = useState(""), [cat, setCat] = useState("");
  const vistos = useMemo(() => {
    const k = clave(q);
    return lista.filter((m) => (!k || clave(m.n).includes(k) || clave(m.d).includes(k)) && (!tipo || m.t === tipo) && (!cat || m.c === cat))
      .sort((a, b) => Number(a.c === "X") - Number(b.c === "X") || b.p - a.p || a.n.localeCompare(b.n, "es"));
  }, [lista, q, tipo, cat]);
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-3">
        <input type="search" className="input sm:w-64" placeholder="Buscar por nombre o efecto" aria-label="Buscar movimiento" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" aria-label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todos los tipos</option>{TIPOS.map((t) => <option key={t}>{t}</option>)}</select>
        <select className="input w-auto" aria-label="Categoría" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas las categorías</option>{Object.entries(CATEGORIA).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      </div>
      <ul className="card max-h-[36rem] divide-y divide-borde overflow-y-auto">
        {vistos.map((m) => (
          <li key={m.id} className="px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <strong className="text-base">{m.n}</strong><EtiquetaTipo t={m.t} />
              <span className="text-suave">{CATEGORIA[m.c]}</span>
              {propios.includes(m.t) && m.c !== "X" && <span className="font-semibold text-acento">de su tipo, pega 1,5 veces más</span>}
            </div>
            <p className="mt-1">{m.d}</p>
            <p className="mt-1 text-suave">
              {[m.c !== "X" && (m.p ? `Potencia ${m.p}` : "Potencia variable"), m.a ? `precisión ${m.a} %` : "no falla", `${m.pp} PP`, m.pr && `prioridad ${m.pr > 0 ? "+" : ""}${m.pr}`, ALCANCE[m.o] && `alcanza ${ALCANCE[m.o]}`].filter(Boolean).join(", ").replace(/^./, (c) => c.toUpperCase())}
            </p>
          </li>
        ))}
        {!vistos.length && <li className="p-6 text-center text-sm text-suave">Ningún movimiento coincide.</li>}
      </ul>
    </div>
  );
}
