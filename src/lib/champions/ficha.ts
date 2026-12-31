import { TIPOS, eficacia, type Tipo } from "@/lib/practica/pokemon";
import { dano, golpesDe, inmunidadDe, velocidad, type Luchador, type Situacion } from "./calculo";
import { ATK, DEF, SPA, SPD, VEL, type Base, type Especie, type Mega, type Movimiento, type Pokemon, type Seis } from "./tipos";

/** Análisis de un Pokémon a partir de sus datos. Todo lo que afirma sale de un cálculo o de una regla escrita aquí. */
export type Razon = { titulo: string; porque: string };
/** Une con «y», o con «e» delante de una palabra que suena a i. */
const conj = (n: string) => (/^(hi|i)(?!e)/i.test(n) ? "e" : "y");
const y = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} ${conj(a.at(-1)!)} ${a.at(-1)}`);
const mejorAtaque = (s: Seis) => Math.max(s[ATK], s[SPA]);

export function defensas(t: Tipo[]) {
  const g: Record<string, Tipo[]> = { "4": [], "2": [], "0.5": [], "0.25": [], "0": [] };
  for (const a of TIPOS) { const x = String(eficacia(a, t)); if (g[x]) g[x].push(a); }
  return g;
}
/** Cómo cambian las habilidades la tabla de tipos. */
export function ajustesDeHabilidad(e: Especie, b: Base): string[] {
  return e.h.flatMap((h) => {
    const n = b.habilidades[h]?.n, t = inmunidadDe(h);
    if (t) return [`Con ${n} es inmune a ${t}.`];
    if (h === "thickfat") return [`Con ${n} recibe la mitad de Fuego y Hielo.`];
    if (h === "heatproof" || h === "waterbubble") return [`Con ${n} recibe la mitad de Fuego.`];
    if (h === "purifyingsalt") return [`Con ${n} recibe la mitad de Fantasma.`];
    if (h === "filter" || h === "solidrock") return [`Con ${n} los ataques muy eficaces le hacen un 25 % menos.`];
    if (h === "fluffy") return [`Con ${n} recibe el doble de Fuego y la mitad de los ataques de contacto.`];
    return [];
  });
}

const PONE: Record<string, string> = {
  drought: "sol", drizzle: "lluvia", sandstream: "tormenta de arena", snowwarning: "nieve", electricsurge: "Campo Eléctrico", grassysurge: "Campo de Hierba", psychicsurge: "Campo Psíquico",
};
const MEJORAS = ["swordsdance", "dragondance", "nastyplot", "calmmind", "bulkup", "quiverdance", "shellsmash", "bellydrum", "shiftgear", "coil", "irondefense", "agility", "rockpolish", "honeclaws", "victorydance", "tidyup", "clangoroussoul", "noretreat", "geomancy", "tailglow", "growth", "workup", "filletaway"];
const tiene = (p: { m: string[] }, ...ids: string[]) => ids.filter((i) => p.m.includes(i));

export function roles(e: Especie, m: string[], b: Base): Razon[] {
  const s = e.s, r: Razon[] = [], nom = (ids: string[]) => y(ids.slice(0, 3).map((i) => b.movimientos[i].n));
  const p = { m }, fisico = s[ATK] >= s[SPA], at = mejorAtaque(s), fuerza = e.h.some((h) => h === "hugepower" || h === "purepower") ? at * 1.6 : at;
  if (fuerza >= 100) r.push({ titulo: fisico ? "Atacante físico" : "Atacante especial", porque: `${fisico ? "Ataque" : "Ataque Especial"} base ${at}${fuerza > at ? ` y ${b.habilidades[e.h.find((h) => h === "hugepower" || h === "purepower")!].n} se lo dobla` : ""}.` });
  if (s[ATK] >= 95 && s[SPA] >= 95 && Math.abs(s[ATK] - s[SPA]) <= 20) r.push({ titulo: "Atacante mixto", porque: `Puede pegar por los dos lados: ${s[ATK]} de Ataque y ${s[SPA]} de Ataque Especial.` });
  if (s[VEL] >= 100 && fuerza >= 90) r.push({ titulo: "Rápido", porque: `Velocidad base ${s[VEL]}: ataca antes que la mayoría.` });
  if (s[VEL] <= 50 && fuerza >= 100) r.push({ titulo: "Atacante para Espacio Raro", porque: `Pega fuerte y su Velocidad base es ${s[VEL]}, así que en Espacio Raro ataca primero.` });
  const mf = s[0] * s[DEF], me = s[0] * s[SPD];
  const muro = fuerza >= 120 ? 11000 : 9000;
  if (mf >= muro) r.push({ titulo: "Muro físico", porque: `Aguanta golpes físicos: ${s[0]} de PS y ${s[DEF]} de Defensa.` });
  if (me >= muro) r.push({ titulo: "Muro especial", porque: `Aguanta golpes especiales: ${s[0]} de PS y ${s[SPD]} de Defensa Especial.` });
  const pone = e.h.find((h) => PONE[h]);
  if (pone) r.push({ titulo: `Pone ${PONE[pone]}`, porque: `${b.habilidades[pone].n} lo activa al entrar.` });
  const vel = tiene(p, "tailwind", "trickroom", "icywind", "electroweb");
  if (vel.length) r.push({ titulo: "Controla la velocidad", porque: `Aprende ${nom(vel)}.` });
  const red = tiene(p, "followme", "ragepowder");
  if (red.length) r.push({ titulo: "Protege a su aliado", porque: `Aprende ${nom(red)} para atraer los ataques.` });
  const frena = tiene(p, "fakeout", "taunt", "encore", "spore", "sleeppowder", "thunderwave", "nuzzle", "disable");
  if (tiene(p, "fakeout").length || frena.length >= 2) r.push({ titulo: "Frena al rival", porque: `Aprende ${nom(frena)}.` });
  if (e.h.includes("intimidate")) r.push({ titulo: "Baja el Ataque rival", porque: `${b.habilidades.intimidate.n} actúa cada vez que entra.` });
  const cura = tiene(p, "healpulse", "lifedew", "pollenpuff", "wish", "floralhealing", "helpinghand", "auroraveil", "reflect", "lightscreen", "wideguard");
  if (cura.length >= 2 && fuerza < 115) r.push({ titulo: "Apoyo", porque: `Aprende ${nom(cura)}.` });
  const mej = tiene(p, ...MEJORAS).filter((i) => { const x = b.movimientos[i].x?.b ?? {}; return fisico ? x.atk || x.spe || i === "bellydrum" : x.spa || x.spe; });
  if (mej.length && fuerza >= 85) r.push({ titulo: "Se potencia", porque: `Aprende ${nom(mej)}.` });
  return r;
}

/** Movimientos que no sirven para medir el daño normal de un Pokémon. */
const RAROS = new Set(["explosion", "selfdestruct", "mistyexplosion", "finalgambit", "focuspunch", "lastresort", "belch", "futuresight", "steelroller", "burnup", "dreameater", "snore", "synchronoise", "poltergeist", "superfang", "suckerpunch", "upperhand", "fakeout", "firstimpression", "fling", "beatup", "spitup", "doubleshock", "hyperspacefury", "naturalgift", "lashout", "avalanche", "payback", "assurance", "stompingtantrum", "temperflare", "eruption", "waterspout", "dragonenergy", "thunderclap", "round", "echoedvoice", "rollout", "iceball", "outrage", "petaldance", "thrash", "ragingfury", "uproar", "aurawheel"]);
export const usable = (id: string, m: Movimiento) => m.c !== "X" && !RAROS.has(id) && !m.x?.ohko && !m.x?.cae && !m.f.includes("recharge") && !m.f.includes("charge") && (m.a === 0 || m.a >= 80);

/** Reparto de referencia para comparar: todo en su mejor ataque y Velocidad. */
export function atacanteTipo(e: Especie, b: Base, hab?: string): Luchador {
  const f = e.s[ATK] * (e.h.includes("hugepower") || e.h.includes("purepower") ? 2 : 1) >= e.s[SPA], lento = e.s[VEL] < 60;
  const nat = b.naturalezas[f ? (lento ? "adamant" : "jolly") : lento ? "modest" : "timid"];
  return { e, hab: hab ?? e.h[0], nat, sp: f ? [2, 32, 0, 0, 0, 32] : [2, 0, 0, 32, 0, 32] };
}
/** Reparto de referencia para recibir golpes: PS al máximo y el resto entre las dos defensas. */
export const resistenteTipo = (e: Especie, b: Base, hab?: string): Luchador => ({ e, hab: hab ?? e.h[0], nat: b.naturalezas.hardy, sp: [32, 0, 17, 0, 17, 0] });

export type Golpe = { id: string; min: number; max: number; pct: number };
/** El ataque que más daño promedio hace contra un objetivo, contando la precisión. */
export function mejorGolpe(a: Luchador, m: string[], d: Luchador, b: Base, s: Situacion = {}): Golpe | null {
  let mejor: (Golpe & { v: number }) | null = null;
  for (const id of m) {
    const mv = b.movimientos[id];
    if (!mv || !usable(id, mv)) continue;
    const r = dano(id, mv, a, d, s);
    if (!r) continue;
    const medio = ((r.min + r.max) / 2 / r.ps) * 100, v = medio * (mv.a ? Math.min(100, mv.a) / 100 : 1) - (mv.x?.yo ? 4 : 0) - (golpesDe(id, mv, a) > 1 ? 2 : 0);
    if (!mejor || v > mejor.v) mejor = { id, min: Math.floor((r.min / r.ps) * 100), max: Math.floor((r.max / r.ps) * 100), pct: medio, v };
  }
  return mejor;
}

export type Rival = { id: string; n: string; t: Tipo[]; h: string; porque: string };
const movsDe = (x: Pokemon | Mega, b: Base) => ("m" in x ? x.m : (b.pokemon.find((p) => p.id === x.de)?.m ?? []));

/** Cruza al Pokémon con todos los demás y devuelve quién lo complica y a quién complica. */
export function enfrentar(e: Especie, m: string[], b: Base): { amenazas: Rival[]; presas: Rival[] } {
  const s: Situacion = { dobles: true }, yo = atacanteTipo(e, b), aguanto = resistenteTipo(e, b), vy = velocidad(yo);
  const filas = [...b.pokemon, ...b.megas].filter((x) => x.id !== e.id && x.usado && !("nfe" in x) && x.id !== "ditto").map((x) => {
    const el = atacanteTipo(x, b), recibe = resistenteTipo(x, b);
    return { x, el, suyo: mejorGolpe(el, movsDe(x, b), aguanto, b, s), mio: mejorGolpe(yo, m, recibe, b, s), ve: velocidad(el) };
  });
  const fuerza = (g: Golpe | null) => Math.min(130, g?.pct ?? 0);
  const texto = (g: Golpe, otro: Golpe | null, primero: boolean, va: number, vb: number) =>
    `Le quita de ${g.min} a ${g.max} % con ${b.movimientos[g.id].n}` +
    (primero ? ` y ataca antes (${va} contra ${vb} de Velocidad)` : "") +
    (otro ? `. A cambio recibe de ${otro.min} a ${otro.max} %.` : ". A cambio no recibe daño directo.");
  // Formas con los mismos tipos y estadísticas (como las dos de Toxtricity) cuentan una sola vez.
  const unico = () => { const v = new Set<string>(); return ({ f }: { f: { x: Especie } }) => { const k = `${f.x.t}|${f.x.s}`; return !v.has(k) && !!v.add(k); }; };
  const amenazas = filas.filter((f) => f.suyo && f.suyo.pct >= 45)
    .map((f) => ({ f, v: fuerza(f.suyo) - fuerza(f.mio) * 0.7 + (f.ve > vy ? 20 : 0) }))
    .sort((a, c) => c.v - a.v).filter(unico()).slice(0, 6)
    .map(({ f }) => ({ id: f.x.id, n: f.x.n, t: f.x.t, h: f.el.hab, porque: texto(f.suyo!, f.mio, f.ve > vy, f.ve, vy) }));
  const presas = filas.filter((f) => f.mio && f.mio.pct >= 45)
    .map((f) => ({ f, v: fuerza(f.mio) - fuerza(f.suyo) * 0.7 + (vy > f.ve ? 20 : 0) }))
    .sort((a, c) => c.v - a.v).filter(unico()).slice(0, 6)
    .map(({ f }) => ({ id: f.x.id, n: f.x.n, t: f.x.t, h: f.el.hab, porque: texto(f.mio!, f.suyo, vy > f.ve, vy, f.ve) }));
  return { amenazas, presas };
}

const APROVECHA: Record<string, { habs: string[]; tipo?: Tipo; movs: string[] }> = {
  drought: { habs: ["chlorophyll", "solarpower", "flowergift", "harvest"], tipo: "Fuego", movs: ["solarbeam", "solarblade", "growth"] },
  drizzle: { habs: ["swiftswim", "raindish", "dryskin", "hydration"], tipo: "Agua", movs: ["thunder", "hurricane", "electroshot"] },
  sandstream: { habs: ["sandrush", "sandforce", "sandveil"], movs: [] },
  snowwarning: { habs: ["slushrush", "snowcloak", "icebody"], movs: ["auroraveil", "blizzard"] },
  electricsurge: { habs: ["surgesurfer"], tipo: "Eléctrico", movs: ["risingvoltage"] },
  grassysurge: { habs: ["grasspelt"], tipo: "Planta", movs: ["grassyglide"] },
  psychicsurge: { habs: [], tipo: "Psíquico", movs: ["expandingforce"] },
};
const ATRAE: Record<string, Tipo> = { lightningrod: "Eléctrico", stormdrain: "Agua" };

/** Una razón por la que dos Pokémon funcionan juntos, con su peso. En individual no cuenta lo que exige estar los dos en el campo. */
export function combinar(p: Pokemon, q: Pokemon, b: Base, dobles = true): { v: number; porque: string }[] {
  const r: { v: number; porque: string }[] = [], H = (h: string) => b.habilidades[h].n, M = (m: string) => b.movimientos[m].n;
  for (const [u, w] of [[p, q], [q, p]] as const) {
    for (const h of u.h) {
      const a = APROVECHA[h];
      if (a) {
        const hw = w.h.find((x) => a.habs.includes(x)), mw = w.m.find((x) => a.movs.includes(x));
        if (hw) r.push({ v: /veil|cloak/.test(hw) ? 3 : 9, porque: `${u.n} pone ${PONE[h]} ${conj(w.n)} ${w.n} lo aprovecha con ${H(hw)}: ${b.habilidades[hw].d.replace(/^Con [^,]+, /, "").replace(/\.$/, "")}.` });
        else if (mw && mejorAtaque(w.s) >= 90) r.push({ v: 6, porque: `${u.n} pone ${PONE[h]} y mejora ${M(mw)} de ${w.n}.` });
        else if (a.tipo && w.t.includes(a.tipo) && mejorAtaque(w.s) >= 105) r.push({ v: 5, porque: `${u.n} pone ${PONE[h]} y potencia los ataques de tipo ${a.tipo} de ${w.n}.` });
      }
      if (!dobles) continue;
      if (ATRAE[h] && eficacia(ATRAE[h], w.t) > 1) r.push({ v: 7, porque: `${H(h)} de ${u.n} atrae los ataques de tipo ${ATRAE[h]} que golpearían fuerte a ${w.n}.` });
      if (h === "commander" && w.id === "dondozo") r.push({ v: 12, porque: `${H(h)} mete a ${u.n} en la boca de Dondozo y le sube 2 niveles todas las características.` });
      if ((h === "friendguard") && w.s[0] * Math.min(w.s[DEF], w.s[SPD]) < 6000) r.push({ v: 4, porque: `${H(h)} de ${u.n} reduce un 25 % el daño que recibe ${w.n}, que es frágil.` });
    }
    const red = u.m.find((x) => x === "followme" || x === "ragepowder"), mej = w.m.find((x) => MEJORAS.slice(0, 9).includes(x));
    if (dobles && red && mej && mejorAtaque(w.s) >= 100) r.push({ v: 6, porque: `${M(red)} de ${u.n} le da a ${w.n} un turno para usar ${M(mej)}.` });
    if (u.m.includes("trickroom") && w.s[VEL] <= 50 && mejorAtaque(w.s) >= 105) r.push({ v: 6, porque: `${M("trickroom")} de ${u.n} hace que ${w.n}, con ${w.s[VEL]} de Velocidad base, ataque primero.` });
    if (u.m.includes("tailwind") && w.s[VEL] >= 60 && w.s[VEL] <= 105 && mejorAtaque(w.s) >= 115) r.push({ v: 4, porque: `${M("tailwind")} de ${u.n} dobla la Velocidad de ${w.n}, que pega fuerte.` });
    if (dobles && u.m.includes("earthquake") && u.t.includes("Tierra") && u.s[ATK] >= 100 && (w.t.includes("Volador") || w.h.every((h) => h === "levitate"))) r.push({ v: 5, porque: `${u.n} puede usar ${M("earthquake")} sin dañar a ${w.n}.` });
  }
  const deb = (x: Pokemon) => TIPOS.filter((t) => eficacia(t, x.t) > 1);
  const dp = deb(p), dq = deb(q), cubre = dp.filter((t) => eficacia(t, q.t) < 1), vuelta = dq.filter((t) => eficacia(t, p.t) < 1), comun = dp.filter((t) => dq.includes(t));
  if (cubre.length >= 2 && !comun.length) r.push({ v: Math.min(6, cubre.length * 1.3 + vuelta.length * 0.7), porque: `${q.n} resiste ${y(cubre)}, que dañan a ${p.n}${vuelta.length ? `, ${conj(p.n)} ${p.n} resiste ${y(vuelta)} a cambio` : ""}.` });
  if (comun.length >= 2) r.push({ v: -3 * comun.length, porque: "" });
  return r;
}

export function sinergias(p: Pokemon, b: Base): Rival[] {
  return b.pokemon.filter((q) => q.id !== p.id && q.num !== p.num && !q.nfe).map((q) => {
    const r = combinar(p, q, b), pos = r.filter((x) => x.v > 0).sort((a, c) => c.v - a.v);
    return { q, v: r.reduce((x, z) => x + z.v, 0) + (q.usado ? 1.5 : 0), porque: [...new Set(pos.slice(0, 2).map((x) => x.porque))].join(" ") };
  }).filter((x) => x.porque).sort((a, c) => c.v - a.v).slice(0, 6).map(({ q, porque }) => ({ id: q.id, n: q.n, t: q.t, h: q.h[0], porque }));
}

/** Objetos que le sirven, con el dato del Pokémon que lo justifica. */
export function objetosUtiles(p: Pokemon, b: Base): (Razon & { id: string })[] {
  const s = p.s, fis = s[ATK] >= s[SPA], at = mejorAtaque(s), r: [number, string, string][] = [];
  const ataques = p.m.filter((i) => usable(i, b.movimientos[i]) && (b.movimientos[i].c === (fis ? "F" : "E")));
  const cobertura = new Set(ataques.map((i) => b.movimientos[i].t)).size, bulto = s[0] * Math.min(s[DEF], s[SPD]);
  for (const g of b.megas.filter((g) => g.de === p.id)) r.push([10, g.piedra, `Megaevoluciona a ${g.n}: ${["PS", "Ataque", "Defensa", "Ataque Especial", "Defensa Especial", "Velocidad"].flatMap((n, i) => (g.s[i] !== s[i] ? [`${n} ${g.s[i] > s[i] ? "+" : ""}${g.s[i] - s[i]}`] : [])).join(", ")}.`]);
  const x4 = defensas(p.t)["4"][0];
  const baya = x4 && Object.keys(b.objetos).find((o) => b.objetos[o].g === "resiste" && b.objetos[o].t === x4);
  if (baya) r.push([8, baya, `Es cuatro veces débil a ${x4} y así aguanta un golpe de ese tipo.`]);
  if (at >= 105 && s[VEL] >= 65 && s[VEL] <= 102) r.push([7, "choicescarf", `Pega fuerte (${at}) pero su Velocidad base es ${s[VEL]}; con ella supera a rivales más rápidos.`]);
  if (at >= 100 && cobertura >= 4) r.push([6.5, "lifeorb", `Tiene ataques de ${cobertura} tipos y ${at} de base, así que saca provecho a cada golpe.`]);
  if (at >= 110 && s[VEL] >= 80) r.push([5.5, fis ? "choiceband" : "choicespecs", `Con ${at} de base, busca derrotar de un golpe.`]);
  if (bulto < 6200) r.push([6.8, "focussash", `Aguanta poco (${s[0]} de PS, ${s[DEF]} de Defensa y ${s[SPD]} de Defensa Especial) y así sobrevive a un golpe.`]);
  if (at >= 95 && s[0] * s[SPD] >= 7000 && cobertura >= 4) r.push([6, "assaultvest", `Ya aguanta golpes especiales y tiene ${cobertura} tipos de ataque para no necesitar movimientos de estado.`]);
  if (bulto >= 7000) r.push([5.8, "sitrusberry", `Aguanta varios golpes, así que llega a usarla.`], [5.6, "leftovers", "Permanece varios turnos en el campo y recupera PS en cada uno."]);
  if (s[0] * s[DEF] >= 9500 && at < 110) r.push([5, "rockyhelmet", "Recibe golpes físicos sin caer y castiga a quien lo toca."]);
  if (tiene(p, "reflect", "lightscreen", "auroraveil").length >= 2) r.push([5.2, "lightclay", "Aprende pantallas y con ella duran 8 turnos."]);
  const roca: Record<string, string> = { drought: "heatrock", drizzle: "damprock", sandstream: "smoothrock", snowwarning: "icyrock", electricsurge: "terrainextender", grassysurge: "terrainextender", psychicsurge: "terrainextender" };
  const pone = p.h.find((h) => roca[h]);
  if (pone && ["terrainextender"].includes(roca[pone])) r.push([5.4, roca[pone], `${PONE[pone]} dura 8 turnos en lugar de 5.`]);
  const stab = p.t.map((t) => ({ t, n: ataques.filter((i) => b.movimientos[i].t === t).length })).sort((a, c) => c.n - a.n)[0];
  const deTipo = stab?.n && Object.keys(b.objetos).find((o) => b.objetos[o].g === "tipo" && b.objetos[o].t === stab.t);
  if (deTipo && at >= 90) r.push([4.5, deTipo, `Potencia sus ataques de tipo ${stab.t} sin costarle PS.`]);
  if (p.h.includes("unburden")) r.push([7.5, "whiteherb", `Al gastarla activa ${b.habilidades.unburden.n} y dobla su Velocidad.`]);
  if (p.id === "pikachu") r.push([12, "lightball", "Dobla sus dos ataques; solo funciona con él."]);
  if (p.h.includes("guts")) r.push([7.5, "flameorb", `La quemadura activa ${b.habilidades.guts.n}.`]);
  if (p.h.includes("poisonheal") || p.h.includes("toxicboost")) r.push([8, "toxicorb", `El veneno activa ${b.habilidades[p.h.includes("poisonheal") ? "poisonheal" : "toxicboost"].n}.`]);
  return r.filter(([, id]) => b.objetos[id]).sort((a, c) => c[0] - a[0]).slice(0, 7).map(([, id, porque]) => ({ id, titulo: b.objetos[id].n, porque }));
}

export function naturalezasUtiles(e: Especie, b: Base): Razon[] {
  const s = e.s, fis = s[ATK] >= s[SPA], at = mejorAtaque(s), N = (id: string) => b.naturalezas[id].n;
  const r: Razon[] = [];
  if (at >= 85) {
    if (s[VEL] >= 60) r.push({ titulo: N(fis ? "jolly" : "timid"), porque: `Sube la Velocidad y baja ${fis ? "el Ataque Especial" : "el Ataque"}, que no usa. Pasa de ${s[VEL] + 52} a ${Math.floor((s[VEL] + 52) * 1.1)} con 32 puntos.` });
    r.push({ titulo: N(fis ? "adamant" : "modest"), porque: `Sube ${fis ? "el Ataque" : "el Ataque Especial"} de ${at + 52} a ${Math.floor((at + 52) * 1.1)} con 32 puntos.` });
    if (s[VEL] <= 50) r.push({ titulo: N(fis ? "brave" : "quiet"), porque: "Pega más y baja la Velocidad, ideal para Espacio Raro." });
  }
  if (at < 95 || s[0] * Math.max(s[DEF], s[SPD]) >= 9000) {
    const def = s[DEF] <= s[SPD];
    r.push({ titulo: N(def ? (fis ? "impish" : "bold") : fis ? "careful" : "calm"), porque: `Refuerza ${def ? "la Defensa" : "la Defensa Especial"} para aguantar más golpes.` });
  }
  return r;
}
