import { TIPOS, type Tipo } from "@/lib/practica/pokemon";
import type { Base, Categoria, Mega, Pokemon, Seis } from "./tipos";

export type Clase = "pokemon" | "movimiento" | "habilidad" | "objeto";
export const CLASES_DATO: Record<Clase, string> = { pokemon: "Pokémon", movimiento: "Movimientos", habilidad: "Habilidades", objeto: "Objetos" };

export type EdicionPokemon = { s?: Seis; t?: Tipo[]; h?: string[]; mas?: string[]; menos?: string[]; nota?: string; oculto?: true };
export type EdicionMovimiento = { tm?: Tipo; c?: Categoria; p?: number; a?: number; pr?: number; d?: string; oculto?: true };
export type Edicion = EdicionPokemon & EdicionMovimiento;
export type FilaEdicion = { kind: Clase; id: string; data: Record<string, unknown> };

const es = (t: unknown): t is Tipo => (TIPOS as readonly unknown[]).includes(t);
const entero = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : undefined);
const texto = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const lista = (v: unknown, valido: (x: string) => boolean, max: number) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && valido(x)))].slice(0, max) : undefined);
const limpio = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))) as T;

/** Deja solo campos y valores válidos de una corrección. */
export function limpiarEdicion(clase: Clase, v: Record<string, unknown>, b: Base): Edicion {
  const oculto = v.oculto === true ? true : undefined;
  if (clase === "pokemon") {
    const s = Array.isArray(v.s) && v.s.length === 6 && v.s.every((x) => entero(x, 1, 255) !== undefined) ? (v.s as Seis) : undefined;
    const mov = (x: string) => Object.hasOwn(b.movimientos, x);
    return limpio({ s, t: lista(v.t, es, 2) as Tipo[] | undefined, h: lista(v.h, (x) => Object.hasOwn(b.habilidades, x), 3), mas: lista(v.mas, mov, 60), menos: lista(v.menos, mov, 60), nota: texto(v.nota, 600), oculto: oculto as true | undefined });
  }
  if (clase === "movimiento") {
    return limpio({ tm: es(v.tm) ? v.tm : undefined, c: ["F", "E", "X"].includes(v.c as string) ? (v.c as Categoria) : undefined, p: entero(v.p, 0, 250), a: entero(v.a, 0, 100), pr: entero(v.pr, -7, 5), d: texto(v.d, 300), oculto: oculto as true | undefined });
  }
  return limpio({ d: texto(v.d, 300), oculto: oculto as true | undefined });
}

/** Aplica las correcciones sobre la base original, sin modificarla. */
export function conEdiciones(b: Base, filas: FilaEdicion[]): Base {
  if (!filas.length) return b;
  const de = (c: Clase) => new Map(filas.filter((f) => f.kind === c).map((f) => [f.id, limpiarEdicion(c, f.data, b)]));
  const ep = de("pokemon"), em = de("movimiento");
  const tabla = <T extends object>(t: Record<string, T>, e: Map<string, Edicion>) => {
    const r = { ...t };
    for (const [id, { oculto, tm, ...x }] of e) if (oculto) delete r[id]; else if (r[id]) r[id] = { ...r[id], ...x, ...(tm && { t: tm }) };
    return r;
  };
  const movimientos = tabla(b.movimientos, em), objetos = tabla(b.objetos, de("objeto"));
  const habilidades = tabla(b.habilidades, new Map([...de("habilidad")].map(([k, { d }]) => [k, limpio({ d })])));
  const especie = <T extends Pokemon | Mega>(p: T): T[] => {
    const e = ep.get(p.id);
    if (e?.oculto) return [];
    return [e ? { ...p, ...limpio({ s: e.s, t: e.t, h: e.h, nota: e.nota }) } : p];
  };
  return {
    ...b, movimientos, objetos, habilidades,
    pokemon: b.pokemon.flatMap(especie).map((p) => {
      const e = ep.get(p.id), m = [...p.m.filter((x) => !e?.menos?.includes(x)), ...(e?.mas ?? []).filter((x) => !p.m.includes(x))].filter((x) => movimientos[x]);
      return { ...p, m };
    }),
    megas: b.megas.flatMap(especie),
  };
}
