"use client";

import Link from "next/link";
import MarcoImagen from "@/components/champions/MarcoImagen";
import Tipos, { EtiquetaTipo } from "@/components/champions/Tipos";
import { PUNTOS_MAX, PUNTOS_TOTAL, estadistica } from "@/lib/champions/calculo";
import { FUNCIONES, armado, megaDe, revisarPieza, type Pieza } from "@/lib/champions/equipo";
import { roles } from "@/lib/champions/ficha";
import { ESTADISTICAS, type Base, type Objeto, type Seis } from "@/lib/champions/tipos";

const GRUPOS: Record<Objeto["g"], string> = { mega: "Megapiedra", otro: "Objetos", tipo: "Potencian un tipo", baya: "Bayas", resiste: "Bayas que resisten un tipo" };
const CATEGORIA = { F: "Ataques físicos", E: "Ataques especiales", X: "Estado" } as const;
const porNombre = (x: { n: string }, y: { n: string }) => x.n.localeCompare(y.n, "es");

/** Todo lo que se configura de un Pokémon. */
export default function EditorPieza({ z, b, img, usados, onCambio, onSugerir, onCambiarPokemon, onQuitar }: {
  z: Pieza; b: Base; img: (n: string) => string | undefined; /** Objetos que ya llevan los demás. */ usados: string[];
  onCambio: (z: Pieza) => void; onSugerir: () => void; onCambiarPokemon: () => void; onQuitar: () => void;
}) {
  const p = b.pokemon.find((x) => x.id === z.id)!, g = megaDe(z, b), megas = b.megas.filter((m) => m.de === p.id);
  const nat = b.naturalezas[z.nat], libres = PUNTOS_TOTAL - z.sp.reduce((a, c) => a + c, 0);
  const pon = (x: Partial<Pieza>) => onCambio({ ...z, ...x });
  const punto = (i: number, v: number) => pon({ sp: z.sp.map((n, k) => (k === i ? Math.max(0, Math.min(PUNTOS_MAX, z.sp[i] + libres, Math.trunc(v) || 0)) : n)) as Seis });
  const objetos = Object.entries(b.objetos).map(([id, o]) => ({ id, ...o })).filter((o) => o.g !== "mega" || megas.some((m) => m.piedra === o.id)).sort(porNombre);
  const movs = p.m.map((id) => ({ id, ...b.movimientos[id] })).sort(porNombre);
  const avisos = revisarPieza(z, b), hace = z.mov.length ? roles(armado(z, b), z.mov, b) : [];

  return (
    <div className="card p-4 sm:p-6">
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <MarcoImagen src={img(g?.n ?? p.n)} n={g?.n ?? p.n} className="size-24" />
        <div className="min-w-0 flex-1">
          <h2 className="titulo">{p.n}</h2>
          <div className="mt-1"><Tipos t={g?.t ?? p.t} /></div>
          {g && <p className="mt-1 text-sm text-suave">En combate pasa a {g.n}</p>}
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <button type="button" className="btn-primario" onClick={onSugerir}>Sugerir configuración</button>
          <button type="button" className="btn-secundario" onClick={onCambiarPokemon}>Cambiar Pokémon</button>
          <button type="button" className="btn-secundario" onClick={onQuitar}>Quitar</button>
        </div>
      </div>

      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
        <div className="space-y-5">
          {megas.length > 0 && (
            <div>
              <label className="label" htmlFor="mega">Megaevolución</label>
              <select id="mega" className="input" value={g?.id ?? ""} onChange={(e) => { const m = megas.find((x) => x.id === e.target.value); pon({ obj: m?.piedra ?? "" }); }}>
                <option value="">No megaevoluciona</option>
                {megas.map((m) => <option key={m.id} value={m.id}>{m.n}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="label" htmlFor="obj">Objeto</label>
            <select id="obj" className="input" value={z.obj} onChange={(e) => pon({ obj: e.target.value })}>
              <option value="">Sin objeto</option>
              {Object.entries(GRUPOS).map(([k, t]) => { const l = objetos.filter((o) => o.g === k); return l.length > 0 && <optgroup key={k} label={t}>{l.map((o) => <option key={o.id} value={o.id} disabled={usados.includes(o.id) && o.id !== z.obj}>{o.n}{usados.includes(o.id) ? " (ya lo lleva otro)" : ""}</option>)}</optgroup>; })}
            </select>
            {z.obj && <p className="mt-1.5 text-sm text-suave">{b.objetos[z.obj].d}</p>}
          </div>
          <div>
            <label className="label" htmlFor="hab">Habilidad</label>
            <select id="hab" className="input" value={z.hab} onChange={(e) => pon({ hab: e.target.value })}>{p.h.map((h) => <option key={h} value={h}>{b.habilidades[h].n}</option>)}</select>
            <p className="mt-1.5 text-sm text-suave">{b.habilidades[z.hab].d}</p>
            {g && <p className="mt-1 text-sm text-suave">Al megaevolucionar cambia a {b.habilidades[g.h[0]].n}. {b.habilidades[g.h[0]].d}</p>}
          </div>
          <fieldset>
            <legend className="label">Movimientos</legend>
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => {
                const id = z.mov[i] ?? "", m = b.movimientos[id];
                return (
                  <div key={i}>
                    <select aria-label={`Movimiento ${i + 1}`} className="input" value={id} disabled={i > z.mov.length} onChange={(e) => { const l = [...z.mov]; if (e.target.value) l[i] = e.target.value; else l.splice(i, 1); pon({ mov: l }); }}>
                      <option value="">{i > z.mov.length ? "Elige antes el anterior" : "Sin movimiento"}</option>
                      {(["F", "E", "X"] as const).map((c) => <optgroup key={c} label={CATEGORIA[c]}>{movs.filter((x) => x.c === c).map((x) => <option key={x.id} value={x.id} disabled={x.id !== id && z.mov.includes(x.id)}>{x.n}, {x.t}{x.p ? ` ${x.p}` : ""}</option>)}</optgroup>)}
                    </select>
                    {m && <p className="mt-1.5 text-sm text-suave"><EtiquetaTipo t={m.t} /> {m.c !== "X" && (m.p ? `Potencia ${m.p}. ` : "Potencia variable. ")}{m.a > 0 && m.a < 100 && `Acierta ${m.a} %. `}{m.pr ? `Prioridad ${m.pr > 0 ? "+" : ""}${m.pr}. ` : ""}{m.d}</p>}
                  </div>
                );
              })}
            </div>
          </fieldset>
        </div>

        <div className="space-y-5">
          <div>
            <label className="label" htmlFor="nat">Naturaleza</label>
            <select id="nat" className="input" value={z.nat} onChange={(e) => pon({ nat: e.target.value })}>
              {Object.entries(b.naturalezas).map(([id, n]) => ({ id, ...n })).sort(porNombre).map((n) => <option key={n.id} value={n.id}>{n.n}{n.mas ? ` (sube ${ESTADISTICAS[n.mas]}, baja ${ESTADISTICAS[n.menos!]})` : " (neutra)"}</option>)}
            </select>
          </div>
          <fieldset>
            <legend className="label">Puntos</legend>
            <p role="status" className={`mb-3 text-sm ${libres ? "font-semibold text-acento" : "text-suave"}`}>{libres ? `Te quedan ${libres} de ${PUNTOS_TOTAL}` : `Repartiste los ${PUNTOS_TOTAL}`}</p>
            <div className="space-y-3">
              {ESTADISTICAS.map((n, i) => {
                const v = estadistica(i, p.s[i], z.sp[i], nat), mv = g && estadistica(i, g.s[i], z.sp[i], nat);
                return (
                  <div key={n} className="grid grid-cols-[5.5rem_1fr_3.5rem_4.5rem] items-center gap-3 text-sm">
                    <span className={nat.mas === i ? "text-emerald-300" : nat.menos === i ? "text-red-300" : ""}>{n}</span>
                    <input type="range" min={0} max={PUNTOS_MAX} value={z.sp[i]} onChange={(e) => punto(i, Number(e.target.value))} aria-label={`Puntos en ${n}`} className="h-6 w-full accent-acento" />
                    <input type="text" inputMode="numeric" maxLength={3} value={z.sp[i]} onChange={(e) => punto(i, Number(e.target.value))} onFocus={(e) => e.target.select()} aria-label={`Puntos en ${n}, escritos`} className="input px-1.5 text-center" />
                    <span className="text-right font-semibold tabular-nums">{v}{mv !== undefined && mv !== v && <span className="block text-xs font-normal text-suave">mega {mv}</span>}</span>
                  </div>
                );
              })}
            </div>
          </fieldset>
          <div>
            <label className="label" htmlFor="rol">Función en tu equipo</label>
            <select id="rol" className="input" value={z.rol ?? ""} onChange={(e) => pon({ rol: e.target.value || undefined })}><option value="">Según lo que lleva</option>{FUNCIONES.map((f) => <option key={f}>{f}</option>)}</select>
            {hace.length > 0 && <ul className="mt-2 space-y-1 text-sm">{hace.map((r) => <li key={r.titulo}><strong>{r.titulo}.</strong> <span className="text-suave">{r.porque}</span></li>)}</ul>}
          </div>
        </div>
      </div>

      {avisos.length > 0 && (
        <div className="mt-6 border-t border-borde pt-5">
          <h3 className="mb-2 font-semibold">Por revisar en {p.n}</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">{avisos.map((a) => <li key={a.texto} className={a.grave ? "text-red-300" : ""}>{a.texto}</li>)}</ul>
        </div>
      )}
      <p className="mt-5 text-sm"><Link href={`/champions/fichas/${p.id}`} target="_blank" className="text-acento hover:underline">Ver la ficha de {p.n}</Link></p>
    </div>
  );
}
