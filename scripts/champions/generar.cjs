/**
 * Genera src/lib/champions/datos.json y lista.json desde Pokémon Showdown (licencia MIT).
 *
 *   node scripts/champions/generar.cjs <carpeta compilada con compilar.cjs> <reglamento, ej. M-D> <fecha de los datos, AAAA-MM-DD>
 *
 * Las descripciones en español (*.es.txt) son propias; los nombres vienen del juego.
 */
const fs = require("fs"), path = require("path");
const PS = path.resolve(process.argv[2] ?? "../pokemon-showdown");
const [reglamento, fecha] = process.argv.slice(3);
if (!/^M-[A-Z]+$/.test(reglamento ?? "") || !/^\d{4}-\d\d-\d\d$/.test(fecha ?? "")) throw new Error("Faltan el reglamento y la fecha");
const { Dex } = require(PS + "/dist/sim/dex");
const D = Dex.mod("champions");
const es = (k) => require(`${PS}/dist/data/text/es/${k}.js`);
const NM = es("moves").MovesText, NA = es("abilities").AbilitiesText, NI = es("items").ItemsText;
const TI = require(`${PS}/dist/data/text/items.js`).ItemsText;
const txt = (f) => new Map(fs.readFileSync(path.join(__dirname, f + ".es.txt"), "utf8").trim().split("\n").map((l) => l.split(/\|(.*)/s).slice(0, 2)));
const DM = txt("movimientos"), DA = txt("habilidades"), DI = txt("objetos");

