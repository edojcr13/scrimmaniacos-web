/**
 * Compara src/lib/champions/calculo.ts con el simulador Pokémon Showdown en combates al azar.
 *   node comprobar.cjs <pokemon-showdown compilado> <calculo.ts empaquetado como cjs> [cantidad]
 */
const [, , PS, CALC, N = "4000"] = process.argv;
const path = require("path");
const { Battle } = require(path.resolve(PS, "dist/sim/battle"));
const C = require(path.resolve(CALC)), B = require("../../src/lib/champions/datos.json");
C.prepararCalculo(B);
const FORMATO = "gen9championsprueba"; // dist/config/formats.js: { name: "[Gen 9 Champions] Prueba", mod: "champions", ruleset: ["Adjust Level = 50"] }
let sem = 7; const rnd = () => { sem = (sem + 0x6d2b79f5) | 0; let t = Math.imul(sem ^ (sem >>> 15), 1 | sem); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, uno = (a) => a[Math.floor(rnd() * a.length)];
const K = ["hp", "atk", "def", "spa", "spd", "spe"], especies = [...B.pokemon, ...B.megas], NAT = Object.keys(B.naturalezas);
const OBJ = Object.keys(B.objetos).filter((o) => B.objetos[o].g !== "mega" && !["normalgem", "metronome"].includes(o));
const puntos = () => { const s = [0, 0, 0, 0, 0, 0]; let q = 66; while (q > 2) { const i = Math.floor(rnd() * 6), v = Math.min(q, 32 - s[i], Math.floor(rnd() * 33)); s[i] += v; q -= v; if (rnd() < 0.1) break; } return s; };
const crear = () => { const e = uno(especies.filter((x) => x.h.some((h) => !["protean", "libero", "imposter", "forecast", "mimicry"].includes(h)))); return { e, hab: uno([...e.h, ...e.h].filter((h) => !["protean", "libero", "imposter", "forecast", "mimicry"].includes(h))), obj: rnd() < 0.2 ? undefined : uno(OBJ), nat: uno(NAT), sp: puntos(), niveles: rnd() < 0.3 ? { [uno([1, 2, 3, 4])]: uno([-2, -1, 1, 2, 3]) } : {}, estado: rnd() < 0.15 ? uno(["brn", "par", "psn"]) : undefined }; };
const CL = ["sunnyday", "raindance", "sandstorm", "snowscape"], TE = ["electricterrain", "grassyterrain", "mistyterrain", "psychicterrain"];
const SALTA = new Set(["beatup", "fling", "naturalgift", "present", "counter", "mirrorcoat", "metalburst", "comeuppance", "endeavor", "spitup", "belch", "lastresort", "ficklebeam", "shellsidearm", "futuresight", "ragefist", "upperhand", "poltergeist", "steelroller", "dreameater", "burnup", "doubleshock", "aurawheel", "round", "finalgambit", "superfang", "snore", "synchronoise", "photongeyser"]);
let bien = 0, mal = 0; const fallos = new Map(), ej = [];
for (let i = 0; i < Number(N); i++) {
  const a = crear(), d = crear(), base = a.e.m ?? B.pokemon.find((p) => p.id === a.e.de).m;
  const id = uno(base.filter((m) => B.movimientos[m].c !== "X" && !SALTA.has(m) && !B.movimientos[m].x?.ohko)); if (!id) continue;
  const m = B.movimientos[id], s = { clima: rnd() < 0.3 ? uno(CL) : undefined, terreno: rnd() < 0.3 ? uno(TE) : undefined, unSolo: true, ultimo: true };
  const set = (l) => ({ species: l.e.id, ability: l.hab, item: l.obj ?? "", nature: l.nat, evs: Object.fromEntries(K.map((k, j) => [k, l.sp[j]])), ivs: Object.fromEntries(K.map((k) => [k, 31])), level: 50, moves: [id], gender: "N" });
  const bt = new Battle({ formatid: FORMATO, seed: [1, 2, 3, 4], p1: { name: "a", team: [set(a)] }, p2: { name: "b", team: [set(d)] } });
  if (bt.requestState === "teampreview") bt.makeChoices("team 1", "team 1");
  const [pa, pd] = [bt.p1.active[0], bt.p2.active[0]];
  bt.field.clearWeather(); bt.field.clearTerrain();
  // Deja a los dos como los describe la prueba, sin lo que haya pasado al entrar.
  for (const [p, l] of [[pa, a], [pd, d]]) { p.boosts = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, accuracy: 0, evasion: 0 }; for (const [k, v] of Object.entries(l.niveles)) p.boosts[K[k]] = v; p.item = l.obj ?? ""; p.itemState = { id: p.item, target: p }; p.ability = l.hab; p.status = l.estado ?? ""; p.statusState = { id: p.status, target: p }; p.hp = p.maxhp; p.volatiles = {}; p.setType(p.species.types, true); }
  if (a.e.id === "aegislash") { pa.formeChange("Aegislash-Blade"); pa.boosts = Object.assign({ atk: 0, def: 0, spa: 0, spd: 0, spe: 0, accuracy: 0, evasion: 0 }, Object.fromEntries(Object.entries(a.niveles).map(([k, v]) => [K[k], v]))); pa.ability = a.hab; }
  bt.field.weather = s.clima ?? ""; bt.field.weatherState = { id: bt.field.weather }; bt.field.terrain = s.terreno ?? ""; bt.field.terrainState = { id: bt.field.terrain };
  const real = (k) => {
    bt.randomizer = (x) => Math.floor((x * (85 + k)) / 100); bt.randomChance = () => false;
    let t = 0; const g = C.golpesDe(id, m, a);
    for (let h = 1; h <= g; h++) {
      const mv = bt.dex.getActiveMove(id); mv.hit = h; bt.activeMove = mv; bt.activePokemon = pa; bt.activeTarget = pd;
      bt.singleEvent("ModifyType", mv, null, pa, pd, mv, mv); bt.singleEvent("ModifyMove", mv, null, pa, pd, mv, mv);
      bt.runEvent("ModifyType", pa, pd, mv, mv); bt.runEvent("ModifyMove", pa, pd, mv, mv);
      if (g === 2 && a.hab === "parentalbond" && !m.x?.gol) mv.multihitType = "parentalbond";
      if (h === 1 && k === 0) { const hit = bt.runEvent("TryHit", pd, pa, mv); if (hit === false || hit === null || hit === 0) return 0; const e = mv.id && bt.singleEvent("TryImmunity", mv, {}, pd, pa, mv); if (e === false) return 0; }
      const x = bt.actions.getDamage(pa, pd, mv, true); if (!x) return 0; t += x;
      if (h === 1 && B.objetos[d.obj]?.g === "resiste") { pd.item = ""; }
    }
    pd.item = d.obj ?? ""; return t;
  };
  const la = { ...a, nat: B.naturalezas[a.nat] }, ld = { ...d, nat: B.naturalezas[d.nat] };
  const mio = C.dano(id, m, la, ld, s); let r0, r1;
  try { r0 = real(0); r1 = r0 ? real(15) : 0; } catch (e) { fallos.set("ERR " + e.message.slice(0, 60), (fallos.get("ERR " + e.message.slice(0, 60)) ?? 0) + 1); continue; }
  if ((mio?.min ?? 0) === r0 && (mio?.max ?? 0) === r1) bien++;
  else { mal++; for (const c of [id, "hab " + a.hab, "def " + d.hab, "obj " + a.obj, "objd " + d.obj]) fallos.set(c, (fallos.get(c) ?? 0) + 1); if (ej.length < 12) ej.push(`${a.e.n}[${a.hab},${a.obj},${a.estado ?? ""},${JSON.stringify(a.niveles)}] ${id} → ${d.e.n}[${d.hab},${d.obj}] ${s.clima ?? ""} ${s.terreno ?? ""}: mío ${mio?.min}-${mio?.max}, real ${r0}-${r1}`); }
}
console.log(`Coinciden ${bien} de ${bien + mal}`); console.log([...fallos].sort((a, b) => b[1] - a[1]).slice(0, 24).map((x) => x.join("×")).join(", ")); console.log(ej.join("\n"));
