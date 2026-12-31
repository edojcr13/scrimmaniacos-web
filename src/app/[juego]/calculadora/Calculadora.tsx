"use client";

import { useMemo, useRef, useState } from "react";
import { VentanaPersonajes } from "@/components/ElegirPersonaje";
import MarcoImagen from "@/components/champions/MarcoImagen";
import Tipos, { EtiquetaTipo } from "@/components/champions/Tipos";
import type { Personaje } from "@/lib/catalogo";
import { PUNTOS_MAX, PUNTOS_TOTAL, estadistica, prepararCalculo } from "@/lib/champions/calculo";
import { REPARTOS, ataques, conFactores, conForma, escena, especieDe, factores, formasDe, golpear, ladoNuevo, potenciales, repartoDe, type Golpeo, type Lado } from "@/lib/champions/calculadora";
import { ESTADISTICAS, type Base, type Objeto, type Seis } from "@/lib/champions/tipos";
import { TIPOS } from "@/lib/practica/pokemon";

type Cual = "a" | "d";
const FILTROS = Object.fromEntries(TIPOS.map((t) => [t, t]));
const GRUPOS: Record<Objeto["g"], string> = { mega: "Megapiedra", otro: "Objetos", tipo: "Potencian un tipo", baya: "Bayas", resiste: "Bayas que resisten un tipo" };
const num = (n: number) => n.toLocaleString("es", { maximumFractionDigits: 1 });
const rango = (g: Golpeo) => (g.pmin === g.pmax ? `${num(g.pmin)} %` : `${num(g.pmin)} a ${num(g.pmax)} %`);
const COLOR = ["text-texto", "text-emerald-300", "text-amber-300"];
const multiplica = (ef: number) => (ef === 1 ? "" : ef > 1 ? `Muy eficaz, x${num(ef)}. ` : `Poco eficaz, x${ef === 0.5 ? "½" : ef === 0.25 ? "¼" : num(ef)}. `);

/** Vida que le queda a quien recibe: lo seguro, lo que depende de la suerte y lo que se lleva el golpe. */
function Barra({ g, vida }: { g: Golpeo; vida: number }) {
  const queda = Math.max(0, vida - g.pmax), quizas = Math.max(0, vida - g.pmin) - queda;
  return (
    <div className="flex h-3 overflow-hidden rounded-full bg-red-900" role="img" aria-label={`Le queda de ${num(queda)} a ${num(queda + quizas)} % de vida`}>
      <span className="bg-emerald-500" style={{ width: `${queda}%` }} /><span className="bg-amber-400" style={{ width: `${quizas}%` }} />
    </div>
  );
}

function Resultado({ titulo, g, vida, children }: { titulo: string; g: ReturnType<typeof golpear>; vida: number; children?: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-suave">{titulo}</h3>
      {"motivo" in g ? <p className="mt-1 font-semibold">{g.motivo}</p> : (
        <>
          <p className="mt-1 font-rotulo text-3xl font-bold tabular-nums">{rango(g)}</p>
          <p className={`mb-3 font-semibold ${COLOR[g.mata]}`}>{g.texto}</p>
          <Barra g={g} vida={vida} />
          <p className="mt-2 text-sm text-suave">{g.min === g.max ? g.min : `De ${g.min} a ${g.max}`} de {g.ps} PS. {multiplica(g.ef)}{g.notas.join(" ")}</p>
        </>
      )}
      {children}
    </div>
  );
}

