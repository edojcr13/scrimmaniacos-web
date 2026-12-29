import { eficacia, type Tipo } from "@/lib/practica/pokemon";
import { ATK, DEF, SPA, SPD, VEL, type Base, type Especie, type Movimiento, type Naturaleza, type Seis } from "./tipos";

/**
 * Cálculo de estadísticas y daño con las reglas de Pokémon Champions: nivel 50, valores
 * individuales perfectos y puntos de entrenamiento (66 en total, 32 por estadística).
 * Se comprueba contra Pokémon Showdown con scripts/champions/comprobar.cjs.
 */
export const PUNTOS_TOTAL = 66, PUNTOS_MAX = 32;

export type Estado = "brn" | "par" | "psn" | "tox" | "slp" | "frz";
export type Clima = "sunnyday" | "raindance" | "sandstorm" | "snowscape";
export type Terreno = "electricterrain" | "grassyterrain" | "mistyterrain" | "psychicterrain";

/** Un Pokémon tal como está en el combate. */
export type Luchador = {
  e: Especie; hab: string; obj?: string; nat: Naturaleza; sp: Seis;
  niveles?: Partial<Record<1 | 2 | 3 | 4 | 5, number>>; estado?: Estado; /** Parte de los PS que le queda, de 0 a 1. */ vida?: number; caidos?: number;
};
export type Situacion = {
  dobles?: boolean; clima?: Clima; terreno?: Terreno; critico?: boolean; ayuda?: boolean; /** Pantallas del lado que recibe. */ reflejo?: boolean; pantallaLuz?: boolean; velo?: boolean;
  /** Habilidad del aliado de quien recibe y de quien ataca. */ aliadoDef?: string; aliadoAta?: string; ultimo?: boolean; gravedad?: boolean;
  /** El golpe alcanza a un solo objetivo aunque el movimiento sea de área. */ unSolo?: boolean;
};

/** Redondeo que usa el juego al aplicar un multiplicador en 4096 partes. */
const aplicar = (v: number, m: number) => Math.floor((v * m + 2047) / 4096);
const encadenar = (ms: number[]) => ms.reduce((a, b) => (a * b + 2048) >> 12, 4096);
const X = { m2: 8192, m15: 6144, m133: 5448, m13: 5325, m12: 4915, m11: 4505, m075: 3072, m05: 2048 };

export function estadistica(i: number, base: number, puntos: number, nat: Naturaleza) {
  if (i === 0) return base === 1 ? 1 : base + puntos + 75;
  const v = base + puntos + 20;
  return nat.mas === i ? Math.floor((v * 110) / 100) : nat.menos === i ? Math.floor((v * 90) / 100) : v;
}
export const estadisticas = (l: Pick<Luchador, "e" | "sp" | "nat">) => l.e.s.map((b, i) => estadistica(i, b, l.sp[i], l.nat)) as Seis;

const conNivel = (v: number, n = 0) => Math.floor(n >= 0 ? (v * (2 + n)) / 2 : (v * 2) / (2 - n));

const CLIMA_VEL: Record<string, Clima> = { chlorophyll: "sunnyday", swiftswim: "raindance", sandrush: "sandstorm", slushrush: "snowscape" };
/** Velocidad real en el campo. */
export function velocidad(l: Luchador, s: Situacion = {}, vientoAfin = false) {
  let v = conNivel(estadistica(VEL, l.e.s[VEL], l.sp[VEL], l.nat), l.niveles?.[VEL]);
  const m: number[] = [];
  if (l.obj === "choicescarf") m.push(X.m15);
  if (l.obj === "ironball") m.push(X.m05);
  if (CLIMA_VEL[l.hab] && CLIMA_VEL[l.hab] === s.clima) m.push(X.m2);
  if (l.hab === "surgesurfer" && s.terreno === "electricterrain") m.push(X.m2);
  if (l.hab === "unburden" && !l.obj) m.push(X.m2);
  if (l.hab === "quickfeet" && l.estado) m.push(X.m15);
  if (l.hab === "slowstart") m.push(X.m05);
  if (vientoAfin) m.push(X.m2);
  v = aplicar(v, encadenar(m));
  return l.estado === "par" && l.hab !== "quickfeet" ? Math.floor(v / 2) : v;
}

