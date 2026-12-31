import type { Tipo } from "@/lib/practica/pokemon";
import { bloqueo, dano, estadistica, tipoReal, type Clima, type Dano, type Luchador, type Situacion, type Terreno } from "./calculo";
import { usable } from "./ficha";
import { ATK, DEF, SPA, SPD, type Base, type Cambios, type Especie, type Movimiento, type Pokemon, type Seis } from "./tipos";

/** Repartos listos para no tener que tocar números. */
export const REPARTOS: Record<string, { n: string; nat: string; sp: Seis }> = {
  fis: { n: "Ataque al máximo", nat: "adamant", sp: [2, 32, 0, 0, 0, 32] },
  esp: { n: "Ataque Especial al máximo", nat: "modest", sp: [2, 0, 0, 32, 0, 32] },
  bulto: { n: "Aguante repartido", nat: "hardy", sp: [32, 0, 17, 0, 17, 0] },
  muroF: { n: "Aguanta golpes físicos", nat: "impish", sp: [32, 0, 32, 0, 2, 0] },
  muroE: { n: "Aguanta golpes especiales", nat: "careful", sp: [32, 0, 2, 0, 32, 0] },
  nada: { n: "Sin entrenar", nat: "hardy", sp: [0, 0, 0, 0, 0, 0] },
};
/** Un lado de la calculadora. `forma` es la mega o la forma de combate. */
export type Lado = { id: string; forma: string; hab: string; obj: string; nat: string; sp: Seis; vida: number };

const siempre = (b: Base, id: string) => b.pokemon.find((p) => p.id === id)!;
export const formasDe = (id: string, b: Base) => [
  ...b.megas.filter((m) => m.de === id).map((m) => ({ ...m, mega: true as const })),
  ...b.formas.filter((f) => f.de === id && f.id !== "aegislashblade").map((f) => ({ ...f, kg: siempre(b, id).kg, mega: false as const, piedra: "" })),
];
export function especieDe(l: Pick<Lado, "id" | "forma">, b: Base): Especie { return formasDe(l.id, b).find((f) => f.id === l.forma) ?? siempre(b, l.id); }

export function ladoNuevo(p: Pokemon, ataca: boolean): Lado {
  const fis = p.s[ATK] * (p.h.some((h) => h === "hugepower" || h === "purepower") ? 2 : 1) >= p.s[SPA];
  const r = REPARTOS[ataca ? (fis ? "fis" : "esp") : "bulto"];
  return { id: p.id, forma: "", hab: p.h[0], obj: "", nat: r.nat, sp: r.sp, vida: 100 };
}
export function conForma(l: Lado, forma: string, b: Base): Lado {
  const f = formasDe(l.id, b).find((x) => x.id === forma), antes = formasDe(l.id, b).find((x) => x.id === l.forma), p = siempre(b, l.id);
  return { ...l, forma: f?.id ?? "", hab: f?.h[0] ?? (p.h.includes(l.hab) ? l.hab : p.h[0]), obj: f?.mega ? f.piedra : antes?.mega ? "" : l.obj };
}
export const repartoDe = (l: Lado) => Object.keys(REPARTOS).find((k) => REPARTOS[k].nat === l.nat && REPARTOS[k].sp.every((v, i) => v === l.sp[i])) ?? "";
const luchador = (l: Lado, b: Base): Luchador => ({ e: especieDe(l, b), hab: l.hab, obj: l.obj || undefined, nat: b.naturalezas[l.nat], sp: l.sp, vida: l.vida / 100 });

export type Escena = { a: Luchador; d: Luchador; s: Situacion };
export const escena = (a: Lado, d: Lado, dobles: boolean, b: Base): Escena => ({ a: luchador(a, b), d: luchador(d, b), s: { dobles } });

