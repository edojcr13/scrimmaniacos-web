import { JUEGOS } from "./labels";
import { HOK } from "./practica/hok";
import { MLBB } from "./practica/mlbb";
import { CLASES, type Clase, type DatosMoba, type Heroe } from "./practica/moba";
import { MEGAS, POKEMON, TIPOS, type Tipo } from "./practica/pokemon";
import { SUPABASE_URL } from "./supabase/env";
import type { Juego } from "./types";

export const BUCKET_PERSONAJES = "personajes";
export const TIERS = ["S", "A", "B", "C", "D", "N"];

/** Lo que se necesita para reconocer a un personaje: nombre, imagen y colores. */
export type Personaje = { n: string; img?: string; clase?: Clase; t1?: Tipo; t2?: Tipo | "" };
export type DatosHeroe = Pick<Heroe, "l" | "tier" | "d" | "frente" | "control" | "por" | "contra"> & { clase?: Clase };
export type DatosPokemon = { t1: Tipo; t2: Tipo | "" };

/** Fila de characters: lo que la administración cambió sobre la lista de fábrica. */
export type FilaPersonaje = { game: Juego; name: string; image: string | null; data: Record<string, unknown> | null };

/** Quién castiga a un héroe y a quién castiga él, según estadísticas de partidas. */
export type Cruce = { por: string[]; contra: string[]; t?: string };
export type Cruces = Record<string, Cruce>;