export const tocaSuelo = (l: Luchador, s: Situacion = {}) =>
  !!s.gravedad || l.obj === "ironball" || !(l.e.t.includes("Volador") || l.hab === "levitate" || l.hab === "eelevate" || l.obj === "airballoon");

/** Habilidades de quien recibe que Rompemoldes no puede ignorar. */
const FIRMES = new Set(["protean", "libero", "stancechange", "disguise", "intimidate", "roughskin"]);
const NORMAL_A: Record<string, Tipo> = { pixilate: "Hada", refrigerate: "Hielo", aerilate: "Volador", dragonize: "Dragón" };
const DEL_CLIMA: Record<Clima, Tipo> = { sunnyday: "Fuego", raindance: "Agua", sandstorm: "Roca", snowscape: "Hielo" };
const DEL_TERRENO: Record<Terreno, Tipo> = { electricterrain: "Eléctrico", grassyterrain: "Planta", mistyterrain: "Hada", psychicterrain: "Psíquico" };
const INMUNE: Record<string, Tipo> = {
  levitate: "Tierra", eelevate: "Tierra", eartheater: "Tierra", flashfire: "Fuego", waterabsorb: "Agua", dryskin: "Agua", stormdrain: "Agua",
  voltabsorb: "Eléctrico", lightningrod: "Eléctrico", motordrive: "Eléctrico", sapsipper: "Planta",
};
/** Tipo al que una habilidad hace inmune, si hay alguno. */
export const inmunidadDe = (hab: string): Tipo | undefined => INMUNE[hab];

export function climaDe(l: Luchador, s: Situacion): Clima | undefined {
  return l.hab === "megasol" ? "sunnyday" : s.clima;
}

/** Tipo con el que sale el movimiento después de habilidad, clima y campo. */
export function tipoReal(id: string, m: Movimiento, a: Luchador, s: Situacion = {}): Tipo {
  if (id === "weatherball") { const c = climaDe(a, s); return c ? DEL_CLIMA[c] : "Normal"; }
  if (id === "terrainpulse" && s.terreno && tocaSuelo(a, s)) return DEL_TERRENO[s.terreno];
  if (id === "ragingbull") return a.e.id === "taurospaldeacombat" ? "Lucha" : a.e.id === "taurospaldeablaze" ? "Fuego" : a.e.id === "taurospaldeaaqua" ? "Agua" : (NORMAL_A[a.hab] ?? "Normal");
  if (id === "aurawheel") return a.e.id === "morpekohangry" ? "Siniestro" : "Eléctrico";
  if (a.hab === "liquidvoice" && m.f.includes("sound")) return "Agua";
  if (m.t === "Normal" && NORMAL_A[a.hab]) return NORMAL_A[a.hab];
  return m.t;
}

/** Multiplicador de tipos contra el objetivo, contando habilidades que cambian la tabla. */
export function eficaciaReal(id: string, tipo: Tipo, a: Luchador, d: Luchador, s: Situacion = {}) {
  let x = 1;
  for (const t of d.e.t) {
    let e = eficacia(tipo, [t]);
    if (e === 0 && t === "Fantasma" && a.hab === "scrappy" && (tipo === "Normal" || tipo === "Lucha")) e = 1;
    if (e === 0 && t === "Volador" && tipo === "Tierra" && tocaSuelo(d, s)) e = 1;
    if (id === "freezedry" && t === "Agua") e = 2;
    if (id === "flyingpress") e *= eficacia("Volador", [t]);
    x *= e;
  }
  return x;
}

