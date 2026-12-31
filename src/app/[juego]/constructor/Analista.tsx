"use client";

import { useEffect, useRef, useState } from "react";
import MarcoImagen from "@/components/champions/MarcoImagen";
import { evaluar, mejorar, planear, type Cambio, type Evaluacion, type Plan, type Puntaje } from "@/lib/champions/analista";
import { prepararCalculo } from "@/lib/champions/calculo";
import { LLEVAS, type Formato, type Pieza } from "@/lib/champions/equipo";
import type { Base } from "@/lib/champions/tipos";

const nivel = (v: number) => (v >= 75 ? "Fuerte" : v >= 50 ? "Bien" : v >= 30 ? "Justo" : "Flojo");

/** Forma del equipo: cada eje es un puntaje y el borde exterior vale 100. */
function Radar({ p }: { p: Puntaje[] }) {
  const pt = (i: number, r: number) => { const a = (i / p.length) * Math.PI * 2 - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r] as const; };
  const linea = (r: (i: number) => number) => p.map((_, i) => pt(i, r(i)).map((n) => n.toFixed(1)).join(",")).join(" ");
  return (
    <svg viewBox="-180 -122 360 244" role="img" aria-label={`Puntajes: ${p.map((x) => `${x.n} ${x.v}`).join(", ")}`} className="mx-auto w-full max-w-lg">
      {[25, 50, 75, 100].map((n) => <polygon key={n} points={linea(() => n * 0.9)} fill="none" stroke="currentColor" className="text-borde" />)}
      {p.map((x, i) => { const [a, c] = pt(i, 90); return <line key={x.k} x2={a} y2={c} stroke="currentColor" className="text-borde" />; })}
      <polygon points={linea((i) => p[i].v * 0.9)} fill="currentColor" fillOpacity={0.22} stroke="currentColor" strokeWidth={2} strokeLinejoin="round" className="text-acento" />
      {p.map((x, i) => { const [a, c] = pt(i, x.v * 0.9), [tx, ty] = pt(i, 102); return <g key={x.k}><circle cx={a} cy={c} r={3} fill="currentColor" className="text-acento" /><text x={tx} y={ty} fontSize={11} fill="currentColor" className="text-texto" dominantBaseline="middle" textAnchor={Math.abs(tx) < 8 ? "middle" : tx > 0 ? "start" : "end"}>{x.n}</text></g>; })}
    </svg>
  );
}