export const clave = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export const urlPersonaje = (ruta: string) => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET_PERSONAJES}/${ruta}`;

const deFabrica = (juego: Juego) => (juego === "hok" ? HOK : MLBB);
export const nombresDeFabrica = (juego: Juego) => (juego === "champions" ? [...Object.keys(POKEMON), ...Object.keys(MEGAS)] : deFabrica(juego).heroes.map((h) => h.n));

const textos = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string"))] : []);

/** Deja solo valores conocidos; así un dato mal guardado no rompe la práctica. */
export function limpiarHeroe(juego: Juego, v: Record<string, unknown>): DatosHeroe {
  const lineas = Object.keys(JUEGOS[juego].roles);
  const l = textos(v.l).filter((x) => lineas.includes(x));
  const contra = textos(v.contra).slice(0, 30);
  return {
    l: l.length ? l : [lineas[0]],
    tier: TIERS.includes(v.tier as string) ? (v.tier as string) : "N",
    d: v.d === "F" || v.d === "M" ? v.d : "?",
    frente: v.frente === true,
    control: v.control === true,
    clase: typeof v.clase === "string" && Object.hasOwn(CLASES, v.clase) ? (v.clase as Clase) : undefined,
    por: textos(v.por).filter((x) => !contra.includes(x)).slice(0, 30),
    contra,
  };
}

export function limpiarPokemon(v: Record<string, unknown>): DatosPokemon {
  const es = (t: unknown): t is Tipo => (TIPOS as readonly unknown[]).includes(t);
  const t1 = es(v.t1) ? v.t1 : "Normal";
  return { t1, t2: es(v.t2) && v.t2 !== t1 ? v.t2 : "" };
}

/** Cambia los cruces de fábrica por los de las estadísticas en los héroes que las tienen. */
function aplicarCruces(h: Map<string, Heroe>, cruces: Cruces) {
  const con = Object.entries(cruces).filter(([n]) => h.has(n));
  const nuevos = new Set(con.map(([n]) => n));
  for (const x of h.values()) {
    x.por = nuevos.has(x.n) ? [] : x.por.filter((n) => !nuevos.has(n));
    x.contra = nuevos.has(x.n) ? [] : x.contra.filter((n) => !nuevos.has(n));
  }
  const enlazar = (gana: string, pierde: string) => {
    const g = h.get(gana), p = h.get(pierde);
    if (!g || !p || g === p) return;
    if (!g.contra.includes(pierde)) g.contra.push(pierde);
    if (!p.por.includes(gana)) p.por.push(gana);
  };
  for (const [n, c] of con) { textos(c.por).forEach((x) => enlazar(x, n)); textos(c.contra).forEach((x) => enlazar(n, x)); }
  // Si dos estadísticas se contradicen, el cruce no cuenta para nadie.
  const choque = [...h.values()].flatMap((x) => x.por.filter((n) => x.contra.includes(n)).map((n) => [x, n] as const));
  for (const [x, n] of choque) { x.por = x.por.filter((y) => y !== n); x.contra = x.contra.filter((y) => y !== n); }
}

/** Datos de práctica de un MOBA con las estadísticas y los cambios de la administración. */
export function datosMoba(juego: Juego, filas: FilaPersonaje[], cruces: Cruces = {}): DatosMoba {
  const base = deFabrica(juego);
  const h = new Map<string, Heroe>(base.heroes.map((x) => [x.n, { ...x, por: [...x.por], contra: [...x.contra] }]));
  const hayCruces = Object.keys(cruces).length > 0;
  if (hayCruces) aplicarCruces(h, cruces);
  const propias = filas.filter((f) => f.game === juego);
  const cambiados = propias.filter((f) => f.data);
  for (const f of cambiados) {
    h.set(f.name, { n: f.name, wr: h.get(f.name)?.wr, ...limpiarHeroe(juego, f.data!) });
  }
  // Un cruce se guarda en un héroe y vale para los dos.
  for (const f of cambiados) for (const x of h.values()) {
    if (x.n === f.name) continue;
    const yo = h.get(f.name)!;
    x.por = x.por.filter((n) => n !== f.name);
    x.contra = x.contra.filter((n) => n !== f.name);
    if (yo.por.includes(x.n)) x.contra.push(f.name);
    if (yo.contra.includes(x.n)) x.por.push(f.name);
  }
  for (const x of h.values()) {
    x.por = x.por.filter((n) => h.has(n) && n !== x.n);
    x.contra = x.contra.filter((n) => h.has(n) && n !== x.n);
  }
  for (const f of propias) if (f.image && h.has(f.name)) h.get(f.name)!.img = urlPersonaje(f.image);
  return {
    ...base, heroes: [...h.values()].sort((a, b) => a.n.localeCompare(b.n)),
    ...(hayCruces && {
      notas: [base.notas[0], "Los counters salen de partidas de Mítico de los últimos 7 días: muestran contra quién sube o baja más la victoria de cada héroe. Datos del juego © Moonton. El tipo de daño, la primera línea, el control y el color de clase son clasificación propia."],
      fuentes: [...base.fuentes, { texto: "Rone Arena API", url: "https://arena.rone.dev" }],
    }),
  };
}

/** Lista para reconocer y elegir personajes de un juego. */
export function personajesDe(juego: Juego, filas: FilaPersonaje[]): Personaje[] {
  if (juego !== "champions") return datosMoba(juego, filas).heroes.map(({ n, img, clase }) => ({ n, img, clase }));
  const p = new Map<string, Personaje>(Object.entries(POKEMON).map(([n, [t1, t2]]) => [n, { n, t1, t2 }]));
  for (const f of filas) {
    if (f.game !== juego) continue;
    if (f.data) p.set(f.name, { n: f.name, ...limpiarPokemon(f.data) });
    if (f.image && p.has(f.name)) p.get(f.name)!.img = urlPersonaje(f.image);
  }
  return [...p.values()].sort((a, b) => a.n.localeCompare(b.n));
}

/** Las megaevoluciones de Champions, que llevan su propia imagen. */
export function megasDe(filas: FilaPersonaje[]): Personaje[] {
  const img = new Map(filas.filter((f) => f.game === "champions" && f.image).map((f) => [f.name, urlPersonaje(f.image!)]));
  return Object.entries(MEGAS).map(([n, [t1, t2]]) => ({ n, t1, t2, img: img.get(n) }));
}

/** Busca por nombre sin importar mayúsculas ni tildes; los nombres escritos a mano también valen. */
export function buscador(lista: Personaje[]) {
  const m = new Map(lista.map((p) => [clave(p.n), p]));
  return (n: string): Personaje => m.get(clave(n)) ?? { n };
}