const peso = (l: Luchador) => l.e.kg * (l.hab === "heavymetal" ? 2 : l.hab === "lightmetal" ? 0.5 : 1);
const subidas = (l: Luchador) => Object.values(l.niveles ?? {}).reduce((x, n) => x + Math.max(0, n ?? 0), 0);

function potencia(id: string, m: Movimiento, a: Luchador, d: Luchador, s: Situacion, golpe: number) {
  const va = velocidad(a, s), vd = velocidad(d, s), vida = a.vida ?? 1;
  switch (id) {
    case "grassknot": case "lowkick": { const k = peso(d); return k >= 200 ? 120 : k >= 100 ? 100 : k >= 50 ? 80 : k >= 25 ? 60 : k >= 10 ? 40 : 20; }
    case "heavyslam": case "heatcrash": { const r = peso(a) / peso(d); return r >= 5 ? 120 : r >= 4 ? 100 : r >= 3 ? 80 : r >= 2 ? 60 : 40; }
    case "gyroball": return Math.min(150, Math.floor((25 * vd) / va) + 1);
    case "electroball": { const r = Math.floor(va / vd); return r >= 4 ? 150 : r >= 3 ? 120 : r >= 2 ? 80 : r >= 1 ? 60 : 40; }
    case "eruption": case "waterspout": case "dragonenergy": return Math.max(1, Math.floor(150 * vida));
    case "flail": case "reversal": { const r = Math.max(1, Math.floor(vida * 48)); return r < 2 ? 200 : r < 5 ? 150 : r < 10 ? 100 : r < 17 ? 80 : r < 33 ? 40 : 20; }
    case "hardpress": return Math.max(1, Math.floor(100 * (d.vida ?? 1)));
    case "crushgrip": return Math.max(1, Math.floor(120 * (d.vida ?? 1)));
    case "acrobatics": return a.obj ? 55 : 110;
    case "hex": case "infernalparade": return d.estado ? m.p * 2 : m.p;
    case "weatherball": return climaDe(a, s) ? 100 : 50;
    case "terrainpulse": return s.terreno && tocaSuelo(a, s) ? 100 : 50;
    case "risingvoltage": return s.terreno === "electricterrain" && tocaSuelo(d, s) ? m.p * 2 : m.p;
    case "storedpower": case "powertrip": return 20 + 20 * subidas(a);
    case "tripleaxel": return 20 * golpe;
    case "payback": return s.ultimo ? m.p * 2 : m.p;
    case "lastrespects": return 50 + 50 * (a.caidos ?? 0);
    default: return m.p;
  }
}

/** El movimiento no puede tocar al objetivo; devuelve el motivo o null. */
export function bloqueo(id: string, m: Movimiento, a: Luchador, d: Luchador, s: Situacion = {}): string | null {
  const ignora = a.hab === "moldbreaker" && !FIRMES.has(d.hab);
  const tipo = tipoReal(id, m, a, s);
  if (m.c !== "X" && eficaciaReal(id, tipo, a, d, s) === 0) return "tipo";
  if (tipo === "Tierra" && m.c !== "X" && !tocaSuelo(d, s) && !d.e.t.includes("Volador") && !(ignora && d.obj !== "airballoon")) return d.obj === "airballoon" ? "objeto" : "habilidad";
  const pr = (m.pr ?? 0) + (a.hab === "prankster" && m.c === "X" ? 1 : 0) + (a.hab === "galewings" && tipo === "Volador" && (a.vida ?? 1) === 1 ? 1 : 0) + (id === "grassyglide" && s.terreno === "grassyterrain" && tocaSuelo(a, s) ? 1 : 0);
  if (pr > 0 && m.o !== "usuario") {
    if (s.terreno === "psychicterrain" && tocaSuelo(d, s)) return "campo";
    if (!ignora && [d.hab, s.aliadoDef].some((h) => h === "armortail" || h === "queenlymajesty")) return "habilidad";
    if (a.hab === "prankster" && m.c === "X" && d.e.t.includes("Siniestro")) return "tipo";
  }
  if (ignora) return null;
  if (m.c === "X") return d.hab === "goodasgold" && m.o === "uno" ? "habilidad" : null;
  if (INMUNE[d.hab] && INMUNE[d.hab] === tipo && tipo !== "Tierra") return "habilidad";
  if (d.hab === "eartheater" && tipo === "Tierra") return "habilidad";
  if ((d.hab === "bulletproof" && m.f.includes("bullet")) || (d.hab === "soundproof" && m.f.includes("sound"))) return "habilidad";
  return null;
}

