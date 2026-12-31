import { TIPOS, eficacia, type Tipo } from "@/lib/practica/pokemon";
import { PUNTOS_MAX, PUNTOS_TOTAL, inmunidadDe } from "./calculo";
import { combinar, naturalezasUtiles, objetosUtiles, usable } from "./ficha";
import { ATK, SPA, VEL, ESTADISTICAS, type Base, type Mega, type Movimiento, type Pokemon, type Seis } from "./tipos";

export type Formato = "dobles" | "individual";
export const LLEVAS: Record<Formato, number> = { dobles: 4, individual: 3 };

/** Un Pokémon del equipo tal como lo configura el jugador. */
export type Pieza = { id: string; hab: string; nat: string; obj: string; mov: string[]; sp: Seis; rol?: string };
export type Equipo = { id: string | null; name: string; format: Formato; shared: boolean; data: Pieza[] };

export const FUNCIONES = ["Atacante físico", "Atacante especial", "Atacante mixto", "Muro físico", "Muro especial", "Apoyo", "Controla la velocidad", "Frena al rival", "Protege a su aliado", "Pone clima o campo", "Remata"];

export const nueva = (p: Pokemon): Pieza => ({ id: p.id, hab: p.h[0], nat: "hardy", obj: "", mov: [], sp: [0, 0, 0, 0, 0, 0] });

/** Descarta lo que no existe o no puede llevar ese Pokémon. */
export function limpiarEquipo(v: unknown, b: Base): Pieza[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 6).flatMap((x: Partial<Pieza> | null) => {
    const p = x && b.pokemon.find((q) => q.id === x.id);
    if (!p) return [];
    const hay = (o: object, k: unknown): k is string => typeof k === "string" && Object.hasOwn(o, k);
    const mov = Array.isArray(x.mov) ? [...new Set(x.mov)].filter((m) => p.m.includes(m)).slice(0, 4) : [];
    const bien = Array.isArray(x.sp) && x.sp.length === 6 && x.sp.every((n) => Number.isInteger(n) && n >= 0 && n <= PUNTOS_MAX) && x.sp.reduce((a, c) => a + c, 0) <= PUNTOS_TOTAL;
    return [{
      id: p.id, hab: p.h.includes(x.hab as string) ? x.hab! : p.h[0], nat: hay(b.naturalezas, x.nat) ? x.nat : "hardy", obj: hay(b.objetos, x.obj) ? x.obj : "",
      mov, sp: bien ? (x.sp as Seis) : [0, 0, 0, 0, 0, 0], ...(FUNCIONES.includes(x.rol as string) && { rol: x.rol }),
    }];
  });
}

/** La megaevolución que consigue con el objeto que lleva. */
export const megaDe = (z: Pieza, b: Base): Mega | undefined => b.megas.find((m) => m.de === z.id && m.piedra === z.obj);

/** El Pokémon con solo lo que lleva puesto: su habilidad, sus movimientos y su mega. */
export function armado(z: Pieza, b: Base): Pokemon {
  const p = b.pokemon.find((q) => q.id === z.id)!, g = megaDe(z, b);
  return { ...p, ...(g && { s: g.s, t: g.t }), h: [...new Set([z.hab, ...(g?.h ?? [])])], m: z.mov };
}