const y = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} y ${a.at(-1)}`);
const SIN_CUENTA = new Set(["counter", "mirrorcoat", "metalburst", "comeuppance", "endeavor", "beatup", "fling", "spitup"]);

export type Golpeo = { min: number; max: number; pmin: number; pmax: number; ps: number; ef: number; tipo: Tipo; golpes: number; texto: string; mata: 0 | 1 | 2; notas: string[] };
const uno = (n: number, ps: number) => Math.floor((n * 1000) / ps) / 10;
const prob = (p: number) => (p < 0.01 ? "menos de 1 %" : p > 0.99 ? "más de 99 %" : `${Math.round(p * 100)} %`);
const FIRME = new Set(["clearbody", "whitesmoke", "fullmetalbody"]);
const LETRA = { atk: ATK, def: DEF, spa: SPA, spd: SPD } as const;

function mover(l: Luchador, c: Cambios | undefined, ajeno: boolean): Luchador {
  if (!c || (ajeno && FIRME.has(l.hab))) return l;
  const niveles = { ...l.niveles };
  for (const k of ["atk", "def", "spa", "spd"] as const) if (c[k]) niveles[LETRA[k]] = Math.max(-6, Math.min(6, (niveles[LETRA[k]] ?? 0) + c[k]! * (l.hab === "contrary" ? -1 : 1)));
  return { ...l, niveles };
}

/** Daño del golpe y cuántos hacen falta para derrotarlo. */
export function golpear(id: string, { a, d, s }: Escena, b: Base): Golpeo | { motivo: string } {
  const m = b.movimientos[id];
  if (m.c === "X") return { motivo: "No hace daño directo." };
  if (SIN_CUENTA.has(id)) return { motivo: `Su daño depende de lo que pase en el combate. ${m.d}` };
  const que = bloqueo(id, m, a, d, s), r = que ? null : dano(id, m, a, d, s);
  if (!r) return { motivo: que === "tipo" ? `No le afecta: ${d.e.n} es inmune a ${tipoReal(id, m, a, s)}.` : que === "objeto" ? `No le afecta mientras lleve ${b.objetos[d.obj!].n}.` : que === "campo" ? "El Campo Psíquico bloquea los ataques con prioridad." : `No le afecta por la habilidad ${b.habilidades[d.hab]?.n ?? ""}.` };

  const quedan = Math.max(1, Math.floor(r.ps * (d.vida ?? 1))), notas: string[] = [], rompe = a.hab === "moldbreaker";
  const base = { min: r.min, max: r.max, pmin: uno(r.min, r.ps), pmax: uno(r.max, r.ps), ps: r.ps, ef: r.ef, tipo: r.tipo, golpes: r.golpes, notas };
  if (r.golpes > 1) notas.push(`Suma ${r.golpes} golpes.`);
  if (m.a && m.a < 100) notas.push(`Acierta ${m.a} % de las veces.`);
  if (s.dobles && !s.unSolo && (m.o === "rivales" || m.o === "todos")) notas.push(m.o === "todos" ? "En dobles golpea a los dos rivales y también a tu aliado, con un 25 % menos de fuerza." : "En dobles golpea a los dos rivales, con un 25 % menos de fuerza.");
  if (d.hab === "disguise" && d.e.id === "mimikyu" && !rompe) notas.push("Disfraz anula el primer golpe que reciba. Este cálculo es para después.");
  if (id === "superfang") return { ...base, texto: "Quita la mitad de la vida que le quede, así que no lo derrota solo.", mata: 0 };
  if (m.x?.ohko) return { ...base, texto: r.max ? "Si acierta, lo derrota de un golpe." : `${b.habilidades.sturdy.n} lo protege.`, mata: r.max ? 1 : 0 };

  // Cada golpe siguiente usa lo que cambió con el anterior: niveles, bayas gastadas y vida.
  const aguanta = (d.vida ?? 1) === 1 && r.golpes === 1 && ((d.hab === "sturdy" && !rompe) || d.obj === "focussash");
  let na = a, nd = d, suma = new Map<number, number>([[0, 1]]);
  const max = m.x?.cae ? 1 : 4;
  for (let n = 1; n <= max; n++) {
    const g = n === 1 ? r : (dano(id, m, na, nd, s) as Dano | null);
    if (!g) break;
    const sig = new Map<number, number>();
    for (const [v, p] of suma) for (const t of g.tiradas) { let x = Math.min(quedan, v + t); if (n === 1 && aguanta) x = Math.min(quedan - 1, x); sig.set(x, (sig.get(x) ?? 0) + p / 16); }
    suma = sig;
    if (n === 1 && aguanta && r.max >= quedan) notas.push(`${d.obj === "focussash" ? b.objetos.focussash.n : b.habilidades.sturdy.n} lo deja con 1 PS si estaba con toda la vida.`);
    const p = suma.get(quedan) ?? 0, golpes = n === 1 ? "de un golpe" : `en ${n} golpes`;
    if (p > 0) return { ...base, texto: p > 0.99999 ? `Lo derrota ${golpes}` : `Puede derrotarlo ${golpes} (${prob(p)})`, mata: n === 1 ? (p > 0.99999 ? 1 : 2) : 0 };
    const sec = a.hab === "sheerforce" ? [] : (m.x?.sec ?? []).filter((q) => q.c === 100);
    na = mover(na, m.x?.yo, false);
    for (const q of sec) { na = mover(na, q.yo, false); nd = mover(nd, q.b, true); }
    if (na.obj === "normalgem" && r.tipo === "Normal") na = { ...na, obj: undefined };
    const o = nd.obj ? b.objetos[nd.obj] : undefined;
    if ((o?.g === "resiste" && o.t === r.tipo) || (id === "knockoff" && o && o.g !== "mega")) nd = { ...nd, obj: undefined };
    nd = { ...nd, vida: Math.min(nd.vida ?? 1, 0.99) };
  }
  return { ...base, texto: m.x?.cae ? "No alcanza a derrotarlo, y solo puede usarlo una vez" : "Necesita más de 4 golpes", mata: 0 };
}

export type Ataque = { id: string; m: Movimiento; g: Golpeo | { motivo: string } };
/** Todos los ataques, del que más daño hace al que menos. Los poco prácticos van después. */
export function ataques(l: Lado, e: Escena, b: Base): Ataque[] {
  const v = (x: Ataque) => ("motivo" in x.g ? -1 : x.g.pmin + x.g.pmax + (usable(x.id, x.m) ? 10000 : 0));
  return siempre(b, l.id).m.filter((id) => b.movimientos[id].c !== "X").map((id) => ({ id, m: b.movimientos[id], g: golpear(id, e, b) })).sort((p, q) => v(q) - v(p));
}

/** Algo del combate que cambia el daño. Los del mismo grupo no se pueden usar a la vez. */
export type Factor = { id: string; grupo: string; n: string; porque: string; aplicar: (e: Escena) => Escena };
export type Potencial = Factor & { g: Golpeo; cambio: number };

/** Quién puede aportarlo, con los más usados primero. */
function quienes(b: Base, pred: (p: Pokemon) => boolean, megas: (h: string[]) => boolean = () => false) {
  const l = [...b.pokemon.filter(pred), ...b.megas.filter((g) => megas(g.h))].sort((p, q) => (q.usado ?? 0) - (p.usado ?? 0)).map((p) => p.n);
  return l.length > 4 ? `${l.slice(0, 4).join(", ")} y ${l.length - 4} más` : y(l);
}

export function factores(id: string, la: Lado, ld: Lado, e: Escena, b: Base): Factor[] {
  const m = b.movimientos[id], f: Factor[] = [], pa = siempre(b, la.id), pd = siempre(b, ld.id), fis = m.c === "F";
  const iA = m.x?.con === "def" ? DEF : fis ? ATK : SPA, iD = m.x?.contra === "def" ? DEF : m.x?.contra === "spd" ? SPD : fis ? DEF : SPD;
  const nA = ["", "Ataque", "Defensa", "Ataque Especial", "Defensa Especial"], kA = (["", "atk", "def", "spa", "spd"] as const)[iA] as keyof typeof LETRA, kD = (["", "atk", "def", "spa", "spd"] as const)[iD] as keyof typeof LETRA;
  const A = (x: Partial<Luchador>) => (z: Escena): Escena => ({ ...z, a: { ...z.a, ...x } }), D = (x: Partial<Luchador>) => (z: Escena): Escena => ({ ...z, d: { ...z.d, ...x } }), S = (x: Situacion) => (z: Escena): Escena => ({ ...z, s: { ...z.s, ...x } });
  const nivel = (q: "a" | "d", i: number, n: number) => (z: Escena): Escena => ({ ...z, [q]: { ...z[q], niveles: { ...z[q].niveles, [i]: n } } });
  const pone = (id: string, grupo: string, n: string, porque: string, aplicar: Factor["aplicar"]) => f.push({ id, grupo, n, porque, aplicar });
  const mv = (x: string) => b.movimientos[x]?.n ?? x, dobles = !!e.s.dobles;
  const con = (movs: string[], habs: string[] = []) => quienes(b, (p) => p.m.some((x) => movs.includes(x)) || p.h.some((h) => habs.includes(h)), (h) => h.some((x) => habs.includes(x)));
  const solo = (h: string) => con([], [h]);

  // Objetos y habilidades de quien ataca
  if (!formasDe(la.id, b).find((x) => x.id === la.forma)?.mega) {
    for (const [o, x] of Object.entries(b.objetos)) if (x.g !== "mega" && x.g !== "resiste" && o !== la.obj) pone(`o-${o}`, "objA", `Con ${x.n}`, x.d, A({ obj: o }));
    for (const h of pa.h) if (h !== la.hab && !la.forma) pone(`h-${h}`, "habA", `Con ${b.habilidades[h].n}`, b.habilidades[h].d, A({ hab: h }));
  }
  // Clima y campo
  const climas: [Clima, string, string, string][] = [["sunnyday", "Con sol", "drought", "sunnyday"], ["raindance", "Con lluvia", "drizzle", "raindance"], ["sandstorm", "Con tormenta de arena", "sandstream", "sandstorm"], ["snowscape", "Con nieve", "snowwarning", "snowscape"]];
  for (const [c, n, h, x] of climas) { const q = solo(h); pone(`c-${c}`, "clima", n, `${la.hab === h ? `${e.a.e.n} lo pone él mismo al entrar. ` : ""}${q ? `Lo ponen al entrar ${q}.` : ""}${b.movimientos[x] ? ` También sirve ${mv(x)}.` : ""}`.trim(), S({ clima: c })); }
  const campos: [Terreno, string, string][] = [["electricterrain", "Con Campo Eléctrico", "electricsurge"], ["grassyterrain", "Con Campo de Hierba", "grassysurge"], ["psychicterrain", "Con Campo Psíquico", "psychicsurge"], ["mistyterrain", "Con Campo de Niebla", "mistysurge"]];
  for (const [c, n, h] of campos) { const q = solo(h); if (q || b.movimientos[c]) pone(`t-${c}`, "campo", n, la.hab === h ? `${e.a.e.n} lo pone él mismo al entrar.` : q ? `Lo ponen al entrar ${q}.` : `Se pone con ${mv(c)}.`, S({ terreno: c })); }
  // Compañeros
  if (dobles) {
    pone("ayuda", "ayuda", `Tu aliado usa ${mv("helpinghand")}`, `Pueden usarlo ${con(["helpinghand"])}.`, S({ ayuda: true }));
    for (const h of ["steelyspirit", "fairyaura", "plus", "minus"]) { const q = solo(h); if (q) pone(`al-${h}`, "aliadoA", `Tu aliado tiene ${b.habilidades[h].n}`, `La tienen ${q}.`, S({ aliadoAta: h })); }
    if (m.o === "rivales" || m.o === "todos") pone("solo", "solo", "Queda un solo objetivo en el campo", "Al no repartirse, el golpe sale con toda su fuerza.", S({ unSolo: true }));
  }
  // Cambios de nivel: propios y del aliado, y los que baja el rival
  const sube = (x: Movimiento, n: number) => x.c === "X" && x.x?.b?.[kA] === n;
  for (const n of [1, 2]) {
    const mios = pa.m.filter((x) => b.movimientos[x].o === "usuario" && sube(b.movimientos[x], n)).map(mv);
    const suyos = dobles ? Object.keys(b.movimientos).filter((x) => ["aliado", "equipo"].includes(b.movimientos[x].o) || x === "decorate").filter((x) => sube(b.movimientos[x], n)) : [];
    const q = suyos.length ? con(suyos) : "";
    if (mios.length || q) pone(`na${n}`, "nivelA", `Con ${nA[iA]} +${n}`, [mios.length && `Él mismo lo consigue con ${y(mios)}.`, q && `Un aliado se lo da con ${y(suyos.map(mv))}: ${q}.`].filter(Boolean).join(" "), nivel("a", iA, n));
    const bajan = Object.keys(b.movimientos).filter((x) => { const z = b.movimientos[x]; return x !== id && (z.o === "uno" || z.o === "rivales") && ((z.c === "X" && z.x?.b?.[kD] === -n) || z.x?.sec?.some((k) => k.c === 100 && k.b?.[kD] === -n)); });
    const qd = bajan.length ? con(bajan) : "";
    if (qd && !FIRME.has(ld.hab)) pone(`nd${n}`, "nivelD", `Si antes le bajan ${n} ${n === 1 ? "nivel" : "niveles"} de ${nA[iD]}`, `Se hace con ${y(bajan.slice(0, 3).map(mv))}. Pueden: ${qd}.`, nivel("d", iD, (ld.hab === "contrary" ? 1 : -1) * n));
  }
  if (fis && iA === ATK && !["clearbody", "whitesmoke", "hypercutter", "innerfocus", "oblivious", "owntempo", "scrappy", "guarddog"].includes(la.hab)) {
    const n = la.hab === "defiant" || la.hab === "contrary" ? 1 : -1;
    pone("intimida", "nivelA", `Si recibe ${b.habilidades.intimidate.n}`, `${n > 0 ? `${b.habilidades[la.hab].n} le da la vuelta. ` : ""}La tienen ${solo("intimidate")}.`, nivel("a", ATK, n));
  }
  for (const i of [1, 2]) {
    const mios = pd.m.filter((x) => { const z = b.movimientos[x]; return z.c === "X" && z.o === "usuario" && z.x?.b?.[kD] === i; }).map(mv);
    if (mios.length) pone(`nr${i}`, "nivelD", `Si el rival se sube ${i} ${i === 1 ? "nivel" : "niveles"} de ${nA[iD]}`, `Lo consigue con ${y(mios)}.`, nivel("d", iD, i));
  }
  // Estado y momento del combate
  pone("critico", "critico", "Si sale golpe crítico", "Pega 1,5 veces más e ignora las defensas que se haya subido el rival.", S({ critico: true }));
  pone("quemado", "estadoA", `Si ${e.a.e.n} está quemado`, "La quemadura reduce a la mitad el daño físico, salvo que una habilidad o el ataque lo eviten.", A({ estado: "brn" }));
  pone("venenoA", "estadoA", `Si ${e.a.e.n} está envenenado`, "Hay habilidades y ataques que sacan provecho de eso.", A({ estado: "tox" }));
  pone("venenoD", "estadoD", "Si el rival está envenenado", "Este ataque pega más contra un rival con ese estado.", D({ estado: "tox" }));
  pone("quemadoD", "estadoD", "Si el rival está quemado", "Este ataque pega más contra un rival con ese estado.", D({ estado: "brn" }));
  pone("apuro", "vidaA", `Si a ${e.a.e.n} le queda poca vida`, "Con un tercio de sus PS o menos cambia la fuerza de este ataque.", A({ vida: 1 / 3 }));
  pone("ultimo", "ultimo", "Si ataca después del rival", "Actuar al final cambia la fuerza de este golpe.", S({ ultimo: true }));
  for (const n of [1, 3]) pone(`caidos${n}`, "caidos", n === 1 ? "Con 1 aliado derrotado" : "Con 3 aliados derrotados", "Pega más fuerte cuantos más aliados hayan caído.", A({ caidos: n }));
  if (b.movimientos.gravity) pone("gravedad", "gravedad", `Con ${mv("gravity")}`, "Todos tocan el suelo.", S({ gravedad: true }));
  // Lo que protege a quien recibe
  if (!formasDe(ld.id, b).find((x) => x.id === ld.forma)?.mega) {
    for (const [o, x] of Object.entries(b.objetos)) if ((x.g === "resiste" || o === "assaultvest") && o !== ld.obj) pone(`p-${o}`, "objD", `Si el rival lleva ${x.n}`, x.d, D({ obj: o }));
    for (const h of pd.h) if (h !== ld.hab && !ld.forma) pone(`g-${h}`, "habD", `Si el rival tiene ${b.habilidades[h].n}`, b.habilidades[h].d, D({ hab: h }));
  }
  pone("pantalla", "pantalla", `Si el rival puso ${mv(fis ? "reflect" : "lightscreen")}`, `Pueden usarlo ${con([fis ? "reflect" : "lightscreen"])}.`, S(fis ? { reflejo: true } : { pantallaLuz: true }));
  if (dobles) { const q = solo("friendguard"); if (q) pone("compi", "aliadoD", `Si su aliado tiene ${b.habilidades.friendguard.n}`, `La tienen ${q}.`, S({ aliadoDef: "friendguard" })); }
  return f;
}

export const conFactores = (e: Escena, l: Factor[], activos: string[]) => l.filter((f) => activos.includes(f.id)).reduce((x, f) => f.aplicar(x), e);

/** Lo que de verdad cambia el daño de este ataque, uno por uno, y cuánto. */
export function potenciales(id: string, e: Escena, l: Factor[], b: Base): { suben: Potencial[]; bajan: (Factor & { g: Golpeo | { motivo: string }; cambio: number })[] } {
  const base = golpear(id, e, b), medio = (g: Golpeo) => (g.min + g.max) / 2, suben: Potencial[] = [], bajan: (Factor & { g: Golpeo | { motivo: string }; cambio: number })[] = [];
  for (const f of l) {
    const g = golpear(id, f.aplicar(e), b);
    if ("motivo" in base) { if (!("motivo" in g)) suben.push({ ...f, g, cambio: Infinity }); continue; }
    if ("motivo" in g) { bajan.push({ ...f, g, cambio: -100 }); continue; }
    const c = Math.round((medio(g) / medio(base) - 1) * 100);
    if (c >= 3) suben.push({ ...f, g, cambio: c }); else if (c <= -3) bajan.push({ ...f, g, cambio: c });
  }
  // De los objetos solo interesan los tres que más suman.
  const objetos = suben.filter((f) => f.grupo === "objA").sort((p, q) => q.cambio - p.cambio).slice(0, 3);
  return { suben: suben.filter((f) => f.grupo !== "objA" || objetos.includes(f)).sort((p, q) => q.cambio - p.cambio), bajan: bajan.sort((p, q) => p.cambio - q.cambio) };
}

export const vidaTotal = (l: Lado, b: Base) => estadistica(0, especieDe(l, b).s[0], l.sp[0], b.naturalezas[l.nat]);