export type Dano = {
  /** Daño de cada una de las 16 tiradas posibles, sumando todos los golpes. */ tiradas: number[];
  /** PS totales de quien recibe. */ ps: number; tipo: Tipo; ef: number; golpes: number; min: number; max: number;
};

/** Golpes que da un movimiento de varios golpes: los asegurados o el promedio redondeado. */
export function golpesDe(id: string, m: Movimiento, a: Luchador) {
  const g = m.x?.gol;
  if (!g) return a.hab === "parentalbond" && !["rivales", "todos"].includes(m.o) ? 2 : 1;
  if (typeof g === "number") return g;
  return a.hab === "skilllink" ? g[1] : 3;
}

/** Zoquete deja sin efecto el objeto que lleva. */
const sinUso = (l: Luchador): Luchador => (l.hab === "klutz" && l.obj && l.obj !== "ironball" ? { ...l, obj: undefined } : l);
/** Aegislash ataca en Forma Filo. */
const enAtaque = (l: Luchador) => (l.e.id === "aegislash" && l.hab === "stancechange" && FILO ? { ...sinUso(l), e: { ...l.e, s: FILO } } : sinUso(l));

/** Daño de un movimiento; null si no hace daño directo o no puede tocar al objetivo. */
export function dano(id: string, m: Movimiento, a: Luchador, d: Luchador, s: Situacion = {}): Dano | null {
  a = enAtaque(a);
  d = sinUso(d);
  if (a.hab === "cloudnine" || d.hab === "cloudnine") s = { ...s, clima: undefined };
  if (m.c === "X" || bloqueo(id, m, a, d, s)) return null;
  const psd = estadistica(0, d.e.s[0], d.sp[0], d.nat);
  const tipo = tipoReal(id, m, a, s), ef = eficaciaReal(id, tipo, a, d, s);
  const listo = (tiradas: number[], golpes = 1): Dano => ({ tiradas, ps: psd, tipo, ef, golpes, min: tiradas[0], max: tiradas[tiradas.length - 1] });
  if (m.x?.ohko) return listo(Array(16).fill(d.hab === "sturdy" && a.hab !== "moldbreaker" ? 0 : psd));
  if (m.x?.fijo) return listo(Array(16).fill(m.x.fijo));
  if (id === "superfang") return listo(Array(16).fill(Math.max(1, Math.floor((psd * (d.vida ?? 1)) / 2))));
  if (id === "finalgambit") return listo(Array(16).fill(Math.floor(estadistica(0, a.e.s[0], a.sp[0], a.nat) * (a.vida ?? 1))));
  if (["counter", "mirrorcoat", "metalburst", "comeuppance", "endeavor"].includes(id)) return null;

  const golpes = golpesDe(id, m, a);
  const total = Array<number>(16).fill(0);
  for (let g = 1; g <= golpes; g++) unGolpe(id, m, a, d, s, tipo, ef, g).forEach((x, i) => { total[i] += x; });
  return listo(total, golpes);
}