export type Aviso = { grave?: true; texto: string };
const y = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} y ${a.at(-1)}`);

const ELECCION = ["choiceband", "choicescarf", "choicespecs"];
/** Objetos que no hacen nada sin uno de estos movimientos. */
const NECESITA: Record<string, string[]> = {
  damprock: ["raindance"], heatrock: ["sunnyday"], icyrock: ["snowscape", "chillyreception"], smoothrock: ["sandstorm"], lightclay: ["reflect", "lightscreen", "auroraveil"],
};
const PIEDRA_CON: Record<string, string> = { damprock: "drizzle", heatrock: "drought", icyrock: "snowwarning", smoothrock: "sandstream" };

/** Lo que falla en la configuración de un Pokémon. */
export function revisarPieza(z: Pieza, b: Base): Aviso[] {
  const r: Aviso[] = [], p = armado(z, b), o = b.objetos[z.obj], nat = b.naturalezas[z.nat], g = megaDe(z, b);
  const mv = z.mov.map((id) => ({ id, ...b.movimientos[id] })), estado = mv.filter((m) => m.c === "X" && m.id !== "protect");
  const gastados = z.sp.reduce((a, c) => a + c, 0);
  const usa = (c: "F" | "E") => mv.some((m) => m.c === c && !(m.x?.con === "def") && m.id !== "foulplay");
  if (mv.length < 4) r.push({ texto: mv.length ? `Le faltan ${4 - mv.length} movimientos.`.replace("Le faltan 1 movimientos", "Le falta 1 movimiento") : "No tiene movimientos." });
  if (mv.length === 4 && !mv.some((m) => m.c !== "X")) r.push({ texto: "No tiene ataques: con Mofa se queda sin nada que hacer." });
  if (!o) r.push({ texto: "No lleva objeto." });
  if (gastados < PUNTOS_TOTAL) r.push({ texto: `Le quedan ${PUNTOS_TOTAL - gastados} puntos por repartir.` });
  if (o?.g === "mega" && !g) r.push({ grave: true, texto: `${o.n} no le sirve: es la megapiedra de otro Pokémon.` });
  if (mv.length) {
    for (const [i, c, n] of [[ATK, "F", "físicos"], [SPA, "E", "especiales"]] as const) {
      if (nat.menos === i && usa(c)) r.push({ texto: `La naturaleza ${nat.n} le baja ${ESTADISTICAS[i]}, pero lleva ataques ${n}.` });
      if (z.sp[i] > 0 && !usa(c)) r.push({ texto: `Tiene ${z.sp[i]} puntos en ${ESTADISTICAS[i]} y ningún ataque que los use.` });
      if (nat.mas === i && !usa(c)) r.push({ texto: `La naturaleza ${nat.n} le sube ${ESTADISTICAS[i]}, pero no lleva ataques ${n}.` });
    }
  }
  if (o && mv.length) {
    if (ELECCION.includes(z.obj) && mv.some((m) => m.c === "X" && m.id !== "trick" && m.id !== "switcheroo")) r.push({ texto: `${o.n} lo obliga a repetir movimiento, y lleva ${y(mv.filter((m) => m.c === "X").map((m) => m.n))}.` });
    if (z.obj === "choiceband" && !usa("F")) r.push({ texto: `${o.n} solo sube ataques físicos y no lleva ninguno.` });
    if (z.obj === "choicespecs" && !usa("E")) r.push({ texto: `${o.n} solo sube ataques especiales y no lleva ninguno.` });
    if (z.obj === "assaultvest" && mv.some((m) => m.c === "X")) r.push({ grave: true, texto: `Con ${o.n} no puede usar ${y(mv.filter((m) => m.c === "X").map((m) => m.n))}.` });
    if (o.g === "tipo" && o.t && !mv.some((m) => m.t === o.t && m.c !== "X")) r.push({ texto: `${o.n} potencia ataques de tipo ${o.t} y no lleva ninguno.` });
    if (NECESITA[z.obj] && !NECESITA[z.obj].some((m) => z.mov.includes(m)) && !p.h.includes(PIEDRA_CON[z.obj])) r.push({ texto: `${o.n} no hace nada sin ${y(NECESITA[z.obj].filter((m) => b.movimientos[m]).map((m) => b.movimientos[m].n)).replace(/ y /, " o ")}.` });
  }
  if (o?.g === "resiste" && o.t && o.t !== "Normal" && eficacia(o.t, p.t) <= 1) r.push({ texto: `${o.n} solo actúa ante ataques muy eficaces, y ${o.t} no lo es contra él.` });
  if (z.obj === "lightball" && z.id !== "pikachu") r.push({ texto: `${o.n} solo funciona con Pikachu.` });
  if (z.obj === "flameorb" && !["guts", "flareboost", "quickfeet", "marvelscale"].includes(z.hab) && !["facade", "fling", "trick", "switcheroo", "psychoshift"].some((m) => z.mov.includes(m))) r.push({ texto: `${o.n} lo quema sin que nada lo aproveche.` });
  if (z.obj === "toxicorb" && !["poisonheal", "toxicboost", "guts", "quickfeet", "marvelscale"].includes(z.hab) && !["facade", "fling", "trick", "switcheroo", "psychoshift"].some((m) => z.mov.includes(m))) r.push({ texto: `${o.n} lo envenena sin que nada lo aproveche.` });
  if (z.hab === "prankster" && !estado.length && mv.length === 4) r.push({ texto: `${b.habilidades.prankster.n} da prioridad a los movimientos de estado y no lleva ninguno.` });
  return r;
}

const PONE_CLIMA: Record<string, string> = { drought: "sol", drizzle: "lluvia", sandstream: "tormenta de arena", snowwarning: "nieve" };
const CAMPOS: Record<string, string> = { electricsurge: "Campo Eléctrico", grassysurge: "Campo de Hierba", psychicsurge: "Campo Psíquico", mistysurge: "Campo de Niebla" };
const recibe = (t: Tipo, p: Pokemon) => (p.h.some((h) => inmunidadDe(h) === t) ? 0 : eficacia(t, p.t));

export type Revision = { graves: string[]; avisos: string[]; sinergias: { a: string; b: string; porque: string }[]; tipos: { t: Tipo; debiles: string[]; aguantan: string[] }[]; cobertura: Tipo[] };

/** Revisa el equipo completo: reglas, choques entre sus Pokémon y lo que combina. */
export function revisarEquipo(eq: Pieza[], f: Formato, b: Base): Revision {
  const ps = eq.map((z) => armado(z, b)), graves: string[] = [], avisos: string[] = [];
  const repes = <T,>(de: (i: number) => T | "") => { const m = new Map<T, string[]>(); eq.forEach((_, i) => { const k = de(i); if (k) m.set(k, [...(m.get(k) ?? []), ps[i].n]); }); return [...m].filter(([, v]) => v.length > 1); };
  for (const [, v] of repes((i) => ps[i].num)) graves.push(`${y(v)} son el mismo Pokémon: el reglamento permite uno solo.`);
  for (const [o, v] of repes((i) => eq[i].obj)) graves.push(`${y(v)} llevan ${b.objetos[o].n}: cada objeto se usa una sola vez.`);
  const megas = eq.filter((z) => megaDe(z, b));
  if (megas.length > 1) avisos.push(`Llevas ${megas.length} megapiedras. Solo puedes megaevolucionar a uno por combate, así que elige bien a quién llevar.`);

  const con = (h: Record<string, string>) => ps.flatMap((p) => p.h.filter((x) => h[x]).map((x) => ({ n: p.n, pone: h[x] })));
  for (const l of [con(PONE_CLIMA), con(CAMPOS)]) if (new Set(l.map((x) => x.pone)).size > 1) avisos.push(`${y(l.map((x) => `${x.n} pone ${x.pone}`))}. Uno borra lo del otro si salen juntos.`);
  const campo = con(CAMPOS)[0], suelo = (p: Pokemon) => !p.t.includes("Volador") && !p.h.includes("levitate");
  if (campo?.pone === "Campo Psíquico") {
    const u = ps.filter((p) => p.m.some((m) => (b.movimientos[m].pr ?? 0) > 0 && b.movimientos[m].o !== "usuario" && b.movimientos[m].o !== "aliado" && b.movimientos[m].c !== "X" ));
    if (u.length) avisos.push(`El Campo Psíquico de ${campo.n} bloquea los ataques con prioridad de ${y(u.map((p) => p.n))} contra rivales que tocan el suelo.`);
  }
  if (campo?.pone === "Campo Eléctrico" && ps.some((p) => p.m.some((m) => ["spore", "sleeppowder", "yawn", "hypnosis", "rest"].includes(m)))) avisos.push(`El Campo Eléctrico de ${campo.n} impide dormir, y llevas movimientos que duermen.`);
  if (campo?.pone === "Campo de Hierba" && ps.some((p) => p.m.includes("earthquake"))) avisos.push(`El Campo de Hierba de ${campo.n} reduce a la mitad tu ${b.movimientos.earthquake.n}.`);

  if (f === "dobles") {
    for (const p of ps) for (const m of p.m) {
      const mv = b.movimientos[m];
      if (mv.o !== "todos" || mv.c === "X") continue;
      const dana = ps.filter((q) => q !== p && recibe(mv.t, q) > 1 && !(mv.t === "Tierra" && !suelo(q)));
      if (dana.length) avisos.push(`${mv.n} de ${p.n} también golpea a su aliado, y le duele el doble o más a ${y(dana.map((q) => q.n))}.`);
    }
    if (eq.length === 6 && !ps.some((p) => p.m.some((m) => ["tailwind", "trickroom", "icywind", "electroweb", "thunderwave", "nuzzle", "scaryface", "stringshot", "bulldoze", "rocktomb"].includes(m)))) avisos.push("Nadie controla la velocidad: no llevas Viento Afín, Espacio Raro, Viento Hielo ni nada parecido.");
  }
  const sala = ps.filter((p) => p.m.includes("trickroom")), rapidos = ps.filter((p) => p.s[VEL] >= 95);
  if (sala.length && rapidos.length >= 3) avisos.push(`${sala[0].n} lleva Espacio Raro, pero ${y(rapidos.map((p) => p.n))} son rápidos y actuarían al final.`);
  if (sala.length && ps.some((p) => p.m.includes("tailwind"))) avisos.push("Llevas Viento Afín y Espacio Raro. Se estorban si los usas a la vez: decide uno según el rival.");

  const tipos = TIPOS.map((t) => ({ t, debiles: ps.filter((p) => recibe(t, p) > 1).map((p) => p.n), aguantan: ps.filter((p) => recibe(t, p) < 1).map((p) => p.n) }));
  for (const x of tipos) {
    if (x.debiles.length >= 3 && x.aguantan.length < 2) avisos.push(`Los ataques de tipo ${x.t} le hacen mucho daño a ${y(x.debiles)}${x.aguantan.length ? `, y solo ${x.aguantan[0]} lo resiste` : ", y nadie lo resiste"}.`);
  }
  const cobertura = TIPOS.filter((t) => ps.some((p) => p.m.some((m) => b.movimientos[m].c !== "X" && eficacia(b.movimientos[m].t, [t]) > 1)));

  const sinergias: (Revision["sinergias"][number] & { v: number })[] = [];
  ps.forEach((p, i) => ps.slice(i + 1).forEach((q) => { for (const r of combinar(p, q, b, f === "dobles")) if (r.v > 0 && r.porque) sinergias.push({ a: p.n, b: q.n, porque: r.porque, v: r.v }); }));
  return { graves, avisos, sinergias: sinergias.sort((a, c) => c.v - a.v).slice(0, 10), tipos, cobertura };
}

// --- Configuración sugerida ---------------------------------------------

const HABILIDADES = ["hugepower", "purepower", "commander", "drought", "drizzle", "sandstream", "snowwarning", "electricsurge", "grassysurge", "psychicsurge", "intimidate", "protean", "libero", "prankster", "goodasgold", "multiscale", "armortail", "defiant", "regenerator", "speedboost", "magicbounce", "supremeoverlord", "sharpness", "adaptability", "technician", "sheerforce", "toughclaws", "stamina", "unseenfist", "roughskin", "friendguard", "levitate", "lightningrod", "stormdrain", "flashfire", "waterabsorb", "voltabsorb", "sapsipper", "guts", "thickfat", "purifyingsalt", "disguise", "chlorophyll", "swiftswim", "sandrush", "slushrush", "unburden", "moldbreaker", "innerfocus"];
const APOYO = ["fakeout", "followme", "ragepowder", "auroraveil", "tailwind", "trickroom", "spore", "taunt", "willowisp", "encore", "thunderwave", "icywind", "wideguard", "lifedew", "helpinghand", "recover", "roost", "slackoff", "reflect", "lightscreen", "snarl", "partingshot", "yawn", "leechseed"];

/** Una configuración de partida, sin repetir objetos del equipo. */
export function sugerir(p: Pokemon, f: Formato, usados: string[], hayMega: boolean, b: Base): Pieza {
  const obj = objetosUtiles(p, b).map((o) => o.id).find((o) => !usados.includes(o) && !(hayMega && b.objetos[o].g === "mega") && o !== "whiteherb") ?? ["sitrusberry", "leftovers", "lumberry", "focussash"].find((o) => b.objetos[o] && !usados.includes(o)) ?? "";
  const g = b.megas.find((m) => m.de === p.id && m.piedra === obj), e = g ?? p, s = e.s;
  const orbe = obj === "flameorb" ? ["guts", "flareboost"] : obj === "toxicorb" ? ["poisonheal", "toxicboost"] : [];
  const hab = [...orbe, ...HABILIDADES].find((h) => p.h.includes(h)) ?? p.h[0];
  const doble = [hab, ...e.h].some((h) => h === "hugepower" || h === "purepower") ? 2 : 1;
  const fis = s[ATK] * doble >= s[SPA], at = Math.max(s[ATK] * doble, s[SPA]), ataca = at >= 95 && hab !== "prankster";
  const valor = (m: Movimiento) => m.p * ((m.a || 100) / 100) ** 1.5 * (e.t.includes(m.t) ? 1.5 : 1) * (Array.isArray(m.x?.gol) ? 3 : (m.x?.gol ?? 1)) * (m.x?.yo ? 0.9 : 1) * (f === "dobles" && m.o === "todos" ? 0.85 : 1);
  const ataques = p.m.filter((i) => { const m = b.movimientos[i]; return usable(i, m) && m.p >= 40 && i !== "foulplay" && m.c === (fis ? "F" : "E"); }).sort((x, z) => valor(b.movimientos[z]) - valor(b.movimientos[x]));
  // Un movimiento de apoyo que además pega solo sirve si usa su mejor ataque.
  const apoyo = [...(obj === "lightclay" ? ["auroraveil", "reflect", "lightscreen"] : []), ...APOYO].filter((i) => p.m.includes(i) && [fis ? "F" : "E", "X"].includes(b.movimientos[i].c));
  const elegidos: string[] = [], tomar = (id?: string) => { if (id && elegidos.length < 4 && !elegidos.includes(id)) elegidos.push(id); };
  for (const t of e.t) tomar(ataques.find((i) => b.movimientos[i].t === t));
  const soloAtaques = ELECCION.includes(obj) || obj === "assaultvest", nAtaques = soloAtaques ? 4 : ataca ? 3 : 1;
  if (!ataca) elegidos.length = Math.min(elegidos.length, 1);
  while (elegidos.length < nAtaques) {
    const pega = new Set(TIPOS.filter((t) => elegidos.some((i) => eficacia(b.movimientos[i].t, [t]) > 1)));
    const mejor = ataques.filter((i) => !elegidos.some((k) => b.movimientos[k].t === b.movimientos[i].t)).map((i) => ({ i, v: valor(b.movimientos[i]) * (1 + 0.25 * TIPOS.filter((t) => !pega.has(t) && eficacia(b.movimientos[i].t, [t]) > 1).length) })).sort((x, z) => z.v - x.v)[0];
    const id = mejor?.i ?? ataques.find((i) => !elegidos.includes(i));
    if (!id) break;
    tomar(id);
  }
  if (!soloAtaques) {
    if (!ataca) for (const m of apoyo.slice(0, 2)) tomar(m);
    if (f === "dobles") tomar(p.m.includes("protect") ? "protect" : undefined);
    else tomar(p.m.find((m) => (fis ? ["swordsdance", "dragondance", "bulkup"] : ["nastyplot", "calmmind", "quiverdance"]).includes(m)));
    for (const m of [...apoyo, ...ataques]) tomar(m);
  }
  const raro = s[VEL] <= 50 && ataca, nats = naturalezasUtiles(e, b).map((r) => r.titulo);
  const nn = raro ? b.naturalezas[fis ? "brave" : "quiet"].n : ataca ? nats[0] : nats.at(-1);
  const nat = Object.keys(b.naturalezas).find((k) => b.naturalezas[k].n === nn) ?? "hardy";
  const sp: Seis = !ataca ? [32, 0, 17, 0, 17, 0] : raro ? [32, 0, 2, 0, 0, 0] : [2, 0, 0, 0, 0, 32];
  if (ataca) sp[fis ? ATK : SPA] = 32;
  return { id: p.id, hab, nat, obj, mov: elegidos, sp };
}
