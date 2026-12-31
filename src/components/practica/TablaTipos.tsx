"use client";

import { useState } from "react";
import { TIPOS, eficacia, type Tipo } from "@/lib/practica/pokemon";
import { COLOR_TIPO } from "./Distintivo";

const Fichas = ({ t }: { t: Tipo[] }) => t.length ? <span className="flex flex-wrap gap-1.5">{t.map((x) => <span key={x} className="rounded px-2 py-0.5 text-xs font-bold text-black" style={{ background: COLOR_TIPO[x] }}>{x}</span>)}</span> : <span className="text-suave">Ninguno</span>;
const CELDA: Record<string, [string, string]> = { "2": ["2", "bg-emerald-500 text-black"], "0.5": ["½", "bg-red-900 text-white"], "0": ["0", "bg-black text-white"], "1": ["", ""] };

/** Consulta por uno o dos tipos y tabla completa. */
export default function TablaTipos() {
  const [sel, setSel] = useState<Tipo[]>(["Fuego"]);
  const tocar = (t: Tipo) => setSel((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t].slice(-2)));
  const recibe = (n: number) => TIPOS.filter((t) => eficacia(t, sel) === n);
  const filas: [string, Tipo[]][] = [["Recibe x4", recibe(4)], ["Recibe x2", recibe(2)], ["Resiste, x½", recibe(0.5)], ["Resiste mucho, x¼", recibe(0.25)], ["No le hace nada", recibe(0)]];

  return (
    <section className="card min-w-0 space-y-5 p-5 sm:p-6">
      <div>
        <h2 className="titulo">Tabla de tipos</h2>
        <p className="mt-2 text-sm text-suave">En el combate no hay tiempo de consultarla: conviene sabérsela. Toca uno o dos tipos para estudiarlos y después ponte a prueba en el ejercicio de abajo.</p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Elige uno o dos tipos">
        {TIPOS.map((t) => (
          <button key={t} type="button" aria-pressed={sel.includes(t)} onClick={() => tocar(t)} className={`min-h-10 rounded-md px-3 text-sm font-bold text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${sel.includes(t) ? "ring-2 ring-white" : "opacity-75 hover:opacity-100"}`} style={{ background: COLOR_TIPO[t] }}>{t}</button>
        ))}
      </div>
      <div aria-live="polite" className="grid gap-6 text-sm md:grid-cols-2">
        {sel.length ? <>
          <div>
            <h3 className="mb-3 font-semibold">Cuando atacan a {sel.join("/")}</h3>
            <dl className="space-y-2">{filas.filter(([, t], i) => t.length || i === 1).map(([n, t]) => <div key={n} className="grid grid-cols-[8.5rem_1fr] gap-3"><dt className="text-suave">{n}</dt><dd><Fichas t={t} /></dd></div>)}</dl>
          </div>
          <div className="space-y-4">
            {sel.map((a) => (
              <div key={a}>
                <h3 className="mb-3 font-semibold">Cuando atacas con {a}</h3>
                <dl className="space-y-2">{([["Pega x2 a", 2], ["Pega x½ a", 0.5], ["No le hace nada a", 0]] as const).map(([n, v]) => { const t = TIPOS.filter((d) => eficacia(a, [d]) === v); return t.length || v === 2 ? <div key={n} className="grid grid-cols-[8.5rem_1fr] gap-3"><dt className="text-suave">{n}</dt><dd><Fichas t={t} /></dd></div> : null; })}</dl>
              </div>
            ))}
          </div>
        </> : <p className="text-suave">Elige un tipo para ver sus relaciones.</p>}
      </div>
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-acento">Ver la tabla completa</summary>
        <p className="mt-3 mb-2 text-sm text-suave">Cada fila es el tipo que ataca y cada columna el que recibe. Las casillas vacías son daño normal.</p>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabla completa de tipos">
          <table className="border-separate border-spacing-0.5 text-center text-xs">
            <thead><tr><th className="sticky left-0 bg-panel p-1 text-left text-suave">Ataca</th>{TIPOS.map((t) => <th key={t} scope="col" className="rounded-sm px-1 py-2 font-bold text-black [writing-mode:vertical-rl]" style={{ background: COLOR_TIPO[t] }}>{t}</th>)}</tr></thead>
            <tbody>{TIPOS.map((a) => <tr key={a}><th scope="row" className="sticky left-0 rounded-sm px-2 text-left font-bold text-black" style={{ background: COLOR_TIPO[a] }}>{a}</th>{TIPOS.map((d) => { const [x, c] = CELDA[String(eficacia(a, [d]))]; return <td key={d} className={`h-8 min-w-8 rounded-sm font-bold ${c || "bg-white/5"}`}>{x}{!x && <span className="sr-only">1</span>}</td>; })}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
