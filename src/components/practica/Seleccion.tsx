"use client";

import { useEffect, useMemo, useState } from "react";
import CampoPersonaje from "@/components/ElegirPersonaje";
import { buscador, type Personaje } from "@/lib/catalogo";
import { TIPOS, eficacia, type Miembro, type Tipo } from "@/lib/practica/pokemon";
import { Distintivo } from "./Distintivo";
import Quiz from "./Quiz";
import TablaTipos from "./TablaTipos";

type Equipos = { yo: Miembro[]; rival: Miembro[] };
const seis = (): Miembro[] => Array.from({ length: 6 }, () => ({ n: "", t1: "", t2: "" }));
const tipos = (m: Miembro) => [m.t1, m.t2].filter((t): t is Tipo => !!t);
const golpe = (a: Miembro, d: Miembro) => Math.max(0, ...tipos(a).map((t) => eficacia(t, [d.t1, d.t2])));
const azar = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const y = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} y ${a.at(-1)}`);
const nombre = (m: Miembro) => m.n || tipos(m).join("/");

export default function Seleccion({ lista }: { lista: Personaje[] }) {
  const buscar = useMemo(() => buscador(lista), [lista]);
  /** Imagen del Pokémon con los tipos elegidos en la casilla. */
  const cara = (m: Miembro): Personaje => ({ n: m.n, img: buscar(m.n).img, t1: m.t1 || undefined, t2: m.t2 });
  const [e, setE] = useState<Equipos>({ yo: seis(), rival: seis() });
  const [cuantos, setCuantos] = useState(4);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    try { const g = JSON.parse(localStorage.getItem("seleccion-champions") ?? "null"); if (g?.yo?.length === 6 && g?.rival?.length === 6) setE(g); } catch { /* se empieza de cero */ }
    setListo(true);
  }, []);
  useEffect(() => { if (listo) try { localStorage.setItem("seleccion-champions", JSON.stringify(e)); } catch { /* sin almacenamiento */ } }, [e, listo]);

  const poner = (lado: keyof Equipos, i: number, c: Partial<Miembro>) => setE((v) => ({ ...v, [lado]: v[lado].map((m, k) => (k === i ? { ...m, ...c } : m)) }));
  const yo = e.yo.filter((m) => m.t1), rival = e.rival.filter((m) => m.t1);

  const orden = yo.map((m) => {
    const fuerte = rival.filter((r) => golpe(m, r) >= 2), debil = rival.filter((r) => golpe(r, m) >= 2);
    return { m, fuerte, debil, p: rival.reduce((s, r) => s + golpe(m, r) - golpe(r, m), 0) };
  }).sort((a, b) => b.p - a.p);
  const defensa = TIPOS.map((t) => ({ t, debiles: yo.filter((m) => eficacia(t, [m.t1, m.t2]) > 1).length, resisten: yo.filter((m) => eficacia(t, [m.t1, m.t2]) < 1).length }));
  const riesgos = defensa.filter((d) => d.debiles >= 2 && d.debiles > d.resisten).sort((a, b) => b.debiles - a.debiles);
  const sinCubrir = TIPOS.filter((t) => !yo.some((m) => tipos(m).some((a) => eficacia(a, [t]) > 1)));

  /** Tres ejercicios: qué la golpea fuerte, qué aguanta un ataque y a quién golpea fuerte. */
  const generar = () => {
    for (;;) {
      const modo = azar(["debil", "aguanta", "ataca"] as const), a = azar(TIPOS), b = azar(TIPOS), d = modo !== "debil" || a === b ? [a] : [a, b];
      const bien = modo === "debil" ? TIPOS.filter((t) => eficacia(t, d) > 1) : modo === "ataca" ? TIPOS.filter((t) => eficacia(a, [t]) > 1) : TIPOS.filter((t) => eficacia(a, [t]) < 1);
      const mal = TIPOS.filter((t) => !bien.includes(t));
      if (!bien.length || mal.length < 3) continue;
      const opciones: Tipo[] = [azar(bien)];
      while (opciones.length < 4) { const x = azar(mal); if (!opciones.includes(x)) opciones.push(x); }
      const [texto, explicacion] = modo === "debil"
        ? [`¿Qué tipo es muy eficaz contra ${d.join("/")}?`, `Contra ${d.join("/")} son muy eficaces: ${y([...bien])}.`]
        : modo === "ataca" ? [`Atacas con ${a}. ¿A qué tipo le pegas x2?`, `${a} es muy eficaz contra: ${y([...bien])}.`]
          : [`Te atacan con ${a}. ¿Qué tipo aguanta mejor el golpe?`, `Resisten o no reciben daño de ${a}: ${y([...bien])}.`];
      return { texto, opciones: opciones.sort(() => Math.random() - 0.5), correctas: [...bien], explicacion };
    }
  };

  const equipo = (lado: keyof Equipos, titulo: string) => (
    <section className="card min-w-0 p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="titulo">{titulo}</h2>
        <button className="text-sm text-suave hover:text-texto" onClick={() => setE((v) => ({ ...v, [lado]: seis() }))}>Limpiar</button>
      </div>
      <div className="space-y-2">
        {e[lado].map((m, i) => (
          <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[1.4fr_1fr_1fr]">
            <div className="col-span-2 sm:col-span-1">
              <CampoPersonaje
                valor={m.n} list="pokemon" placeholder={`Pokémon ${i + 1}`} etiqueta={`${titulo}, Pokémon ${i + 1}`} personajes={lista} actual={cara(m)}
                onCambio={(n) => { const { t1, t2 } = buscar(n); poner(lado, i, t1 ? { n, t1, t2: t2 ?? "" } : { n }); }}
              />
            </div>
            {(["t1", "t2"] as const).map((k) => (
              <select key={k} className="input" value={m[k]} aria-label={`${k === "t1" ? "Primer" : "Segundo"} tipo de ${m.n || `Pokémon ${i + 1}`}`} onChange={(ev) => poner(lado, i, { [k]: ev.target.value as Tipo | "" })}>
                <option value="">{k === "t1" ? "Tipo" : "Sin segundo tipo"}</option>
                {TIPOS.map((t) => <option key={t}>{t}</option>)}
              </select>
            ))}
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <div className="space-y-10">
      <datalist id="pokemon">{lista.map((p) => <option key={p.n} value={p.n} />)}</datalist>
      <div className="grid gap-6 lg:grid-cols-2">{equipo("yo", "Tu equipo")}{equipo("rival", "Equipo rival")}</div>

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <h2 className="titulo">A quién llevar</h2>
          <div><label className="label" htmlFor="formato">Formato</label>
            <select id="formato" className="input" value={cuantos} onChange={(ev) => setCuantos(Number(ev.target.value))}><option value={4}>Dobles, eliges 4</option><option value={3}>Individual, eliges 3</option></select></div>
        </div>
        {yo.length && rival.length ? (
          <ol className="card divide-y divide-borde">
            {orden.map(({ m, fuerte, debil }, i) => (
              <li key={i} className={`flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm ${i < cuantos ? "" : "opacity-55"}`}>
                <Distintivo p={cara(m)} size={48} />
                <span className="w-32 font-rotulo text-lg font-bold">{nombre(m)}</span>
                <span className={i < cuantos ? "font-semibold text-acento" : "text-suave"}>{i < cuantos ? "Llévalo" : "Déjalo fuera"}</span>
                <span className="text-suave">{fuerte.length ? `Golpea fuerte a ${y(fuerte.map(nombre))}. ` : ""}{debil.length ? `Sufre contra ${y(debil.map(nombre))}.` : "Nadie lo golpea con ventaja."}</span>
              </li>
            ))}
          </ol>
        ) : <p className="card p-6 text-sm text-suave">Completa los dos equipos para ver qué Pokémon conviene elegir.</p>}
      </section>

      <section>
        <h2 className="titulo mb-4">Revisión de tu equipo</h2>
        {yo.length < 3 ? <p className="card p-6 text-sm text-suave">Pon al menos tres Pokémon para revisar debilidades y cobertura.</p> : (
          <div className="grid gap-6 text-sm md:grid-cols-2">
            <div className="card p-5"><h3 className="mb-2 font-semibold">Debilidades repetidas</h3>
              {riesgos.length ? riesgos.map((r) => <p key={r.t}><b>{r.t}:</b> {r.debiles} débiles, {r.resisten} {r.resisten === 1 ? "resiste" : "resisten"}</p>) : <p className="text-suave">Ningún tipo amenaza a varios a la vez.</p>}</div>
            <div className="card p-5"><h3 className="mb-2 font-semibold">Tipos que no golpeas con ventaja</h3>
              <p>{sinCubrir.length ? `${y([...sinCubrir])}. Cúbrelos con movimientos de otro tipo.` : <span className="text-suave">Tus tipos cubren todo.</span>}</p></div>
          </div>
        )}
      </section>

      <TablaTipos />
      <Quiz titulo="Entrena los tipos" intro="Preguntas al azar para memorizar la tabla: qué golpea fuerte, qué aguanta y a quién le pegas con ventaja." generar={generar} />
      <p className="text-xs text-suave">El análisis usa solo los tipos. No considera habilidades, movimientos, objetos ni megaevoluciones, y no indica qué Pokémon permite el reglamento vigente.</p>
    </div>
  );
}