type Resultado = { clave: string; ev: Evaluacion; plan: Plan };
export default function Analista({ eq, f, b, img, onAplicar }: { eq: Pieza[]; f: Formato; b: Base; img: (n: string) => string | undefined; onAplicar: (eq: Pieza[]) => void }) {
  const [r, setR] = useState<Resultado | null>(null), [cambios, setCambios] = useState<Cambio[] | null>(null), [antes, setAntes] = useState<{ eq: Pieza[]; titulo: string; general: number } | null>(null), [todos, setTodos] = useState(false);
  const turno = useRef(0), caja = useRef<HTMLDivElement>(null);
  const clave = JSON.stringify([f, eq]), faltan = LLEVAS[f] - eq.length, sinAtaques = !eq.some((z) => z.mov.some((m) => b.movimientos[m].c !== "X"));
  useEffect(() => () => { turno.current++; }, []);

  async function analizar(data: Pieza[]) {
    const yo = ++turno.current;
    prepararCalculo(b);
    const ev = evaluar(data, f, b);
    setR({ clave: JSON.stringify([f, data]), ev, plan: planear(ev, f, b) });
    setCambios(null);
    setTodos(false);
    const l = await mejorar(ev, f, b, undefined, () => turno.current === yo);
    if (turno.current === yo) setCambios(l);
  }
  function aplicar(c: Cambio) { setAntes({ eq, titulo: c.titulo, general: r!.ev.general }); onAplicar(c.equipo); analizar(c.equipo); caja.current?.scrollIntoView({ block: "start" }); }
  function deshacer() { if (!antes) return; const x = antes.eq; setAntes(null); onAplicar(x); analizar(x); }

  const viejo = !!r && r.clave !== clave;
  const quien = (x: { n: string }, grande = false) => <MarcoImagen src={img(x.n)} n={x.n} className={grande ? "size-20" : "size-12"} />;
  const vistos = cambios && (todos ? cambios : cambios.slice(0, 3));

  return (
    <section ref={caja} className="scroll-mt-20 space-y-6" aria-label="Análisis del equipo">
      <div className="card flex flex-wrap items-center gap-4 border-acento/50 p-5">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="titulo">Analiza tu equipo</h2>
          <p className="mt-1 text-sm text-suave">{faltan > 0 ? `Agrega ${faltan} Pokémon más para poder analizarlo.` : sinAtaques ? "Ponles ataques primero. Puedes usar «Sugerir configuración» en cada uno." : viejo ? "Cambiaste el equipo desde el último análisis." : "Te explicamos de qué trata, a quién sacar primero y qué cambiar para mejorarlo."}</p>
        </div>
        <button type="button" className="btn-primario" disabled={faltan > 0 || sinAtaques} onClick={() => { setAntes(null); analizar(eq); }}>{r ? "Analizar de nuevo" : "Analizar equipo"}</button>
      </div>

      {r && (
        <div className={viejo ? "space-y-6 opacity-50" : "space-y-6"}>
          {antes && !viejo && <p role="status" className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm"><span>Aplicado: {antes.titulo}. Puntaje general de {antes.general} a {r.ev.general}.</span><button type="button" className="font-semibold text-acento hover:underline" onClick={deshacer}>Deshacer</button></p>}
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <div className="card space-y-5 p-5">
              <div><h3 className="text-sm font-semibold text-suave">De qué trata</h3><p className="mt-1 font-rotulo text-2xl font-bold">{r.plan.estilo}</p>{r.plan.porque.map((x) => <p key={x} className="mt-2 text-sm">{x}</p>)}</div>
              <div className="border-t border-borde pt-5">
                <h3 className="mb-3 text-sm font-semibold text-suave">{f === "dobles" ? "Salen primero" : "Sale primero"}</h3>
                <div className="flex flex-wrap gap-5">{r.plan.salida.map((x) => <div key={x.id} className="w-24 text-center text-sm font-semibold"><div className="flex justify-center">{quien(x, true)}</div><span className="mt-1.5 block leading-tight">{x.n}</span></div>)}</div>
                <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm">{r.plan.razones.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
              <div className="border-t border-borde pt-5">
                <h3 className="mb-3 text-sm font-semibold text-suave">Entran después</h3>
                <ul className="space-y-3">{r.plan.detras.map((x) => <li key={x.id} className="flex items-center gap-3 text-sm">{quien(x)}<span><strong>{x.n}.</strong> {x.porque}</span></li>)}</ul>
              </div>
              {r.plan.resto.length > 0 && <div className="border-t border-borde pt-5"><h3 className="mb-3 text-sm font-semibold text-suave">Según el rival</h3><ul className="space-y-3">{r.plan.resto.map((x) => <li key={x.id} className="flex items-center gap-3 text-sm">{quien(x)}<span><strong>{x.n}.</strong> {x.porque}</span></li>)}</ul></div>}
            </div>

            <div className="space-y-6">
              <div className="card p-5" aria-busy={!cambios}>
                <h3 className="font-semibold">Qué cambiar</h3>
                {!vistos ? <p role="status" className="mt-2 text-sm text-suave">Probando cambios uno por uno…</p> : !vistos.length ? <p className="mt-2 text-sm text-suave">Ninguno de los cambios que probamos lo mejora de forma clara. Está bien armado: ahora toca practicarlo.</p> : (
                  <>
                    <ul className="mt-4 space-y-4">
                      {vistos.map((c) => (
                        <li key={c.titulo} className="rounded-lg border border-borde p-4">
                          <p className="font-semibold">{c.titulo}</p>
                          <p className="mt-1.5 text-sm">{c.porque}</p>
                          {c.tipo === "pokemon" && <p className="mt-1.5 text-sm text-suave">Es un cambio grande. El nuevo llega con una configuración sugerida.</p>}
                          <ul className="mt-3 space-y-1 text-sm tabular-nums">{c.sube.slice(0, 3).map(([n, a, d]) => <li key={n} className="text-emerald-300">{n}: de {a} a {d}</li>)}{c.baja.slice(0, 2).map(([n, a, d]) => <li key={n} className="text-red-300">A cambio, {n}: de {a} a {d}</li>)}</ul>
                          <button type="button" className="btn-secundario mt-3" disabled={viejo} onClick={() => aplicar(c)}>Aplicar</button>
                        </li>
                      ))}
                    </ul>
                    {cambios!.length > 3 && <button type="button" className="mt-4 text-sm font-semibold text-acento hover:underline" onClick={() => setTodos(!todos)}>{todos ? "Ver solo los 3 primeros" : `Ver ${cambios!.length - 3} más`}</button>}
                  </>
                )}
              </div>

              <details className="card p-5">
                <summary className="cursor-pointer font-semibold text-acento">Puntajes y gráfico: {r.ev.general} de 100</summary>
                <div className="mt-4"><Radar p={r.ev.puntajes} /></div>
                <ul className="mt-4 divide-y divide-borde">
                  {r.ev.puntajes.map((p) => (
                    <li key={p.k}><details className="py-3">
                      <summary className="cursor-pointer text-sm"><span className="inline-flex w-[calc(100%-1.25rem)] items-center gap-3 align-middle"><span className="w-32 shrink-0 font-semibold sm:w-36">{p.n}</span><span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-acento" style={{ width: `${p.v}%` }} /></span><span className="w-7 text-right font-bold tabular-nums">{p.v}</span><span className="hidden w-12 text-suave sm:inline">{nivel(p.v)}</span></span></summary>
                      <div className="mt-2 space-y-1.5 text-sm"><p>{p.que} {p.dato}</p><p className="text-suave"><strong>Cómo se calcula:</strong> {p.como}</p></div>
                    </details></li>
                  ))}
                </ul>
                <p className="mt-4 text-sm text-suave">El número general es el promedio de los diez. Dice qué tan bien armado está el equipo, <strong className="text-texto">no la probabilidad de ganar</strong>: eso depende del rival y de cómo juegues. Se mide contra los {r.ev.cuantos} Pokémon y megas más usados, con la misma cuenta de la calculadora y un entrenamiento normal para cada uno.</p>
              </details>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
