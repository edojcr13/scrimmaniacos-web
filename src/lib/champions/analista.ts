import { TIPOS, type Tipo } from "@/lib/practica/pokemon";
import { PUNTOS_TOTAL, dano, estadisticas, velocidad, type Clima, type Luchador, type Situacion, type Terreno } from "./calculo";
import { LLEVAS, armado, megaDe, revisarEquipo, revisarPieza, sugerir, type Formato, type Pieza, type Revision } from "./equipo";
import { atacanteTipo, combinar, naturalezasUtiles, objetosUtiles, resistenteTipo, usable } from "./ficha";
import { ATK, SPA, type Base, type Especie, type Pokemon } from "./tipos";

/**
 * Analista de equipos. Mide al equipo contra los rivales más usados con el mismo cálculo de la
 * calculadora, y prueba cambios de uno en uno para quedarse con los que más suben los puntajes.
 * Los puntajes describen qué tan bien armado está el equipo; no estiman quién gana.
 */
const conj = (n: string) => (/^(hi|i)(?!e)/i.test(n) ? "e" : "y");
export const y = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} ${conj(a.at(-1)!)} ${a.at(-1)}`);
const varios = (a: string[], max = 4) => (a.length > max ? `${a.slice(0, max).join(", ")} y ${a.length - max} más` : y(a));
const media = (a: number[]) => (a.length ? a.reduce((x, n) => x + n, 0) / a.length : 0);
const puntaje = (v: number, cero: number, cien: number) => Math.round(Math.max(0, Math.min(100, ((v - cero) / (cien - cero)) * 100)));

const CLIMA: Record<string, [Clima, string]> = { drought: ["sunnyday", "sol"], drizzle: ["raindance", "lluvia"], sandstream: ["sandstorm", "tormenta de arena"], snowwarning: ["snowscape", "nieve"] };
const CAMPO: Record<string, [Terreno, string]> = { electricsurge: ["electricterrain", "Campo Eléctrico"], grassysurge: ["grassyterrain", "Campo de Hierba"], psychicsurge: ["psychicterrain", "Campo Psíquico"], mistysurge: ["mistyterrain", "Campo de Niebla"] };

// --- Rivales de referencia ------------------------------------------------

type Rival = { x: Especie; ata: Luchador; res: Luchador; movs: string[]; vel: number };
const RIVALES = new WeakMap<Base, Rival[]>();
/** Los más usados y sus megas, sin contar dos veces a los que son iguales. */
export function rivales(b: Base): Rival[] {
  const ya = RIVALES.get(b);
  if (ya) return ya;
  const vistos = new Set<string>(), r: Rival[] = [];
  for (const x of [...b.pokemon, ...b.megas]) {
    const k = `${x.t}|${x.s}`;
    if (!x.usado || "nfe" in x || x.id === "ditto" || vistos.has(k)) continue;
    vistos.add(k);
    const m = "m" in x ? x.m : (b.pokemon.find((p) => p.id === (x as { de: string }).de)?.m ?? []), porTipo = new Map<Tipo, [string, number]>();
    for (const id of m) {
      const mv = b.movimientos[id];
      if (!usable(id, mv)) continue;
      const v = (mv.p || 60) * x.s[mv.c === "F" ? ATK : SPA] * ((mv.a || 100) / 100);
      if (v > (porTipo.get(mv.t)?.[1] ?? 0)) porTipo.set(mv.t, [id, v]);
    }
    const ata = atacanteTipo(x, b);
    r.push({ x, ata, res: resistenteTipo(x, b), movs: [...porTipo.values()].map(([id]) => id), vel: velocidad(ata) });
  }
  RIVALES.set(b, r);
  return r;
}

// --- Medidas con memoria: solo se repite lo que cambió ----------------------

const memoria = new WeakMap<Base, Map<string, Float32Array>>();
function recordar(b: Base, k: string, f: () => Float32Array) {
  let m = memoria.get(b);
  if (!m || m.size > 6000) memoria.set(b, (m = new Map()));
  let v = m.get(k);
  if (!v) m.set(k, (v = f()));
  return v;
}
const ENTORNO = (s: Situacion) => `${s.dobles ? 1 : 0}${s.clima ?? ""}${s.terreno ?? ""}`;
const medio = (r: ReturnType<typeof dano>) => (r ? Math.min(150, ((r.min + r.max) / 2 / r.ps) * 100) : 0);

/** Por rival: daño promedio en % y, si golpea con ventaja, con signo negativo para no guardar otra lista. */
function pega(l: Luchador, id: string, s: Situacion, b: Base) {
  return recordar(b, `o${l.e.id}|${l.hab}|${l.obj}|${estadisticas(l)}|${id}|${ENTORNO(s)}`, () => Float32Array.from(rivales(b), (r) => { const x = dano(id, b.movimientos[id], l, r.res, s); return x ? (x.ef > 1 ? -1 : 1) * medio(x) : 0; }));
}
/** Por rival: lo que le quita su mejor ataque, contando lo que recupera o evita su objeto. */
function recibeDe(l: Luchador, s: Situacion, b: Base) {
  const o = l.obj ? b.objetos[l.obj] : undefined, importa = l.obj && (o?.g === "resiste" || ["assaultvest", "focussash", "sitrusberry", "leftovers", "lifeorb", "airballoon", "eviolite"].includes(l.obj)) ? l.obj : "", e = estadisticas(l);
  return recordar(b, `d${l.e.id}|${l.hab}|${importa}|${e[0]},${e[2]},${e[4]}|${ENTORNO(s)}`, () => Float32Array.from(rivales(b), (r) => {
    let v = 0;
    for (const id of r.movs) v = Math.max(v, medio(dano(id, b.movimientos[id], r.ata, l, s)));
    if (l.obj === "focussash" || l.hab === "sturdy") v = Math.min(v, 99);
    return Math.max(0, v + (l.obj === "sitrusberry" && v < 100 ? -25 : l.obj === "leftovers" ? -6 : l.obj === "lifeorb" ? 10 : 0));
  }));
}

// --- Evaluación ------------------------------------------------------------

type Miembro = { z: Pieza; p: Pokemon; n: string; l: Luchador; ataques: string[]; pega: Float32Array; fuerte: boolean[]; recibe: Float32Array; vel: number };
export type Clave = "ataque" | "defensa" | "velocidad" | "cobertura" | "tipos" | "sinergia" | "control" | "constancia" | "respuestas" | "detalle";
export type Puntaje = { k: Clave; n: string; v: number; que: string; como: string; dato: string };
export type Evaluacion = { general: number; puntajes: Puntaje[]; miembros: Miembro[]; situacion: Situacion; rev: Revision; control: string[]; sinResponder: string[]; de: Record<Clave, number>; cuantos: number };

const FUNCION: Record<Formato, [string, string[], string[]][]> = {
  dobles: [
    ["frenar un turno", ["fakeout", "taunt", "encore", "disable", "yawn", "sleeppowder", "hypnosis"], ["prankster"]],
    ["proteger al compañero", ["followme", "ragepowder", "wideguard", "quickguard", "allyswitch"], ["friendguard", "armortail", "queenlymajesty"]],
    ["controlar la velocidad", ["tailwind", "trickroom", "icywind", "electroweb", "thunderwave", "nuzzle", "bulldoze", "rocktomb", "scaryface"], []],
    ["bajar el daño del rival", ["willowisp", "snarl", "reflect", "lightscreen", "auroraveil", "partingshot", "breakingswipe", "strugglebug", "lunge", "charm", "eerieimpulse"], ["intimidate"]],
    ["potenciar al compañero", ["helpinghand", "coaching", "decorate", "howl", "faketears", "screech", "acidspray"], ["fairyaura", "steelyspirit", ...Object.keys(CLIMA), ...Object.keys(CAMPO)]],
    ["cambiar de Pokémon sin perder el turno", ["uturn", "flipturn", "voltswitch", "partingshot", "teleport"], []],
  ],
  individual: [
    ["poner trampas al entrar", ["stealthrock", "spikes", "toxicspikes", "stickyweb", "ceaselessedge", "stoneaxe"], []],
    ["cambiar de Pokémon sin perder el turno", ["uturn", "flipturn", "voltswitch", "partingshot", "teleport", "chillyreception"], ["regenerator"]],
    ["debilitar con un estado", ["willowisp", "thunderwave", "toxic", "yawn", "nuzzle", "sleeppowder", "hypnosis"], []],
    ["potenciarse", ["swordsdance", "dragondance", "nastyplot", "calmmind", "bulkup", "quiverdance", "shellsmash", "agility", "curse", "irondefense", "victorydance"], ["speedboost"]],
    ["recuperar vida", ["recover", "roost", "slackoff", "synthesis", "moonlight", "morningsun", "softboiled", "wish", "strengthsap", "shoreup", "milkdrink"], ["regenerator"]],
    ["frenar al que se potencia", ["taunt", "haze", "clearsmog", "encore", "whirlwind", "roar", "dragontail", "circlethrow"], ["unaware"]],
  ],
};

export function evaluar(eq: Pieza[], f: Formato, b: Base): Evaluacion {
  const rs = rivales(b), ps = eq.map((z) => armado(z, b)), habs = ps.flatMap((p) => p.h);
  const climas = [...new Set(habs.filter((h) => CLIMA[h]))], campos = [...new Set(habs.filter((h) => CAMPO[h]))];
  const s: Situacion = { dobles: f === "dobles", ...(climas.length === 1 && { clima: CLIMA[climas[0]][0] }), ...(campos.length === 1 && { terreno: CAMPO[campos[0]][0] }) };
  const miembros: Miembro[] = eq.map((z, i) => {
    const g = megaDe(z, b), base = b.pokemon.find((p) => p.id === z.id)!, l: Luchador = { e: g ?? base, hab: g?.h[0] ?? z.hab, obj: z.obj || undefined, nat: b.naturalezas[z.nat], sp: z.sp };
    const ataques = z.mov.filter((m) => usable(m, b.movimientos[m])), listas = ataques.map((m) => pega(l, m, s, b));
    const mejor = new Float32Array(rs.length), fuerte = rs.map(() => false);
    for (const x of listas) for (let j = 0; j < rs.length; j++) { if (Math.abs(x[j]) > mejor[j]) mejor[j] = Math.abs(x[j]); if (x[j] < 0) fuerte[j] = true; }
    return { z, p: ps[i], n: g?.n ?? base.n, l, ataques, pega: mejor, fuerte, recibe: recibeDe(l, s, b), vel: velocidad(l, s) };
  });
  const N = rs.length, total = eq.length || 1, por = (h: (j: number) => number) => media(rs.map((_, j) => h(j)));
  const cuenta = (n: number) => (n >= 2 ? 1 : n ? 0.6 : 0);

  // Ataque, aguante y cobertura
  const golpean = (j: number) => miembros.filter((m) => m.pega[j] >= 50).length, ataque = por((j) => [0, 45, 75][golpean(j)] ?? 100);
  const pierde = por((j) => media(miembros.map((m) => Math.min(100, m.recibe[j])))), cubre = por((j) => Number(miembros.some((m) => m.fuerte[j]))) * 100;
  // Velocidad: tal como están y con su mejor forma de controlarla
  const antes = (mult: number, alreves = false) => por((j) => miembros.filter((m) => (alreves ? m.vel < rs[j].vel : m.vel * mult > rs[j].vel)).length / total) * 100;
  const tiene = (id: string) => ps.some((p) => p.m.includes(id)), solo = antes(1);
  const formas: [number, string][] = [[solo, ""]];
  if (tiene("tailwind")) formas.push([antes(2), b.movimientos.tailwind.n]);
  if (tiene("trickroom")) formas.push([antes(1, true), b.movimientos.trickroom.n]);
  const conControl = formas.sort((p, q) => q[0] - p[0])[0];
  // Respuestas: quién le gana el uno contra uno a cada rival
  const gana = (m: Miembro, j: number) => { const yo = m.pega[j] > 0 ? Math.ceil(100 / m.pega[j]) : 99, el = m.recibe[j] > 0 ? Math.ceil(100 / m.recibe[j]) : 99; return yo <= 3 && (yo < el || (yo === el && m.vel > rs[j].vel)); };
  const responden = rs.map((_, j) => miembros.filter((m) => gana(m, j)).length), respuestas = media(responden.map(cuenta)) * 100;
  // Tipos, parejas, control y detalle
  const rev = revisarEquipo(eq, f, b), tipos = media(rev.tipos.map((t) => (t.debiles.length >= 3 && t.aguantan.length < 2 ? 0 : t.debiles.length > t.aguantan.length ? 0.5 : 1))) * 100;
  let pareja = 0;
  ps.forEach((p, i) => ps.slice(i + 1).forEach((q) => { pareja += Math.min(9, Math.max(0, ...combinar(p, q, b, f === "dobles").map((x) => x.v))); }));
  const posibles = (total * (total - 1)) / 2 || 1, sinergia = pareja / posibles;
  const control = FUNCION[f].filter(([, ms, hs]) => ps.some((p) => p.m.some((m) => ms.includes(m)) || p.h.some((h) => hs.includes(h)))).map(([n]) => n);
  const prec = eq.flatMap((z) => z.mov.filter((m) => b.movimientos[m].c !== "X").map((m) => b.movimientos[m].a || 100)), precision = media(prec);
  const avisos = eq.flatMap((z) => revisarPieza(z, b)), detalle = Math.max(0, 100 - avisos.reduce((x, a) => x + (a.grave ? 20 : 7), 0) - rev.graves.length * 25);
  const r0 = Math.round, sinResponder = rs.filter((_, j) => !responden[j]).map((r) => r.x.n);

  const de: Record<Clave, number> = {
    ataque: r0(ataque), defensa: puntaje(pierde, 95, 40), velocidad: puntaje((solo + conControl[0]) / 2, 10, 80), cobertura: puntaje(cubre, 40, 100), tipos: r0(tipos),
    sinergia: puntaje(sinergia, 0, 4), control: Math.min(100, control.length * 20), constancia: prec.length ? puntaje(precision, 80, 100) : 0, respuestas: r0(respuestas), detalle,
  };
  const P = (k: Clave, n: string, que: string, como: string, dato: string): Puntaje => ({ k, n, v: de[k], que, como, dato });
  const fuertes = rs.filter((_, j) => golpean(j) >= 3).length, falta = FUNCION[f].map(([n]) => n).filter((n) => !control.includes(n));
  const malos = rev.tipos.filter((t) => t.debiles.length > t.aguantan.length).map((t) => t.t);
  const puntajes = [
    P("ataque", "Ataque", "Cuánto daño hace el equipo.", `Por cada uno de los ${N} rivales de referencia: 100 si tres de los tuyos le quitan la mitad de la vida o más de un golpe, 75 si son dos, 45 si solo uno, 0 si ninguno. Se promedia.`, `Tres o más de los tuyos golpean así a ${fuertes} de ${N} rivales.`),
    P("defensa", "Aguante", "Cuánto resiste.", "Vida que pierde cada uno, en promedio, ante el mejor ataque de cada rival. Perder 40 % o menos vale 100; perder 95 % o más, 0.", `Cada golpe les quita en promedio ${r0(pierde)} % de la vida.`),
    P("velocidad", "Velocidad", "Cuántas veces atacas primero.", "Promedio entre la velocidad normal y la que logras con tu mejor recurso (Viento Afín o Espacio Raro). Superar al 80 % de los rivales vale 100; al 10 %, 0.", `Atacas antes el ${r0(solo)} % de las veces${conControl[1] ? `, y el ${r0(conControl[0])} % con ${conControl[1]}` : ". No llevas Viento Afín ni Espacio Raro"}.`.replace("..", ".")),
    P("cobertura", "Cobertura", "A cuántos rivales golpeas con ventaja de tipo.", "Parte de los rivales contra los que llevas al menos un ataque muy eficaz. Todos vale 100; 40 % o menos, 0.", `Tienes ataques muy eficaces contra el ${r0(cubre)} % de los rivales.`),
    P("tipos", "Equilibrio de tipos", "Si tus debilidades están cubiertas.", "Por cada uno de los 18 tipos: 100 si los que lo aguantan igualan o superan a los débiles, 50 si hay más débiles, 0 si hay tres o más débiles y casi nadie lo aguanta.", malos.length ? `Te pesan ${malos.length === 1 ? "el tipo" : "los tipos"} ${varios(malos, 6)}.` : "Ningún tipo golpea a más de los que lo aguantan."),
    P("sinergia", "Trabajo en equipo", "Cuánto se ayudan entre ellos.", "Cada pareja suma de 0 a 9 según su mejor combinación: clima, redirección, control de velocidad o debilidades que se tapan. Un promedio de 4 por pareja vale 100.", rev.sinergias.length ? rev.sinergias[0].porque : "Ninguna pareja se ayuda con lo que llevan ahora."),
    P("control", "Control del combate", "Recursos para mandar en el combate además de pegar.", `20 puntos por cada recurso presente, hasta 100: ${y(FUNCION[f].map(([n]) => n))}.`, `${control.length ? `Puedes ${y(control)}.` : "No llevas ninguno."}${falta.length ? ` Te falta: ${y(falta)}.` : ""}`),
    P("constancia", "Precisión", "Qué tan seguido aciertan tus ataques.", "Precisión media de todos los ataques. 100 % vale 100; 80 % o menos, 0.", prec.length ? `Aciertan el ${r0(precision)} % de las veces en promedio.` : "Todavía no llevan ataques."),
    P("respuestas", "Respuestas", "Si tienes a alguien para cada rival.", "Por cada rival: 100 si dos de los tuyos le ganarían uno contra uno, 60 si solo uno, 0 si ninguno. Cuenta el daño de ambos y quién ataca primero.", sinResponder.length ? `Nadie le gana uno contra uno a ${varios(sinResponder, 6)}.` : "Tienes al menos una respuesta para cada rival."),
    P("detalle", "Configuración", "Si cada Pokémon está bien armado.", "Empieza en 100 y resta 7 por cada detalle por corregir, 20 si es grave y 25 si rompe el reglamento.", avisos.length || rev.graves.length ? [...rev.graves, ...avisos.map((a) => a.texto)].slice(0, 2).join(" ") : "No encontramos nada por corregir."),
  ];
  return { general: Math.round(media(puntajes.map((p) => p.v))), puntajes, miembros, situacion: s, rev, control, sinResponder, de, cuantos: N };
}

// --- Estrategia y orden de salida --------------------------------------------

export type Plan = { estilo: string; porque: string[]; salida: { n: string; id: string }[]; razones: string[]; detras: { n: string; id: string; porque: string }[]; resto: { n: string; id: string; porque: string }[] };

export function planear(ev: Evaluacion, f: Formato, b: Base): Plan {
  const ms = ev.miembros, M = (id: string) => b.movimientos[id].n, H = (h: string) => b.habilidades[h].n, rs = rivales(b), lleva = LLEVAS[f];
  const con = (...ids: string[]) => ms.filter((m) => ids.some((i) => m.z.mov.includes(i))), hab = (t: object) => ms.filter((m) => m.p.h.some((h) => h in t));
  const porque: string[] = [], nombres = (l: Miembro[]) => y(l.map((m) => m.n));
  let estilo = "Equilibrado";
  const clima = hab(CLIMA), campo = hab(CAMPO), sala = con("trickroom"), viento = con("tailwind"), lentos = ms.filter((m) => m.vel < 85), rapidos = ms.filter((m) => m.vel >= 150), guia = con("followme", "ragepowder");
  const bocado = f === "individual" ? undefined : ms.find((m) => m.p.h.includes("commander")), dondo = ms.find((m) => m.z.id === "dondozo");
  const dueto = (m: Miembro) => ev.rev.sinergias.filter((x) => x.porque.startsWith(`${m.p.n} pone `));
  const ayuda = (m: Miembro) => ev.rev.sinergias.filter((x) => x.a === m.p.n || x.b === m.p.n);
  if (bocado && dondo) { estilo = "Dúo con Dondozo"; porque.push(`${bocado.p.n} entra en la boca de ${dondo.n} con ${H("commander")} y le sube 2 niveles todas las características. Mientras está dentro no ataca${megaDe(bocado.z, b) ? " ni megaevoluciona" : ""}: el plan es proteger a ${dondo.n} y que haga el trabajo.`); }
  else if (clima.some((m) => dueto(m).length)) {
    clima.sort((p, q) => dueto(q).length - dueto(p).length);
    const h = clima[0].p.h.find((x) => x in CLIMA)!; estilo = `De ${CLIMA[h][1]}`;
    porque.push(`${clima[0].n} pone ${CLIMA[h][1]} al entrar.`);
  } else if (campo.some((m) => dueto(m).length)) {
    campo.sort((p, q) => dueto(q).length - dueto(p).length);
    const h = campo[0].p.h.find((x) => x in CAMPO)!; estilo = `De ${CAMPO[h][1]}`;
    porque.push(`${campo[0].n} pone ${CAMPO[h][1]} al entrar.`);
  } else if (sala.length && lentos.length >= 2) { estilo = "De Espacio Raro"; }
  else if (viento.length && ev.de.ataque >= 80) { estilo = "Rápido y ofensivo"; }
  else if (rapidos.length >= 3 && ev.de.ataque >= 80) { estilo = "Ofensivo"; porque.push(`${nombres(rapidos)} atacan antes que la mayoría y pegan fuerte. Busca derrotar antes de que te respondan.`); }
  else if (ev.de.defensa >= 60) { estilo = "De resistencia"; porque.push("Tus Pokémon aguantan bien. Gana cambiando con calma y desgastando al rival."); }
  const setter = [...clima, ...campo].find((m) => dueto(m).length);
  if (setter && estilo !== "Dúo con Dondozo") porque.push(...dueto(setter).slice(0, 2).map((q) => q.porque.replace(/^.* pone .*? (?:y|e) (?=\S.* lo aprovecha)/, "")));
  else for (const m of [...clima, ...campo].slice(0, 1)) { const h = m.p.h.find((x) => x in CLIMA || x in CAMPO)!; porque.push(`${m.n} pone ${(CLIMA[h] ?? CAMPO[h])[1]}, pero ninguno de sus compañeros lo aprovecha de forma clara.`); }
  if (sala.length && lentos.length) porque.push(`${sala[0].n} usa ${M("trickroom")} para que ${nombres(lentos.filter((m) => m !== sala[0]).slice(0, 3)) || sala[0].n} ataque${lentos.filter((m) => m !== sala[0]).length > 1 ? "n" : ""} antes aunque sea${lentos.filter((m) => m !== sala[0]).length > 1 ? "n lentos" : " lento"}.`);
  if (viento.length && f === "dobles") { const g = ms.filter((m) => m !== viento[0] && m.ataques.length >= 2 && m.vel >= 85 && m.vel < 190).slice(0, 3); porque.push(`${viento[0].n} dobla la velocidad del equipo con ${M("tailwind")}${g.length ? `, y así ${nombres(g)} ataca${g.length > 1 ? "n" : ""} primero` : ""}.`); }
  if (guia.length && f === "dobles") porque.push(`${guia[0].n} atrae los golpes para que su compañero actúe tranquilo.`);
  if (!porque.length) porque.push("No depende de una sola jugada: tienes atacantes y apoyo para adaptarte a cada rival.");

  // Valor de cada uno en general y como primero en salir
  const vale = (m: Miembro) => media(rs.map((_, j) => Math.min(100, m.pega[j]) - Math.min(100, m.recibe[j]) * 0.6)) + ayuda(m).length * 2;
  const abre = (m: Miembro): [number, string][] => {
    const o = new Set(m.z.mov), r: [number, string][] = [];
    const h = m.p.h.find((x) => x in CLIMA || x in CAMPO);
    if (h) r.push([dueto(m).length ? 34 : 9, `${m.n} pone ${(CLIMA[h] ?? CAMPO[h])[1]} desde el primer turno.`]);
    if (f === "dobles") {
      if (o.has("fakeout")) r.push([16, `${m.n} usa ${M("fakeout")} para que un rival no actúe.`]);
      if (o.has("tailwind")) r.push([17, `${m.n} pone ${M("tailwind")} y el equipo pasa a ser más rápido.`]);
      if (o.has("trickroom")) r.push([17, `${m.n} pone ${M("trickroom")} para tus Pokémon lentos.`]);
      if (o.has("followme") || o.has("ragepowder")) r.push([12, `${m.n} atrae los ataques con ${M(o.has("followme") ? "followme" : "ragepowder")}.`]);
      if (o.has("auroraveil")) r.push([12, `${m.n} protege al equipo con ${M("auroraveil")}.`]);
    } else if (["stealthrock", "spikes", "stickyweb"].some((x) => o.has(x))) r.push([18, `${m.n} pone ${M(["stickyweb", "stealthrock", "spikes"].find((x) => o.has(x))!)} para castigar cada entrada.`]);
    if (m.p.h.includes("intimidate")) r.push([10, `${m.n} baja el Ataque rival al entrar con ${H("intimidate")}.`]);
    return r;
  };
  const suma = (r: [number, string][]) => r.reduce((x, [v]) => x + v, 0);
  let salida: Miembro[] = [], razones: string[] = [];
  if (f === "dobles") {
    let mejor = -Infinity;
    ms.forEach((p, i) => ms.slice(i + 1).forEach((q) => {
      const ap = abre(p), aq = abre(q), c = combinar(p.p, q.p, b).filter((x) => x.v > 0).sort((g, h) => h.v - g.v)[0], pegan = [p, q].filter((m) => m.ataques.length >= 2);
      const comun = TIPOS.filter((t) => ev.rev.tipos.some((x) => x.t === t && x.debiles.includes(p.p.n) && x.debiles.includes(q.p.n)));
      const v = Math.min(34, suma(ap)) + Math.min(34, suma(aq)) + (c?.v ?? 0) * 2 + (c && / pone /.test(c.porque) ? 10 : 0) + (bocado && dondo && [p, q].includes(bocado) && [p, q].includes(dondo) ? 100 : 0) + (vale(p) + vale(q)) * 0.4 - comun.length * 4 - (pegan.length ? 0 : 40);
      if (v <= mejor) return;
      mejor = v; salida = [p, q];
      razones = [...ap, ...aq].sort((g, h) => h[0] - g[0]).slice(0, 3).map(([, t]) => t);
      if (c?.porque && !razones.some((t) => /pone/.test(t) && /pone/.test(c.porque))) razones.push(c.porque);
      const fuerte = estilo === "Dúo con Dondozo" && [p, q].includes(dondo!) ? dondo! : [p, q].sort((g, h) => vale(h) - vale(g))[0];
      if (razones.length < 3 && fuerte.ataques.length >= 2) razones.push(`${fuerte.n} presiona desde el inicio: le quita la mitad de la vida o más a ${rs.filter((_, j) => fuerte.pega[j] >= 50).length} de ${rs.length} rivales de un golpe.`);
      if (!comun.length) razones.push("No comparten debilidades, así que un solo ataque no castiga a los dos.");
      else razones.push(`Ojo: los dos son débiles a ${y(comun)}.`);
    }));
  } else {
    const m = [...ms].sort((p, q) => suma(abre(q)) * 1.5 + vale(q) - suma(abre(p)) * 1.5 - vale(p))[0];
    salida = [m]; razones = abre(m).map(([, t]) => t);
    razones.push(`Presiona desde el inicio: le quita la mitad de la vida o más a ${rs.filter((_, j) => m.pega[j] >= 50).length} de ${rs.length} rivales de un golpe.`);
  }
  // Los de atrás: quien mejor responde a los que complican a la salida
  const cubiertos = rs.map((_, j) => salida.some((m) => m.pega[j] >= 50 && m.recibe[j] < 100)), dentro = [...salida];
  const aporta = (m: Miembro) => { const js = rs.map((_, j) => j).filter((j) => !cubiertos[j] && m.pega[j] >= 50 && m.recibe[j] < 100); return { js, v: js.length + vale(m) * 0.5 - (megaDe(m.z, b) && dentro.some((q) => megaDe(q.z, b)) ? 25 : 0) }; };
  const explica = (m: Miembro, js: number[]) => (js.length ? `Responde a ${varios(js.slice(0, 40).map((j) => rs[j].x.n), 3)}, que complican a los primeros.` : m.ataques.length >= 2 ? `Cierra el combate: golpea fuerte a ${rs.filter((_, j) => m.pega[j] >= 50).length} de ${rs.length} rivales.` : "Sostiene al equipo mientras los demás atacan.");
  const detras: Plan["detras"] = [];
  while (dentro.length < Math.min(lleva, ms.length)) {
    const m = ms.filter((x) => !dentro.includes(x)).map((x) => ({ x, a: aporta(x) })).sort((p, q) => q.a.v - p.a.v)[0];
    dentro.push(m.x); detras.push({ n: m.x.n, id: m.x.z.id, porque: explica(m.x, m.a.js) });
    m.a.js.forEach((j) => { cubiertos[j] = true; });
  }
  const resto = ms.filter((m) => !dentro.includes(m)).map((m) => {
    const t = TIPOS.filter((t) => rs.filter((r, j) => r.x.t.includes(t) && m.fuerte[j]).length >= rs.filter((r) => r.x.t.includes(t)).length * 0.8);
    return { n: m.n, id: m.z.id, porque: t.length ? `Llévalo si el rival trae varios de tipo ${varios(t, 3).replace(/ y (\D)/, " o $1")}.` : "Llévalo cuando alguno de los otros cuatro tenga un mal cruce.".replace("cuatro", lleva === 4 ? "cuatro" : "tres") };
  });
  return { estilo, porque: [...new Set(porque)], salida: salida.map((m) => ({ n: m.n, id: m.z.id })), razones: [...new Set(razones)].slice(0, 5), detras, resto };
}

// --- Cambios que mejoran -------------------------------------------------------

export type Cambio = { titulo: string; quien: string; tipo: "objeto" | "naturaleza" | "movimiento" | "habilidad" | "puntos" | "todo" | "pokemon"; porque: string; sube: [string, number, number][]; baja: [string, number, number][]; gana: number; equipo: Pieza[] };

const ELECCION = ["choiceband", "choicescarf", "choicespecs"];
const NO_QUITAR = ["protect", "fakeout", "tailwind", "trickroom", "followme", "ragepowder", "auroraveil", "helpinghand"];
const APOYOS: Record<Formato, string[]> = { dobles: ["fakeout", "tailwind", "trickroom", "followme", "ragepowder", "wideguard", "helpinghand", "icywind", "willowisp", "snarl", "taunt", "encore", "partingshot", "uturn", "flipturn", "voltswitch", "protect", "coaching", "faketears"], individual: ["stealthrock", "spikes", "stickyweb", "uturn", "flipturn", "voltswitch", "willowisp", "toxic", "swordsdance", "dragondance", "nastyplot", "calmmind", "recover", "roost", "slackoff", "taunt", "haze"] };

type Propuesta = Pick<Cambio, "titulo" | "quien" | "tipo"> & { equipo: Pieza[] };
function* propuestas(ev: Evaluacion, f: Formato, b: Base): Generator<Propuesta> {
  const eq = ev.miembros.map((m) => m.z), usados = eq.map((z) => z.obj).filter(Boolean), elecciones = eq.filter((z) => ELECCION.includes(z.obj)).length;
  for (const [i, m] of ev.miembros.entries()) {
    const z = m.z, base = b.pokemon.find((p) => p.id === z.id)!, n = base.n, libres = usados.filter((_, k) => usados.indexOf(usados[k]) !== k), cambia = (x: Partial<Pieza>) => eq.map((q, k) => (k === i ? { ...q, ...x } : q));
    const mega = megaDe(z, b), O = (o: string) => b.objetos[o].n;
    if (!mega) {
      const l = [...new Set([...objetosUtiles(base, b).map((o) => o.id), "focussash", "sitrusberry", "leftovers", "lifeorb", "choicescarf"])];
      for (const o of l) if (b.objetos[o] && o !== z.obj && o !== "whiteherb" && (!usados.includes(o) || libres.includes(o)) && !(b.objetos[o].g === "mega" && ev.miembros.some((q) => megaDe(q.z, b))) && !(ELECCION.includes(o) && (elecciones >= 2 || z.mov.includes("protect")))) yield { quien: n, tipo: "objeto", titulo: z.obj ? `Cambia ${O(z.obj)} de ${n} por ${O(o)}` : `Dale ${O(o)} a ${n}`, equipo: cambia({ obj: o }) };
    }
    for (const r of naturalezasUtiles(mega ?? base, b)) { const id = Object.keys(b.naturalezas).find((k) => b.naturalezas[k].n === r.titulo)!; if (id !== z.nat) yield { quien: n, tipo: "naturaleza", titulo: `Ponle naturaleza ${r.titulo} a ${n}`, equipo: cambia({ nat: id }) }; }
    if (!mega) for (const h of base.h) if (h !== z.hab) yield { quien: n, tipo: "habilidad", titulo: `Usa la habilidad ${b.habilidades[h].n} en ${n}`, equipo: cambia({ hab: h }) };
    const ideal = sugerir(base, f, usados.filter((o) => o !== z.obj), ev.miembros.some((q) => q !== m && megaDe(q.z, b)), b), gastados = z.sp.reduce((a, c) => a + c, 0);
    if (gastados < PUNTOS_TOTAL || z.sp.some((v, k) => Math.abs(v - ideal.sp[k]) > 12)) yield { quien: n, tipo: "puntos", titulo: gastados < PUNTOS_TOTAL ? `Reparte los puntos que le faltan a ${n}` : `Cambia el reparto de puntos de ${n}`, equipo: cambia({ sp: ideal.sp, nat: ideal.nat }) };
    if (JSON.stringify({ ...ideal, rol: 0 }) !== JSON.stringify({ ...z, rol: 0 })) yield { quien: n, tipo: "todo", titulo: `Usa la configuración sugerida en ${n}`, equipo: cambia({ ...ideal, rol: z.rol }) };
    // Movimientos: los mejores ataques de tipos que no lleva y apoyos que le faltan al equipo
    const fis = m.l.e.s[ATK] * (m.p.h.some((h) => h === "hugepower" || h === "purepower") ? 2 : 1) >= m.l.e.s[SPA], porTipo = new Map<Tipo, [string, number]>();
    for (const id of base.m) { const x = b.movimientos[id]; if (z.mov.includes(id) || !usable(id, x) || x.p < 60 || x.c !== (fis ? "F" : "E")) continue; const v = x.p * ((x.a || 100) / 100) ** 2 * (x.x?.yo ? 0.9 : 1); if (v > (porTipo.get(x.t)?.[1] ?? 0)) porTipo.set(x.t, [id, v]); }
    const soloAtaques = ELECCION.includes(z.obj) || z.obj === "assaultvest", nuevos = [...[...porTipo.values()].sort((p, q) => q[1] - p[1]).slice(0, 6).map(([id]) => id), ...(APOYOS[f].filter((id) => base.m.includes(id) && !z.mov.includes(id) && !(soloAtaques && b.movimientos[id].c === "X")))];
    for (const id of nuevos) {
      if (z.mov.length < 4) { yield { quien: n, tipo: "movimiento", titulo: `Enséñale ${b.movimientos[id].n} a ${n}`, equipo: cambia({ mov: [...z.mov, id] }) }; continue; }
      const apoyo = b.movimientos[id].c === "X";
      for (const [k, viejo] of z.mov.entries()) {
        const v = b.movimientos[viejo], ataca = z.mov.filter((x) => b.movimientos[x].c !== "X");
        if (NO_QUITAR.includes(viejo) || (apoyo && v.c !== "X" && ataca.length <= 2) || (v.c !== "X" && m.l.e.t.includes(v.t) && b.movimientos[id].t !== v.t && !ataca.some((x) => x !== viejo && b.movimientos[x].t === v.t))) continue;
        yield { quien: n, tipo: "movimiento", titulo: `En ${n}, cambia ${v.n} por ${b.movimientos[id].n}`, equipo: cambia({ mov: z.mov.map((x, q) => (q === k ? id : x)) }) };
      }
    }
  }
  // Cambiar a uno de los dos que menos aportan
  const rs = rivales(b), peso = (m: Miembro) => media(rs.map((_, j) => Math.min(100, m.pega[j]) - Math.min(100, m.recibe[j]) * 0.6)) + ev.rev.sinergias.filter((x) => x.a === m.p.n || x.b === m.p.n).length * 6 + m.z.mov.filter((x) => NO_QUITAR.slice(1).includes(x)).length * 8;
  // A quien le faltan movimientos primero hay que configurarlo.
  const flojos = ev.miembros.filter((m) => m.z.mov.length === 4).sort((p, q) => peso(p) - peso(q)).slice(0, 2);
  for (const fl of flojos) {
    const i = ev.miembros.indexOf(fl), otros = eq.filter((_, k) => k !== i), hayMega = otros.some((z) => megaDe(z, b)), oo = otros.map((z) => z.obj);
    const cand = b.pokemon.filter((p) => p.usado && !p.nfe && p.id !== "ditto" && !ev.miembros.some((m) => m.p.num === p.num)).map((p) => ({ p, v: otros.reduce((x, z) => x + Math.max(-4, combinar(armado(z, b), p, b, f === "dobles").reduce((q, r) => q + r.v, 0)), 0) })).sort((p, q) => q.v - p.v).slice(0, 14);
    for (const { p } of cand) yield { quien: b.pokemon.find((x) => x.id === fl.z.id)!.n, tipo: "pokemon", titulo: `Cambia a ${b.pokemon.find((x) => x.id === fl.z.id)!.n} por ${p.n}`, equipo: eq.map((z, k) => (k === i ? sugerir(p, f, oo, hayMega, b) : z)) };
  }
}

/** Explica el cambio con lo que de verdad se movió entre una evaluación y la otra. */
function explicar(a: Evaluacion, d: Evaluacion, f: Formato, b: Base): string {
  const rs = rivales(b), r: [number, string][] = [], dif = (k: Clave) => d.de[k] - a.de[k];
  const i = d.miembros.findIndex((m, k) => JSON.stringify(m.z) !== JSON.stringify(a.miembros[k]?.z)), nuevo = d.miembros[i], viejo = a.miembros[i];
  const lista = (h: (m: Miembro, j: number) => boolean) => rs.filter((_, j) => h(nuevo, j) && !h(viejo, j)).map((x) => x.x.n);
  if (nuevo && viejo) {
    const antes = lista((m, j) => m.vel > rs[j].vel), pega = lista((m, j) => m.pega[j] >= 50), vive = lista((m, j) => m.recibe[j] < 100), fuerte = lista((m, j) => m.fuerte[j]);
    if (dif("velocidad") > 0 && antes.length) r.push([dif("velocidad"), `${nuevo.n} ataca antes que ${varios(antes, 3)}.`]);
    if (dif("ataque") > 0 && pega.length) r.push([dif("ataque"), `${nuevo.n} le quita la mitad de la vida o más a ${varios(pega, 3)}.`]);
    if (dif("defensa") > 0 && vive.length) r.push([dif("defensa"), `${nuevo.n} sobrevive al mejor golpe de ${varios(vive, 3)}.`]);
    if (dif("cobertura") > 0 && fuerte.length) r.push([dif("cobertura"), `Golpea con ventaja a ${varios(fuerte, 3)}.`]);
  }
  const resp = a.sinResponder.filter((n) => !d.sinResponder.includes(n));
  if (dif("respuestas") > 0 && resp.length) r.push([dif("respuestas") + 3, `Ahora tienes respuesta para ${varios(resp, 3)}.`]);
  const ctl = d.control.filter((c) => !a.control.includes(c));
  if (ctl.length) r.push([dif("control"), `El equipo gana ${ctl.length > 1 ? "recursos" : "un recurso"}: ${y(ctl)}.`]);
  const par = d.rev.sinergias.find((x) => !a.rev.sinergias.some((q) => q.porque === x.porque));
  if (dif("sinergia") > 0 && par) r.push([dif("sinergia"), par.porque]);
  const pesa = a.rev.tipos.filter((t) => t.debiles.length > t.aguantan.length && d.rev.tipos.some((q) => q.t === t.t && q.debiles.length <= q.aguantan.length)).map((t) => t.t);
  if (dif("tipos") > 0 && pesa.length) r.push([dif("tipos"), `Dejas de sufrir contra ataques de tipo ${y(pesa)}.`]);
  if (dif("constancia") > 0) r.push([dif("constancia"), "Tus ataques fallan menos."]);
  if (dif("detalle") > 0 && viejo && nuevo) { const q = revisarPieza(nuevo.z, b).map((x) => x.texto), t = revisarPieza(viejo.z, b).map((x) => x.texto).find((x) => !q.includes(x)); r.push([dif("detalle"), t ? `Corrige esto: ${t}` : "Corrige un problema del reglamento."]); }
  return r.sort((p, q) => q[0] - p[0]).slice(0, 2).map(([, t]) => t).join(" ") || `Mejora la base del equipo para ${f}.`;
}

/**
 * Prueba los cambios de uno en uno. Se detiene cada pocos milisegundos para no congelar la página.
 * Devuelve los mejores, con un solo cambio por Pokémon entre los tres primeros.
 */
export async function mejorar(ev: Evaluacion, f: Formato, b: Base, pausa: () => Promise<void> = () => new Promise((r) => setTimeout(r)), sigue: () => boolean = () => true): Promise<Cambio[]> {
  const total = (e: Evaluacion) => media(e.puntajes.map((p) => p.v)), antes = total(ev), r: { q: Propuesta; e: Evaluacion; gana: number }[] = [];
  let t = Date.now();
  for (const q of propuestas(ev, f, b)) {
    const e = evaluar(q.equipo, f, b), gana = total(e) - antes - Math.max(0, e.rev.avisos.length - ev.rev.avisos.length);
    if (e.rev.graves.length <= ev.rev.graves.length && gana >= (q.tipo === "pokemon" ? 2.5 : 0.6)) r.push({ q, e, gana });
    if (Date.now() - t > 25) { await pausa(); if (!sigue()) return []; t = Date.now(); }
  }
  // Un cambio de Pokémon o de toda la configuración cuesta más: solo va delante si mejora bastante más.
  const costo = (x: (typeof r)[number]) => x.gana * (x.q.tipo === "pokemon" ? 0.55 : x.q.tipo === "todo" ? (ev.miembros.some((m) => m.z.mov.length < 4 && x.q.quien === b.pokemon.find((p) => p.id === m.z.id)!.n) ? 3 : 0.7) : 1);
  r.sort((p, q) => costo(q) - costo(p));
  const elegidos: typeof r = [], vistos = new Map<string, number>();
  for (const x of r) {
    const k = x.q.quien, n = vistos.get(k) ?? 0;
    if (n >= (elegidos.length < 3 ? 1 : 2) || (x.q.tipo === "pokemon" && elegidos.filter((e) => e.q.tipo === "pokemon").length >= (elegidos.length < 3 ? 1 : 2)) || (n && elegidos.some((e) => e.q.quien === k && e.q.tipo === x.q.tipo))) continue;
    vistos.set(k, n + 1); elegidos.push(x);
    if (elegidos.length === 6) break;
  }
  return elegidos.map(({ q, e, gana }) => {
    const m = e.puntajes.map((p, i) => [p.n, ev.puntajes[i].v, p.v] as [string, number, number]);
    return { ...q, gana, porque: explicar(ev, e, f, b), sube: m.filter(([, a, d]) => d > a).sort((p, x) => x[2] - x[1] - p[2] + p[1]), baja: m.filter(([, a, d]) => a - d >= 2).sort((p, x) => p[2] - p[1] - x[2] + x[1]) };
  });
}