export default function Calculadora({ b, personajes, megas }: { b: Base; personajes: Personaje[]; megas: Personaje[] }) {
  prepararCalculo(b);
  const inicio = (id: string, ataca: boolean) => ladoNuevo(b.pokemon.find((p) => p.id === id) ?? b.pokemon[0], ataca);
  const [a, setA] = useState<Lado>(() => inicio("garchomp", true)), [d, setD] = useState<Lado>(() => inicio("incineroar", false));
  const [dobles, setDobles] = useState(true), [eligiendo, setEligiendo] = useState<Cual | null>(null);
  const [elegido, setElegido] = useState(""), [activos, setActivos] = useState<string[]>([]), [todos, setTodos] = useState(false);

  const detalle = useRef<HTMLDivElement>(null);

  const img = useMemo(() => { const m = new Map([...personajes, ...megas].map((p) => [p.n, p.img])); return (n: string) => m.get(n); }, [personajes, megas]);
  const e = useMemo(() => escena(a, d, dobles, b), [a, d, dobles, b]);
  const lista = useMemo(() => { prepararCalculo(b); return ataques(a, e, b); }, [a, e, b]);
  const actual = lista.find((x) => x.id === elegido) ?? lista[0];
  const fs = useMemo(() => (actual ? factores(actual.id, a, d, e, b) : []), [actual, a, d, e, b]);
  const p = useMemo(() => { prepararCalculo(b); return actual ? potenciales(actual.id, e, fs, b) : { suben: [], bajan: [] }; }, [actual, e, fs, b]);
  const visibles = [...p.suben, ...p.bajan], puestos = visibles.filter((f) => activos.includes(f.id));
  const total = actual && puestos.length ? golpear(actual.id, conFactores(e, fs, puestos.map((f) => f.id)), b) : null;

  const cambia = (cual: Cual, l: Lado) => { (cual === "a" ? setA : setD)(l); setActivos([]); };
  const marcar = (id: string, grupo: string) => setActivos((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v.filter((x) => fs.find((f) => f.id === x)?.grupo !== grupo), id]));
  function invertir() {
    // Con los repartos de fábrica, quien pasa a atacar se entrena para atacar y quien pasa a recibir, para aguantar.
    const gira = (l: Lado, ataca: boolean) => { const r = repartoDe(l), n = ladoNuevo(b.pokemon.find((x) => x.id === l.id)!, ataca); return (ataca ? r === "bulto" : r === "fis" || r === "esp") ? { ...l, nat: n.nat, sp: n.sp } : l; };
    setA(gira(d, true)); setD(gira(a, false)); setElegido(""); setActivos([]);
  }
  function elegir(n: string) {
    const x = b.pokemon.find((q) => q.n === n);
    if (x && eligiendo) { cambia(eligiendo, ladoNuevo(x, eligiendo === "a")); if (eligiendo === "a") setElegido(""); }
    setEligiendo(null);
  }

  const tarjeta = (cual: Cual, l: Lado, titulo: string) => {
    const base = b.pokemon.find((x) => x.id === l.id)!, x = especieDe(l, b), formas = formasDe(l.id, b), forma = formas.find((f) => f.id === l.forma), nat = b.naturalezas[l.nat];
    const libres = PUNTOS_TOTAL - l.sp.reduce((s, v) => s + v, 0), pon = (c: Partial<Lado>) => cambia(cual, { ...l, ...c }), r = repartoDe(l);
    const punto = (i: number, v: number) => pon({ sp: l.sp.map((n, k) => (k === i ? Math.max(0, Math.min(PUNTOS_MAX, l.sp[i] + libres, Math.trunc(v) || 0)) : n)) as Seis });
    return (
      <section className="card min-w-0 p-4 sm:p-5" aria-label={titulo}>
        <h2 className="mb-3 text-sm font-semibold text-suave">{titulo}</h2>
        <button type="button" onClick={() => setEligiendo(cual)} className="flex w-full items-center gap-4 rounded-lg text-left hover:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-acento">
          <MarcoImagen src={img(x.n) ?? img(base.n)} n={x.n} className="size-20" />
          <span className="min-w-0"><span className="block font-rotulo text-2xl leading-tight font-bold wrap-anywhere">{x.n}</span><span className="mt-1 block"><Tipos t={x.t} /></span><span className="mt-1.5 block text-sm font-semibold text-acento">Cambiar Pokémon</span></span>
        </button>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {formas.length > 0 && (
            <div><label className="label" htmlFor={`f-${cual}`}>Forma</label>
              <select id={`f-${cual}`} className="input" value={l.forma} onChange={(ev) => cambia(cual, conForma(l, ev.target.value, b))}><option value="">{base.n}</option>{formas.map((f) => <option key={f.id} value={f.id}>{f.n}</option>)}</select></div>
          )}
          <div><label className="label" htmlFor={`r-${cual}`}>Entrenamiento</label>
            <select id={`r-${cual}`} className="input" value={r} onChange={(ev) => { const q = REPARTOS[ev.target.value]; if (q) pon({ nat: q.nat, sp: q.sp }); }}>{!r && <option value="">Hecho a mano</option>}{Object.entries(REPARTOS).map(([k, q]) => <option key={k} value={k}>{q.n}</option>)}</select></div>
        </div>
        <details className="mt-4 border-t border-borde pt-3">
          <summary className="cursor-pointer text-sm font-semibold text-acento">Ajustar a detalle</summary>
          <div className="mt-4 space-y-4">
            <div><label className="label" htmlFor={`h-${cual}`}>Habilidad</label>
              <select id={`h-${cual}`} className="input" value={l.hab} disabled={!!forma} onChange={(ev) => pon({ hab: ev.target.value })}>{(forma?.h ?? base.h).map((h) => <option key={h} value={h}>{b.habilidades[h].n}</option>)}</select>
              <p className="mt-1.5 text-sm text-suave">{b.habilidades[l.hab]?.d}</p></div>
            <div><label className="label" htmlFor={`o-${cual}`}>Objeto</label>
              <select id={`o-${cual}`} className="input" value={l.obj} disabled={!!forma?.mega} onChange={(ev) => pon({ obj: ev.target.value })}>
                <option value="">Sin objeto</option>
                {forma?.mega && <option value={l.obj}>{b.objetos[l.obj]?.n}</option>}
                {(["otro", "tipo", "baya", "resiste"] as const).map((g) => <optgroup key={g} label={GRUPOS[g]}>{Object.entries(b.objetos).filter(([, o]) => o.g === g).sort((m, n) => m[1].n.localeCompare(n[1].n, "es")).map(([id, o]) => <option key={id} value={id}>{o.n}</option>)}</optgroup>)}
              </select></div>
            <div><label className="label" htmlFor={`v-${cual}`}>Vida que le queda: {l.vida} %</label><input id={`v-${cual}`} type="range" min={1} max={100} value={l.vida} onChange={(ev) => pon({ vida: Number(ev.target.value) })} className="h-6 w-full accent-acento" /></div>
            <div><label className="label" htmlFor={`n-${cual}`}>Naturaleza</label>
              <select id={`n-${cual}`} className="input" value={l.nat} onChange={(ev) => pon({ nat: ev.target.value })}>{Object.entries(b.naturalezas).sort((m, n) => m[1].n.localeCompare(n[1].n, "es")).map(([id, n]) => <option key={id} value={id}>{n.n}{n.mas ? ` (sube ${ESTADISTICAS[n.mas]}, baja ${ESTADISTICAS[n.menos!]})` : " (neutra)"}</option>)}</select></div>
            <fieldset><legend className="label">Puntos, te quedan {libres}</legend>
              <div className="space-y-2">{ESTADISTICAS.map((n, i) => (
                <div key={n} className="grid grid-cols-[5rem_1fr_3rem_2.5rem] items-center gap-2 text-sm"><span className={nat.mas === i ? "text-emerald-300" : nat.menos === i ? "text-red-300" : ""}>{n}</span>
                  <input type="range" min={0} max={PUNTOS_MAX} value={l.sp[i]} onChange={(ev) => punto(i, Number(ev.target.value))} aria-label={`Puntos en ${n}`} className="h-6 w-full accent-acento" />
                  <input type="text" inputMode="numeric" maxLength={3} value={l.sp[i]} onChange={(ev) => punto(i, Number(ev.target.value))} onFocus={(ev) => ev.target.select()} aria-label={`Puntos en ${n}, escritos`} className="input px-1 text-center" />
                  <span className="text-right font-semibold tabular-nums">{estadistica(i, x.s[i], l.sp[i], nat)}</span></div>
              ))}</div></fieldset>
          </div>
        </details>
      </section>
    );
  };

  const factor = (f: (typeof visibles)[number]) => (
    <li key={f.id}>
      <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${activos.includes(f.id) ? "border-acento bg-acento/10" : "border-borde hover:border-suave"}`}>
        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-acento" checked={activos.includes(f.id)} onChange={() => marcar(f.id, f.grupo)} />
        <span className="min-w-0 flex-1 text-sm"><span className="block font-semibold">{f.n}</span><span className="block text-suave">{f.porque}</span></span>
        <span className={`shrink-0 text-right text-sm font-bold tabular-nums ${f.cambio > 0 ? "text-emerald-300" : "text-red-300"}`}>{f.cambio === Infinity ? "Ahora sí le afecta" : f.cambio === -100 ? "Lo anula" : `${f.cambio > 0 ? "+" : "−"}${Math.abs(f.cambio)} %`}{!("motivo" in f.g) && <span className="block font-normal text-suave">{rango(f.g)}</span>}</span>
      </label>
    </li>
  );
  const vistos = todos ? lista : lista.slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor="formato">Formato</label><select id="formato" className="input" value={dobles ? "d" : "i"} onChange={(ev) => { setDobles(ev.target.value === "d"); setActivos([]); }}><option value="d">Dobles</option><option value="i">Individual</option></select></div>
        <button type="button" className="btn-secundario" onClick={invertir}>Cambiar de lado</button>
      </div>
      <div className="grid items-start gap-4 md:grid-cols-2">{tarjeta("a", a, "Quién ataca")}{tarjeta("d", d, "Quién recibe")}</div>

      {!actual ? <p className="card p-6 text-sm text-suave">{e.a.e.n} no tiene ataques que hagan daño.</p> : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.1fr]">
          <section className="min-w-0">
            <h2 className="titulo">Sus ataques</h2>
            <p className="mt-1 mb-4 text-sm text-suave">Primero los que más daño hacen. Toca uno para ver el detalle.</p>
            <ul className="space-y-2">
              {vistos.map(({ id, m, g }) => (
                <li key={id}><button type="button" aria-pressed={actual.id === id} onClick={() => { setElegido(id); setActivos([]); if (window.innerWidth < 1024) detalle.current?.scrollIntoView({ block: "start" }); }} className="card flex w-full items-center gap-3 p-3 text-left hover:border-suave aria-pressed:border-acento aria-pressed:bg-acento/10">
                  <span className="min-w-0 flex-1"><span className="mb-1 block font-semibold">{m.n}</span><EtiquetaTipo t={"motivo" in g ? m.t : g.tipo} /></span>
                  <span className="max-w-[55%] text-right text-sm">{"motivo" in g ? <span className="text-suave">No le afecta o depende del combate</span> : <><span className="block font-semibold tabular-nums">{rango(g)}</span><span className={g.mata ? COLOR[g.mata] : "text-suave"}>{g.texto}</span></>}</span>
                </button></li>
              ))}
            </ul>
            {lista.length > 6 && <button type="button" className="mt-3 text-sm font-semibold text-acento hover:underline" onClick={() => setTodos(!todos)}>{todos ? "Ver solo los 6 primeros" : `Ver sus ${lista.length} ataques`}</button>}
          </section>

          <section className="min-w-0 space-y-5">
            <div ref={detalle} className="card scroll-mt-20 p-5" aria-live="polite">
              <h2 className="titulo mb-1">{actual.m.n}</h2>
              <p className="mb-5 text-sm text-suave">{actual.m.c === "F" ? "Ataque físico" : "Ataque especial"}{actual.m.p ? `, potencia ${actual.m.p}` : ""}. {actual.m.d}</p>
              <Resultado titulo="Daño inmediato" g={actual.g} vida={d.vida} />
              {total && <div className="mt-6 border-t border-borde pt-5"><Resultado titulo="Daño potencial, con lo que marcaste" g={total} vida={d.vida}><button type="button" className="mt-3 text-sm font-semibold text-acento hover:underline" onClick={() => setActivos([])}>Quitar todo lo marcado</button></Resultado></div>}
            </div>
            <details className="card p-5">
              <summary className="cursor-pointer font-semibold text-acento">Daño potencial: qué lo sube y qué lo baja</summary>
              <p className="mt-3 mb-5 text-sm text-suave">Marca lo que vaya a pasar en tu combate y arriba verás el daño con todo junto. Cada porcentaje dice cuánto cambia por sí solo.</p>
              <h3 className="mb-3 font-semibold">Lo sube</h3>
              {p.suben.length ? <ul className="space-y-2">{p.suben.map(factor)}</ul> : <p className="text-sm text-suave">Nada de lo que revisamos aumenta este ataque.</p>}
              <h3 className="mt-6 mb-3 font-semibold">Lo baja</h3>
              {p.bajan.length ? <ul className="space-y-2">{p.bajan.map(factor)}</ul> : <p className="text-sm text-suave">Nada de lo que revisamos lo reduce.</p>}
            </details>
          </section>
        </div>
      )}
      <details className="text-sm text-suave">
        <summary className="cursor-pointer font-semibold">Cómo leer los números</summary>
        <div className="mt-3 max-w-2xl space-y-2">
          <p>El mismo ataque no siempre quita lo mismo: el juego lo multiplica por un valor al azar entre 85 y 100 %. Por eso ves un mínimo y un máximo. En la barra, el verde es la vida que conserva seguro, el amarillo depende de la suerte y el rojo es lo que pierde.</p>
          <p>El daño inmediato ya cuenta estadísticas, tipos, habilidad y objeto que tenga cada uno. El potencial agrega lo que marques: clima, aliados, cambios de nivel y demás.</p>
          <p>Los golpes necesarios no cuentan curaciones como Restos ni la Protección. Si el ataque depende de algo especial, su descripción lo dice.</p>
        </div>
      </details>
      {eligiendo && <VentanaPersonajes titulo={eligiendo === "a" ? "Quién ataca" : "Quién recibe"} personajes={personajes} grupos={FILTROS} enGrupo={(n, t) => b.pokemon.some((x) => x.n === n && x.t.includes(t as never))} onElegir={elegir} onCerrar={() => setEligiendo(null)} />}
    </div>
  );
}