const TIPO = { Normal: "Normal", Fire: "Fuego", Water: "Agua", Grass: "Planta", Electric: "Eléctrico", Ice: "Hielo", Fighting: "Lucha", Poison: "Veneno", Ground: "Tierra", Flying: "Volador", Psychic: "Psíquico", Bug: "Bicho", Rock: "Roca", Ghost: "Fantasma", Dragon: "Dragón", Dark: "Siniestro", Steel: "Acero", Fairy: "Hada", "???": "Normal", Stellar: "Normal" };
const EL = { hp: "los PS", atk: "el Ataque", def: "la Defensa", spa: "el Ataque Especial", spd: "la Defensa Especial", spe: "la Velocidad", accuracy: "la Precisión", evasion: "la Evasión" };
const HACE = { brn: "quema", par: "paraliza", psn: "envenena", tox: "envenena gravemente", slp: "duerme", frz: "congela" };
const ESTADO = { brn: "quemar", par: "paralizar", psn: "envenenar", tox: "envenenar gravemente", slp: "dormir", frz: "congelar" };
const y = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} y ${a.at(-1)}`);
const nivel = (n) => (n === 1 ? "1 nivel" : `${n} niveles`);

// ---------- Pokémon ----------
const vivos = D.species.all().filter((s) => s.exists && !s.isNonstandard && s.tier !== "Illegal");
const megas = vivos.filter((s) => s.isMega);
const baseDe = (m) => D.species.get((m.battleOnly && [].concat(m.battleOnly)[0]) || m.changesFrom || m.baseSpecies);
const firma = (s) => JSON.stringify([s.types, s.baseStats, Object.values(s.abilities).sort()]);
const base = vivos.filter((s) => {
  if (s.isMega || s.battleOnly) return false;
  return !s.forme || firma(D.species.get(s.baseSpecies)) !== firma(s) || megas.some((m) => baseDe(m).name === s.name);
});
const FORMA = {
  "Tauros-Paldea-Combat": "Tauros de Paldea Combatiente", "Tauros-Paldea-Blaze": "Tauros de Paldea Ardiente", "Tauros-Paldea-Aqua": "Tauros de Paldea Acuático",
  "Rotom-Heat": "Rotom Calor", "Rotom-Wash": "Rotom Lavado", "Rotom-Frost": "Rotom Frío", "Rotom-Fan": "Rotom Ventilador", "Rotom-Mow": "Rotom Corte",
  "Greninja-Bond": "Greninja Fuerte Afecto", "Floette-Eternal": "Floette Flor Eterna", Meowstic: "Meowstic Macho", "Meowstic-F": "Meowstic Hembra",
  "Gourgeist-Small": "Gourgeist Pequeño", "Gourgeist-Large": "Gourgeist Grande", "Gourgeist-Super": "Gourgeist Extragrande",
  "Lycanroc-Midnight": "Lycanroc Nocturno", "Lycanroc-Dusk": "Lycanroc Crepuscular", "Toxtricity-Low-Key": "Toxtricity Grave",
  Indeedee: "Indeedee Macho", "Indeedee-F": "Indeedee Hembra", Basculegion: "Basculegion Macho", "Basculegion-F": "Basculegion Hembra",
  "Squawkabilly-Yellow": "Squawkabilly Amarillo", "Squawkabilly-White": "Squawkabilly Blanco",
  "Tatsugiri-Droopy": "Tatsugiri Lánguido", "Tatsugiri-Stretchy": "Tatsugiri Recto",
  "Castform-Sunny": "Castform Sol", "Castform-Rainy": "Castform Lluvia", "Castform-Snowy": "Castform Nieve", "Aegislash-Blade": "Aegislash Filo",
  "Mimikyu-Busted": "Mimikyu Descubierto", "Morpeko-Hangry": "Morpeko Voraz", "Palafin-Hero": "Palafin Heroico",
};
const nombre = (s) => {
  if (FORMA[s.name]) return FORMA[s.name];
  if (s.isMega) return `Mega-${nombre(baseDe(s))}${/-([XYZ])$/.test(s.name) ? " " + s.name.at(-1) : ""}`;
  const r = /^(.*)-(Alola|Hisui|Galar|Paldea)$/.exec(s.name);
  if (r) return `${r[1]} de ${r[2]}`;
  if (s.forme) throw new Error("Forma sin nombre: " + s.name);
  return s.name;
};
const aprende = (s) => {
  const r = new Set();
  const leer = (x) => Object.keys(D.species.getLearnsetData(D.toID(x))?.learnset ?? {}).forEach((k) => { const m = D.moves.get(k); if (m.exists && !m.isNonstandard) r.add(m.id); });
  leer(s.name);
  if (s.changesFrom || !r.size) leer(s.changesFrom || s.baseSpecies);
  return [...r].sort();
};
const S = (s) => ["hp", "atk", "def", "spa", "spd", "spe"].map((k) => s.baseStats[k]);
const ab = (s) => [...new Set(Object.values(s.abilities).map((a) => D.toID(a)))];
const pokemon = base.map((s) => ({
  id: s.id, n: nombre(s), num: s.num, t: s.types.map((t) => TIPO[t]), s: S(s), h: ab(s), kg: s.weightkg, m: aprende(s),
  ...(s.nfe && { nfe: 1 }), ...(/OU|UU|Uber/.test(s.tier) && { usado: 1 }),
})).sort((a, b) => a.n.localeCompare(b.n, "es"));
const objetosVivos = D.items.all().filter((i) => i.exists && !i.isNonstandard);
const megaDatos = megas.map((s) => {
  const piedra = objetosVivos.find((i) => i.megaStone && Object.values(i.megaStone).includes(s.name)) ?? objetosVivos.find((i) => i.name === s.requiredItem);
  return { id: s.id, n: nombre(s), de: baseDe(s).id, t: s.types.map((t) => TIPO[t]), s: S(s), h: ab(s), kg: s.weightkg, piedra: piedra?.id, ...(/OU|UU|Uber/.test(s.tier) && { usado: 1 }) };
}).sort((a, b) => a.n.localeCompare(b.n, "es"));
const formas = vivos.filter((s) => !s.isMega && s.battleOnly).map((s) => ({ id: s.id, n: nombre(s), de: D.toID(s.baseSpecies), t: s.types.map((t) => TIPO[t]), s: S(s), h: ab(s) }));

// ---------- Movimientos ----------
const cambios = (b, quien) => {
  const g = new Map();
  for (const [k, v] of Object.entries(b)) g.set(v, [...(g.get(v) ?? []), EL[k]]);
  return [...g].map(([v, l]) => `${v > 0 ? "sube" : "baja"} ${nivel(Math.abs(v))} ${y(l)}${quien}`);
};
const ALGOS = { sunnyday: "Invoca sol durante 5 turnos.", raindance: "Invoca lluvia durante 5 turnos.", sandstorm: "Invoca tormenta de arena durante 5 turnos.", snowscape: "Invoca nieve durante 5 turnos." };
function describir(m) {
  const p = [];
  if (ALGOS[m.id]) return ALGOS[m.id];
  const suyo = m.target === "self" || m.target === "allySide" || m.target === "allies";
  const del = m.target === "allies" ? " de su equipo" : suyo ? " del usuario" : " del objetivo";
  if (m.willCrit) p.push("siempre es golpe crítico");
  else if (m.critRatio > 1) p.push(m.critRatio === 2 ? "más probabilidad de crítico" : "mucha más probabilidad de crítico");
  if (m.multihit) p.push(Array.isArray(m.multihit) ? `da de ${m.multihit[0]} a ${m.multihit[1]} golpes` : `da ${m.multihit} golpes`);
  if (m.drain) p.push(`recupera ${Math.round((m.drain[0] / m.drain[1]) * 100)} % del daño`);
  if (m.recoil) p.push(`el usuario pierde ${Math.round((m.recoil[0] / m.recoil[1]) * 100)} % del daño que hace`);
  if (m.heal) p.push(`recupera ${Math.round((m.heal[0] / m.heal[1]) * 100)} % de los PS`);
  if (m.boosts) p.push(...cambios(m.boosts, del));
  if (m.status) p.push(HACE[m.status] ? `${HACE[m.status]} al objetivo` : "");
  if (m.self?.boosts) p.push(...cambios(m.self.boosts, " del usuario"));
  if (m.selfBoost?.boosts) p.push(...cambios(m.selfBoost.boosts, " del usuario"));
  for (const s of (m.secondaries ?? [m.secondary]).filter(Boolean)) {
    const c = s.chance && s.chance < 100 ? `${s.chance} % de ` : "";
    if (s.status) p.push(c ? c + ESTADO[s.status] : `siempre ${HACE[s.status]}`);
    if (s.volatileStatus === "flinch") p.push(c ? c + "hacer retroceder" : "siempre hace retroceder");
    if (s.volatileStatus === "confusion") p.push(c ? c + "confundir" : "siempre confunde");
    if (s.boosts) p.push(...cambios(s.boosts, " del objetivo").map((x) => (c ? c + x.replace(/^sube/, "subir").replace(/^baja/, "bajar") : x)));
    if (s.self?.boosts) p.push(...cambios(s.self.boosts, " del usuario").map((x) => (c ? c + x.replace(/^sube/, "subir").replace(/^baja/, "bajar") : x)));
  }
  if (m.selfSwitch) p.push("el usuario cambia después");
  if (m.forceSwitch) p.push("obliga al objetivo a cambiar");
  if (m.selfdestruct) p.push("el usuario se debilita");
  if (m.damage === "level") p.push("quita siempre 50 PS");
  if (m.breaksProtect) p.push("atraviesa Protección");
  if (m.ignoreDefensive) p.push("ignora las mejoras de defensa del objetivo");
  if (m.ignoreAbility) p.push("ignora la habilidad del objetivo");
  const u = [...new Set(p.filter(Boolean))].join("; ");
  if (u) return u[0].toUpperCase() + u.slice(1) + ".";
  return m.category === "Status" ? null : "Sin efecto adicional.";
}
const OBJ = { normal: "uno", any: "uno", adjacentFoe: "uno", randomNormal: "azar", scripted: "uno", self: "usuario", allAdjacent: "todos", allAdjacentFoes: "rivales", all: "campo", allySide: "equipo", foeSide: "ladoRival", adjacentAlly: "aliado", adjacentAllyOrSelf: "aliado", allies: "equipo", allyTeam: "equipo" };
const USA = new Set(pokemon.flatMap((p) => p.m));
const movimientos = {}, faltan = [];
for (const id of [...USA].sort()) {
  const m = D.moves.get(id);
  const d = DM.get(id) ?? describir(m);
  if (!d) faltan.push(id + ": " + m.shortDesc);
  const sec = (m.secondaries ?? [m.secondary]).filter(Boolean).map((s) => ({ c: s.chance ?? 100, ...(s.status && { e: s.status }), ...(s.volatileStatus && { v: s.volatileStatus }), ...(s.boosts && { b: s.boosts }), ...(s.self?.boosts && { yo: s.self.boosts }) }));
  const x = {
    ...(m.boosts && { b: m.boosts }), ...(m.self?.boosts && { yo: m.self.boosts }), ...(m.selfBoost?.boosts && { yo: m.selfBoost.boosts }), ...(sec.length && { sec }),
    ...(m.status && { e: m.status }), ...(m.drain && { dren: m.drain[0] / m.drain[1] }), ...(m.recoil && { ret: m.recoil[0] / m.recoil[1] }),
    ...(m.multihit && { gol: m.multihit }), ...(m.heal && { cura: m.heal[0] / m.heal[1] }), ...(m.willCrit ? { crit: 4 } : m.critRatio > 1 && { crit: m.critRatio - 1 }),
    ...(m.weather && { clima: D.toID(m.weather) }), ...(m.terrain && { campo: D.toID(m.terrain) }), ...(m.selfSwitch && { cambia: 1 }), ...(m.selfdestruct && { cae: 1 }),
    ...(m.sideCondition && { lado: m.sideCondition }), ...(m.volatileStatus && { v: m.volatileStatus }), ...(m.pseudoWeather && { sala: m.pseudoWeather }),
    ...(m.overrideOffensiveStat && { con: m.overrideOffensiveStat }), ...(m.overrideOffensivePokemon && { conRival: 1 }), ...(m.overrideDefensiveStat && { contra: m.overrideDefensiveStat }),
    ...(m.damage && { fijo: m.damage === "level" ? 50 : m.damage }), ...(m.ohko && { ohko: 1 }), ...(m.hasSheerForce && { sf: 1 }), ...(m.ignoreDefensive && { ign: 1 }), ...(m.forceSwitch && { saca: 1 }),
  };
  movimientos[id] = {
    n: NM[id]?.name ?? m.name, t: TIPO[m.type], c: { Physical: "F", Special: "E", Status: "X" }[m.category], p: m.basePower, a: m.accuracy === true ? 0 : m.accuracy,
    pp: m.noPPBoosts ? m.pp : (Math.min(m.pp, 20) / 5 + 1) * 4, ...(m.priority && { pr: m.priority }), o: OBJ[m.target], d: d ?? "",
    f: Object.keys(m.flags).filter((f) => ["contact", "sound", "punch", "bite", "pulse", "bullet", "slicing", "powder", "heal", "wind", "protect", "charge", "recharge", "reflectable", "dance"].includes(f)),
    ...(Object.keys(x).length && { x }),
  };
}

// ---------- Habilidades, objetos y naturalezas ----------
const habilidades = {};
for (const id of new Set([...pokemon, ...megaDatos, ...formas].flatMap((p) => p.h))) {
  if (!DA.get(id)) faltan.push("habilidad " + id);
  habilidades[id] = { n: { auraguard: "Aura Protectora (Aura Guard)", specialorder: "Orden Especial (Special Order)" }[id] ?? NA[id]?.name ?? D.abilities.get(id).name, d: DA.get(id) ?? "" };
}
const objetos = {};
for (const i of objetosVivos) {
  const n = NI[i.id]?.name ?? i.name;
  if (i.megaStone) {
    const quien = Object.values(i.megaStone).map((x) => megaDatos.find((m) => m.id === D.toID(x))).filter(Boolean);
    objetos[i.id] = { n, g: "mega", d: `Permite megaevolucionar a ${y([...new Set(quien.map((m) => m.n))])}.`, mega: quien.map((m) => m.id) };
    continue;
  }
  let d = DI.get(i.id), g = i.isBerry ? "baya" : "otro", t;
  const resiste = i.isBerry && /Halves damage taken from a(?: supereffective)? (\w+)-type/.exec(TI[i.id]?.shortDesc ?? "");
  const sube = /Holder's (\w+)-type attacks have 1\.2/.exec(TI[i.id]?.shortDesc ?? "");
  if (resiste) { t = TIPO[resiste[1]]; g = "resiste"; d ??= `Reduce a la mitad un golpe ${t === "Normal" ? "Normal" : `muy eficaz de tipo ${t}`}. Un solo uso.`; }
  if (sube) { t = TIPO[sube[1]]; g = "tipo"; d ??= `Sus ataques de tipo ${t} pegan 1,2 veces más.`; }
  if (!d) faltan.push("objeto " + i.id);
  objetos[i.id] = { n, g, d: d ?? "", ...(t && { t }), ...(i.fling?.basePower && { lanza: i.fling.basePower }) };
}
const NAT = { hardy: "Fuerte", lonely: "Huraña", brave: "Audaz", adamant: "Firme", naughty: "Pícara", bold: "Osada", docile: "Dócil", relaxed: "Plácida", impish: "Agitada", lax: "Floja", timid: "Miedosa", hasty: "Activa", serious: "Seria", jolly: "Alegre", naive: "Ingenua", modest: "Modesta", mild: "Afable", quiet: "Mansa", bashful: "Tímida", rash: "Alocada", calm: "Serena", gentle: "Amable", sassy: "Grosera", careful: "Cauta", quirky: "Rara" };
const I = { atk: 1, def: 2, spa: 3, spd: 4, spe: 5 };
const naturalezas = Object.fromEntries(D.natures.all().map((n) => [n.id, { n: NAT[n.id], ...(n.plus && n.plus !== n.minus && { mas: I[n.plus], menos: I[n.minus] }) }]));

if (faltan.length) { throw new Error("Sin descripción:\n" + faltan.join("\n")); }
const nombres = [...pokemon, ...megaDatos].map((p) => p.n);
if (new Set(nombres).size !== nombres.length) throw new Error("Nombres repetidos: " + nombres.filter((n, i) => nombres.indexOf(n) !== i));
const salida = path.join(__dirname, "../../src/lib/champions");
fs.writeFileSync(salida + "/datos.json", JSON.stringify({ reglamento, fecha, pokemon, megas: megaDatos, formas, movimientos, habilidades, objetos, naturalezas }));
fs.writeFileSync(salida + "/lista.json", JSON.stringify({ base: pokemon.map((p) => [p.n, ...p.t]), megas: megaDatos.map((p) => [p.n, ...p.t]) }));
console.log(`${pokemon.length} Pokémon, ${megaDatos.length} megas, ${Object.keys(movimientos).length} movimientos, ${Object.keys(habilidades).length} habilidades, ${Object.keys(objetos).length} objetos`);