function unGolpe(id: string, m: Movimiento, a: Luchador, d: Luchador, s: Situacion, tipo: Tipo, ef: number, golpe: number): number[] {
  const hd = a.hab === "moldbreaker" && !FIRMES.has(d.hab) ? "" : d.hab;
  const clima = climaDe(a, s), contacto = m.f.includes("contact") && a.hab !== "longreach";
  const sueloA = tocaSuelo(a, s), sueloD = tocaSuelo(d, s), vidaA = a.vida ?? 1, vidaD = d.vida ?? 1;
  const crit = (s.critico || m.x?.crit === 4 || (a.hab === "merciless" && (d.estado === "psn" || d.estado === "tox"))) && hd !== "shellarmor" && hd !== "battlearmor";
  const secundario = !!(m.x?.sec?.length || m.x?.sf);

  // Potencia
  const base = potencia(id, m, a, d, s, golpe);
  const p: number[] = [];
  if (a.hab === "technician" && base <= 60) p.push(X.m15);
  if (a.hab === "sheerforce" && secundario) p.push(X.m13);
  if (a.hab === "toughclaws" && contacto) p.push(X.m13);
  if (a.hab === "ironfist" && m.f.includes("punch")) p.push(X.m12);
  if (a.hab === "strongjaw" && m.f.includes("bite")) p.push(X.m15);
  if (a.hab === "megalauncher" && m.f.includes("pulse")) p.push(X.m15);
  if (a.hab === "sharpness" && m.f.includes("slicing")) p.push(X.m15);
  if (a.hab === "reckless" && (m.x?.ret || ["highjumpkick", "supercellslam", "axekick"].includes(id))) p.push(X.m12);
  if (a.hab === "punkrock" && m.f.includes("sound")) p.push(X.m13);
  if (a.hab === "analytic" && s.ultimo) p.push(X.m13);
  if (a.hab === "sandforce" && clima === "sandstorm" && ["Tierra", "Roca", "Acero"].includes(tipo)) p.push(X.m13);
  if (a.hab === "toxicboost" && (a.estado === "psn" || a.estado === "tox") && m.c === "F") p.push(X.m15);
  if (a.hab === "supremeoverlord" && a.caidos) p.push([4096, 4506, 4915, 5325, 5734, 6144][Math.min(5, a.caidos)]);
  if (NORMAL_A[a.hab] && m.t === "Normal" && !["weatherball", "terrainpulse", "ragingbull"].includes(id)) p.push(X.m12);
  for (const h of [a.hab, s.aliadoAta]) if (h === "steelyspirit" && tipo === "Acero") p.push(X.m15);
  if (tipo === "Hada" && [a.hab, d.hab, s.aliadoAta, s.aliadoDef].includes("fairyaura")) p.push(X.m133);
  if (hd === "dryskin" && tipo === "Fuego") p.push(5120);
  if (s.ayuda) p.push(X.m15);
  if (id === "facade" && a.estado && a.estado !== "slp") p.push(X.m2);
  if (id === "knockoff" && d.obj && !esPiedra(d.obj)) p.push(X.m15);
  if (id === "venoshock" && (d.estado === "psn" || d.estado === "tox")) p.push(X.m2);
  if (id === "barbbarrage" && (d.estado === "psn" || d.estado === "tox")) p.push(X.m2);
  if (id === "expandingforce" && s.terreno === "psychicterrain" && sueloA) p.push(X.m15);
  if (id === "mistyexplosion" && s.terreno === "mistyterrain" && sueloA) p.push(X.m15);
  if (id === "gravapple" && s.gravedad) p.push(X.m15);
  if ((id === "solarbeam" || id === "solarblade") && clima && clima !== "sunnyday") p.push(X.m05);
  if (s.terreno === "electricterrain" && tipo === "Eléctrico" && sueloA) p.push(X.m13);
  if (s.terreno === "psychicterrain" && tipo === "Psíquico" && sueloA) p.push(X.m13);
  if (s.terreno === "grassyterrain") {
    if (tipo === "Planta" && sueloA) p.push(X.m13);
    if (["earthquake", "bulldoze", "magnitude"].includes(id) && sueloD) p.push(X.m05);
  }
  if (s.terreno === "mistyterrain" && tipo === "Dragón" && sueloD) p.push(X.m05);
  if (a.obj && TIPO_OBJETO[a.obj] === tipo) p.push(X.m12);
  if (a.obj === "normalgem" && tipo === "Normal") p.push(X.m13);
  if (a.obj === "muscleband" && m.c === "F") p.push(X.m11);
  if (a.obj === "wiseglasses" && m.c === "E") p.push(X.m11);
  const bp = Math.max(1, aplicar(base, encadenar(p)));

  // Ataque
  const fisico = m.c === "F";
  const quien = m.x?.conRival ? d : a, iA = m.x?.con === "def" ? DEF : fisico ? ATK : SPA;
  let nA = quien.niveles?.[iA] ?? 0;
  if ((crit && nA < 0) || hd === "unaware") nA = 0;
  const q: number[] = [];
  if (fisico && (a.hab === "hugepower" || a.hab === "purepower")) q.push(X.m2);
  if (fisico && a.hab === "guts" && a.estado) q.push(X.m15);
  if (fisico && a.hab === "slowstart") q.push(X.m05);
  if (!fisico && a.hab === "solarpower" && clima === "sunnyday") q.push(X.m15);
  if (!fisico && (a.hab === "plus" || a.hab === "minus") && (s.aliadoAta === "plus" || s.aliadoAta === "minus")) q.push(X.m15);
  const apuro: Record<string, Tipo> = { overgrow: "Planta", blaze: "Fuego", torrent: "Agua", swarm: "Bicho" };
  if (apuro[a.hab] === tipo && vidaA <= 1 / 3) q.push(X.m15);
  if (a.hab === "transistor" && tipo === "Eléctrico") q.push(X.m13);
  if (a.hab === "dragonsmaw" && tipo === "Dragón") q.push(X.m15);
  if (a.hab === "firemane" && tipo === "Fuego") q.push(X.m15);
  if (a.hab === "waterbubble" && tipo === "Agua") q.push(X.m2);
  if (hd === "thickfat" && (tipo === "Fuego" || tipo === "Hielo")) q.push(X.m05);
  if ((hd === "heatproof" || hd === "waterbubble") && tipo === "Fuego") q.push(X.m05);
  if (hd === "purifyingsalt" && tipo === "Fantasma") q.push(X.m05);
  if (fisico && a.obj === "choiceband") q.push(X.m15);
  if (!fisico && a.obj === "choicespecs") q.push(X.m15);
  if (a.obj === "lightball" && a.e.id === "pikachu") q.push(X.m2);
  let at = conNivel(estadistica(iA, quien.e.s[iA], quien.sp[iA], quien.nat), nA);
  if (fisico && a.hab === "hustle") at = aplicar(at, X.m15);
  at = Math.max(1, aplicar(at, encadenar(q)));

  // Defensa
  const iD = m.x?.contra === "def" ? DEF : m.x?.contra === "spd" ? SPD : fisico ? DEF : SPD;
  let nD = d.niveles?.[iD] ?? 0;
  if ((crit && nD > 0) || a.hab === "unaware" || m.x?.ign) nD = 0;
  const r: number[] = [];
  if (iD === DEF) {
    if (hd === "furcoat") r.push(X.m2);
    if (hd === "marvelscale" && d.estado) r.push(X.m15);
    if (hd === "grasspelt" && s.terreno === "grassyterrain") r.push(X.m15);
  } else if (d.obj === "assaultvest") r.push(X.m15);
  let df = conNivel(estadistica(iD, d.e.s[iD], d.sp[iD], d.nat), nD);
  if (iD === SPD && s.clima === "sandstorm" && d.e.t.includes("Roca")) df = aplicar(df, X.m15);
  if (iD === DEF && s.clima === "snowscape" && d.e.t.includes("Hielo")) df = aplicar(df, X.m15);
  df = Math.max(1, aplicar(df, encadenar(r)));

  let b = Math.floor(Math.floor((22 * bp * at) / df) / 50) + 2;
  const area = !!s.dobles && !s.unSolo && (m.o === "rivales" || m.o === "todos" || (id === "expandingforce" && s.terreno === "psychicterrain" && sueloA));
  if (area) b = aplicar(b, X.m075);
  else if (a.hab === "parentalbond" && !m.x?.gol && golpe > 1) b = aplicar(b, 1024);
  if (clima === "sunnyday") { if (tipo === "Fuego") b = aplicar(b, X.m15); if (tipo === "Agua") b = aplicar(b, X.m05); }
  if (clima === "raindance") { if (tipo === "Agua") b = aplicar(b, X.m15); if (tipo === "Fuego") b = aplicar(b, X.m05); }
  if (crit) b = Math.floor(b * 1.5);

  const propio = a.e.t.includes(tipo) || a.hab === "protean" || a.hab === "libero";
  const f: number[] = [];
  if (hd === "multiscale" && vidaD === 1) f.push(X.m05);
  if ((hd === "filter" || hd === "solidrock") && ef > 1) f.push(X.m075);
  if (hd === "fluffy" && contacto) f.push(X.m05);
  if (hd === "fluffy" && tipo === "Fuego") f.push(X.m2);
  if (hd === "auraguard" && contacto) f.push(X.m05);
  if (hd === "punkrock" && m.f.includes("sound")) f.push(X.m05);
  if (s.aliadoDef === "friendguard" && a.hab !== "moldbreaker") f.push(X.m075);
  if (a.hab === "sniper" && crit) f.push(X.m15);
  if (!crit && a.hab !== "infiltrator" && !["brickbreak", "psychicfangs", "ragingbull"].includes(id) && (s.velo || (fisico ? s.reflejo : s.pantallaLuz))) f.push(s.dobles ? 2732 : X.m05);
  if (a.obj === "lifeorb") f.push(5324);
  if (a.obj === "expertbelt" && ef > 1) f.push(X.m12);
  if (golpe === 1 && d.obj && RESISTE_OBJETO[d.obj] === tipo && (ef > 1 || tipo === "Normal") && a.hab !== "unnerve") f.push(hd === "ripen" ? 1024 : X.m05);
  const fin = encadenar(f);
  const quemado = fisico && a.estado === "brn" && a.hab !== "guts" && id !== "facade";

  return Array.from({ length: 16 }, (_, k) => {
    let v = Math.floor((b * (85 + k)) / 100);
    if (propio) v = aplicar(v, a.hab === "adaptability" ? X.m2 : X.m15);
    v = Math.floor(v * ef);
    if (quemado) v = aplicar(v, X.m05);
    return Math.max(1, aplicar(v, fin));
  });
}

let FILO: Seis | undefined;
let TIPO_OBJETO: Record<string, Tipo | undefined> = {}, RESISTE_OBJETO: Record<string, Tipo | undefined> = {}, PIEDRAS = new Set<string>();
const esPiedra = (o: string) => PIEDRAS.has(o);
/** Da al cálculo los datos vigentes, incluidos los que edite la administración. */
export function prepararCalculo({ objetos, formas }: Pick<Base, "objetos" | "formas">) {
  FILO = formas.find((f) => f.id === "aegislashblade")?.s;
  const de = (g: string) => Object.fromEntries(Object.entries(objetos).filter(([, o]) => o.g === g).map(([id, o]) => [id, o.t]));
  TIPO_OBJETO = de("tipo");
  RESISTE_OBJETO = de("resiste");
  PIEDRAS = new Set(Object.entries(objetos).filter(([, o]) => o.g === "mega").map(([id]) => id));
}
