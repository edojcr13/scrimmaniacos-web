"use client";

import { useEffect, useMemo, useState } from "react";
import { VentanaPersonajes } from "@/components/ElegirPersonaje";
import type { DatosMoba, Heroe } from "@/lib/practica/moba";
import { Distintivo, LeyendaClases } from "./Distintivo";
import Quiz from "./Quiz";

type Lado = "u" | "r";
type Tipo = "b" | "p";
type Casilla = { s: Lado; k: Tipo; i: number };
type Tablero = Record<Lado, Record<Tipo, (string | null)[]>>;
type Estado = { d: Tablero; primero: Lado; bans: "5" | "4" | "0"; usados: Record<Lado, string[]>; sinRepetir: boolean };

const vacio = (): Tablero => ({ u: { b: [], p: [] }, r: { b: [], p: [] } });
const otro = (s: Lado): Lado => (s === "u" ? "r" : "u");
const NOMBRE = { u: "Nosotros", r: "Rival" };
const PUNTOS: Record<string, number> = { S: 30, A: 22, B: 14, C: 6, D: 0, N: 8 };
const FASES = { "5": [3, 2], "4": [2, 2], "0": [0, 0] } as const;
const y = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} y ${a.at(-1)}`);
const azar = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** Orden de torneo: bans alternados, picks 1-2-2-1, segunda ronda de bans y picks 1-2-1. */
function orden(primero: Lado, bans: Estado["bans"]): Casilla[] {
  const A = primero, B = otro(primero), [f1, f2] = FASES[bans];
  const c = { u: { b: 0, p: 0 }, r: { b: 0, p: 0 } }, o: Casilla[] = [];
  const pon = (s: Lado, k: Tipo) => o.push({ s, k, i: c[s][k]++ });
  for (let i = 0; i < f1; i++) { pon(A, "b"); pon(B, "b"); }
  [A, B, B, A, A, B].forEach((s) => pon(s, "p"));
  for (let i = 0; i < f2; i++) { pon(B, "b"); pon(A, "b"); }
  [B, A, A, B].forEach((s) => pon(s, "p"));
  return o;
}

/** Reparte héroes en líneas con el menor desajuste; null si alguno se queda sin línea. */
function encajar(hs: Heroe[], lineas: string[]) {
  let mejor: { m: Record<string, string>; c: number } | null = null;
  const ir = (i: number, m: Record<string, string>, c: number) => {
    if (mejor && c >= mejor.c) return;
    if (i === hs.length) { mejor = { m: { ...m }, c }; return; }
    hs[i].l.forEach((l, k) => { if (lineas.includes(l) && !m[l]) ir(i + 1, { ...m, [l]: hs[i].n }, c + k); });
  };
  ir(0, {}, 0);
  return (mejor as { m: Record<string, string>; c: number } | null)?.m ?? null;
}

export default function Draft({ datos, lineas, clave }: { datos: DatosMoba; lineas: Record<string, string>; clave: string }) {
  const H = useMemo(() => new Map(datos.heroes.map((h) => [h.n, h])), [datos]);
  const ids = useMemo(() => Object.keys(lineas), [lineas]);
  const [e, setE] = useState<Estado>({ d: vacio(), primero: "u", bans: "5", usados: { u: [], r: [] }, sinRepetir: datos.sinRepetir });
  const [historial, setHistorial] = useState<Estado[]>([]);
  const [sel, setSel] = useState<Casilla | null>(null);
  const [q, setQ] = useState("");
  const [linea, setLinea] = useState("");
  const [aviso, setAviso] = useState("");
  const [ventana, setVentana] = useState(false);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(`draft-${clave}`) ?? "null");
      if (g?.d?.u?.b && g?.d?.r?.p && g.usados && g.bans in FASES) {
        // Un héroe que ya no está en la lista deja su casilla libre.
        for (const s of ["u", "r"] as const) for (const k of ["b", "p"] as const) g.d[s][k] = g.d[s][k].map((n: string | null) => (n && H.has(n) ? n : null));
        setE(g);
      }
    } catch { /* sin almacenamiento o dato dañado: se empieza de cero */ }
    setListo(true);
  }, [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (listo) try { localStorage.setItem(`draft-${clave}`, JSON.stringify(e)); } catch { /* sin almacenamiento */ } }, [e, listo, clave]);

  const cambiar = (n: Estado) => { setHistorial((h) => [...h.slice(-40), e]); setE(n); setSel(null); setVentana(false); setAviso(""); };
  const lista = (s: Lado, k: Tipo) => e.d[s][k].filter((x): x is string => !!x && H.has(x));
  const heroes = (s: Lado) => lista(s, "p").map((n) => H.get(n)!);
  const nBans = FASES[e.bans][0] + FASES[e.bans][1];
  const turno = sel ?? orden(e.primero, e.bans).find((c) => !e.d[c.s][c.k][c.i]);
  const completo = heroes("u").length === 5 && heroes("r").length === 5;

  const libre = (n: string, c?: Casilla) => {
    if (!c) return false;
    if (["u", "r"].some((s) => lista(s as Lado, "p").includes(n) || (nBans > 0 && lista(s as Lado, "b").includes(n)))) return false;
    return !e.sinRepetir || (c.k === "p" ? !e.usados[c.s].includes(n) : !e.usados[otro(c.s)].includes(n));
  };
  const elegir = (n: string) => {
    if (!turno || !libre(n, turno)) return;
    const d = structuredClone(e.d);
    d[turno.s][turno.k][turno.i] = n;
    for (const s of ["u", "r"] as const) for (const k of ["b", "p"] as const) d[s][k] = Array.from(d[s][k], (x) => x ?? null);
    cambiar({ ...e, d });
    setQ("");
  };

  const sugerencias = (() => {
    if (!turno || (completo && !sel)) return [];
    const pick = turno.k === "p";
    const mios = heroes(turno.s).filter((h) => h.n !== e.d[turno.s][turno.k][turno.i]);
    const suyos = heroes(otro(turno.s));
    return datos.heroes.flatMap((h) => {
      if (!libre(h.n, turno) || (linea && !h.l.includes(linea))) return [];
      let p = PUNTOS[h.tier] + (h.wr ? (h.wr - 50) * 1.5 : 0);
      const r: string[] = [];
      const equipo = pick ? mios : suyos;
      const rivales = pick ? suyos : mios;
      if (equipo.length >= 5 || !encajar([...equipo, h], ids)) return [];
      const gana = rivales.filter((x) => h.contra.includes(x.n)).map((x) => x.n);
      const pierde = rivales.filter((x) => h.por.includes(x.n)).map((x) => x.n);
      p += (gana.length - (pick ? pierde.length : 0)) * 11;
      if (gana.length) r.push(`${pick ? "Castiga a" : "Amenaza a"} ${y(gana)}`);
      if (pick) {
        if (mios.length > 1) {
          if (h.d === "M" && !mios.some((x) => x.d === "M")) { p += 8; r.push("Aporta daño mágico"); }
          if (h.d === "F" && !mios.some((x) => x.d === "F")) { p += 8; r.push("Aporta daño físico"); }
          if (h.frente && !mios.some((x) => x.frente)) { p += 8; r.push("Da primera línea"); }
          if (h.control && mios.filter((x) => x.control).length < 2) { p += 4; r.push("Suma control"); }
        } else if (h.l.length > 1) { p += 4; r.push("Juega varias líneas y esconde tu plan"); }
        if (pierde.length) r.push(`Cuidado con ${y(pierde)}`);
      }
      if (!r.length) r.push(h.tier === "S" ? "De lo más fuerte ahora" : "Opción sólida");
      return [{ h, p, r: r.slice(0, 3) }];
    }).sort((a, b) => b.p - a.p).slice(0, 6);
  })();

  const lado = (s: Lado) => {
    const m = encajar(heroes(s), ids);
    const casilla = (k: Tipo, i: number) => {
      const n = e.d[s][k][i], activa = turno?.s === s && turno.k === k && turno.i === i;
      const l = n && k === "p" && m ? ids.find((x) => m[x] === n) : undefined;
      return (
        <button
          key={k + i} onClick={() => { setSel({ s, k, i }); setVentana(true); }} aria-pressed={activa}
          aria-label={`${k === "b" ? "Ban" : "Pick"} ${i + 1} de ${NOMBRE[s]}: ${n ?? "vacío"}`}
          className={`${k === "b" ? "flex min-h-15 flex-col items-center justify-center gap-1 px-0.5 py-1 text-[0.6875rem] leading-tight" : "flex min-h-14 w-full items-center justify-between gap-2 px-2 text-left sm:px-3"} min-w-0 rounded-md font-semibold ${n ? (k === "b" ? "bg-black/60 text-white/80 line-through" : "bg-white text-black") : "bg-black/35 text-white/80"} ${activa ? "outline-3 -outline-offset-1 outline-white" : ""}`}
        >
          {n && <Distintivo p={H.get(n) ?? { n }} size={k === "p" ? 48 : 36} />}
          <span className={k === "p" ? "min-w-0 flex-1 font-rotulo text-base leading-tight font-bold wrap-anywhere sm:text-xl" : "wrap-anywhere"}>{n ?? (k === "b" ? "Ban" : `Pick ${i + 1}`)}{l && <span className="block font-sans text-xs font-medium sm:hidden">{lineas[l]}</span>}</span>
          {l && <span className="hidden shrink-0 text-xs sm:inline">{lineas[l]}</span>}
        </button>
      );
    };
    return (
      <div className={`min-w-0 space-y-2 p-3 sm:p-5 ${s === "u" ? "bg-blue-700" : "bg-red-700"}`}>
        <h2 className="font-display text-base font-bold sm:text-xl">{NOMBRE[s]}</h2>
        {nBans > 0 && <div className="grid grid-cols-3 gap-1 sm:grid-cols-5">{Array.from({ length: nBans }, (_, i) => casilla("b", i))}</div>}
        {Array.from({ length: 5 }, (_, i) => casilla("p", i))}
      </div>
    );
  };

  const u = heroes("u"), r = heroes("r");
  const favor = u.flatMap((a) => r.filter((b) => a.contra.includes(b.n)).map((b) => [a.n, b.n]));
  const contra = r.flatMap((a) => u.filter((b) => a.contra.includes(b.n)).map((b) => [a.n, b.n]));
  const alertas: string[] = [];
  if (u.length >= 3) {
    if (!u.some((h) => h.d !== "F")) alertas.push("No hay daño mágico: el rival puede comprar solo defensa física.");
    if (!u.some((h) => h.d !== "M")) alertas.push("No hay daño físico: el rival puede comprar solo defensa mágica.");
    if (!u.some((h) => h.frente)) alertas.push("Falta primera línea que aguante el inicio.");
    if (u.filter((h) => h.control).length < 2) alertas.push("Poco control para iniciar o frenar una entrada.");
    if (!encajar(u, ids)) alertas.push("Dos héroes compiten por la misma línea.");
  }
  const conImagenes = datos.heroes.some((h) => h.img);
  const vistos = datos.heroes.filter((h) => h.n.toLowerCase().includes(q.trim().toLowerCase()) && (!linea || h.l.includes(linea)))
    .sort((a, b) => PUNTOS[b.tier] - PUNTOS[a.tier] || a.n.localeCompare(b.n));

  const copiar = async () => {
    const t = (s: Lado) => `${NOMBRE[s]}\nPicks: ${lista(s, "p").join(", ") || "ninguno"}${nBans ? `\nBans: ${lista(s, "b").join(", ") || "ninguno"}` : ""}`;
    try { await navigator.clipboard.writeText(`${t("u")}\n\n${t("r")}`); setAviso("Draft copiado."); } catch { setAviso("Tu navegador no permitió copiar."); }
  };
  const cerrar = () => cambiar({ ...e, d: vacio(), usados: { u: [...e.usados.u, ...lista("u", "p")], r: [...e.usados.r, ...lista("r", "p")] } });

  const conCounters = useMemo(() => datos.heroes.filter((h) => h.por.length > 1), [datos]);
  const generar = () => {
    const h = azar(conCounters), bien = azar(h.por), opciones = [bien];
    while (opciones.length < 4) { const x = azar(datos.heroes).n; if (x !== h.n && !opciones.includes(x) && !h.por.includes(x)) opciones.push(x); }
    return { sujeto: h.n, texto: `El rival toma ${h.n}. ¿Con quién respondes?`, opciones: opciones.sort(() => Math.random() - 0.5), correctas: h.por, explicacion: `A ${h.n} lo castigan ${y(h.por)}.` };
  };

  const quitar = () => { if (!sel) return; const d = structuredClone(e.d); d[sel.s][sel.k][sel.i] = null; cambiar({ ...e, d }); };

  return (
    <div className="space-y-10">
      {ventana && sel && (
        <VentanaPersonajes
          titulo={`${sel.k === "b" ? "Ban" : "Pick"} ${sel.i + 1}, ${NOMBRE[sel.s].toLowerCase()}`} personajes={datos.heroes}
          grupos={lineas} enGrupo={(n, l) => !!H.get(n)?.l.includes(l)} bloqueado={(n) => !libre(n, sel)}
          extra={e.d[sel.s][sel.k][sel.i] && <button type="button" className="btn-peligro sm:ml-auto" onClick={quitar}>Quitar a {e.d[sel.s][sel.k][sel.i]}</button>}
          onElegir={elegir} onCerrar={() => { setVentana(false); setSel(null); }}
        />
      )}
      <section>
        <div className="grid grid-cols-2 overflow-hidden rounded-t-xl text-white">{lado("u")}{lado("r")}</div>
        <div className="card flex flex-wrap items-center gap-3 rounded-t-none p-4">
          <p className="mr-auto font-semibold" role="status">{aviso || (completo && !sel ? "Draft completo" : turno ? `Turno: ${NOMBRE[turno.s]}, ${turno.k === "b" ? "ban" : "pick"} ${turno.i + 1}` : "")}</p>
          <button className="btn-secundario" disabled={!historial.length} onClick={() => { setE(historial.at(-1)!); setHistorial(historial.slice(0, -1)); setSel(null); }}>Deshacer</button>
          <button className="btn-secundario" onClick={copiar}>Copiar</button>
          {completo && e.sinRepetir && <button className="btn-primario" onClick={cerrar}>Siguiente partida</button>}
          <button className="btn-secundario" onClick={() => cambiar({ ...e, d: vacio() })}>Limpiar</button>
        </div>
      </section>

      {sugerencias.length > 0 && turno && (
        <section>
          <h2 className="titulo mb-4">{turno.k === "b" ? "Bans" : "Picks"} sugeridos para {turno.s === "u" ? "nosotros" : "el rival"}</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {sugerencias.map(({ h, r: razones }) => (
              <button key={h.n} onClick={() => elegir(h.n)} className="card p-4 text-left hover:border-acento">
                <span className="flex items-center gap-3 font-rotulo text-xl leading-tight font-bold"><Distintivo p={h} size={56} />{h.n}</span>
                <span className="mt-1 block text-xs text-suave">{h.l.map((l) => lineas[l]).join(", ")}, tier {h.tier}{h.wr && `, ${h.wr.toFixed(1)} %`}</span>
                {razones.map((x) => <span key={x} className="mt-1 block text-sm">{x}</span>)}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-10 lg:grid-cols-[2fr_1fr]">
        <section>
          <h2 className="titulo mb-4">Héroes</h2>
          <div className="mb-4 flex flex-wrap gap-2">
            <input type="search" value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Buscar héroe" aria-label="Buscar héroe" className="input sm:w-52" />
            {["", ...ids].map((l) => (
              <button key={l} aria-pressed={linea === l} onClick={() => setLinea(l)} className={`rounded-lg px-3 py-2 text-sm ${linea === l ? "bg-acento font-semibold text-black" : "bg-white/5 text-suave hover:text-texto"}`}>{l ? lineas[l] : "Todas"}</button>
            ))}
          </div>
          <LeyendaClases usadas={datos.heroes.flatMap((h) => (h.clase ? [h.clase] : []))} />
          <div className={conImagenes ? "grid grid-cols-4 gap-1.5 sm:grid-cols-6" : "grid grid-cols-2 gap-1.5 sm:grid-cols-3"}>
            {vistos.map((h) => (
              <button key={h.n} disabled={!libre(h.n, turno)} onClick={() => elegir(h.n)} className={`flex rounded-md bg-panel text-sm font-semibold hover:bg-white/10 disabled:line-through disabled:opacity-35 ${conImagenes ? "flex-col items-center gap-1 p-2 text-center text-xs leading-tight" : "min-h-11 items-center justify-between gap-2 px-3 text-left"}`}>
                <Distintivo p={h} size={conImagenes ? 60 : 32} /><span className="min-w-0 flex-1 wrap-anywhere">{h.n}</span><span className="text-xs text-suave">{h.tier === "N" ? "nuevo" : h.tier}</span>
              </button>
            ))}
          </div>
          {!vistos.length && <p className="text-sm text-suave">Ningún héroe coincide.</p>}
        </section>

        <aside className="space-y-8">
          <section className="space-y-3 text-sm">
            <h2 className="titulo">Lectura del draft</h2>
            {!u.length && !r.length && <p className="text-suave">Pon algunos picks y verás quién tiene ventaja.</p>}
            {favor.length > 0 && <div><h3 className="font-semibold text-blue-300">A favor</h3>{favor.map(([a, b]) => <p key={a + b}>{a} castiga a {b}</p>)}</div>}
            {contra.length > 0 && <div><h3 className="font-semibold text-red-300">En contra</h3>{contra.map(([a, b]) => <p key={a + b}>{a} castiga a {b}</p>)}</div>}
            {alertas.length > 0 && <div><h3 className="font-semibold text-acento">Por corregir</h3>{alertas.map((a) => <p key={a}>{a}</p>)}</div>}
          </section>
          <section className="space-y-4">
            <h2 className="titulo">Reglas</h2>
            <div><label className="label" htmlFor="primero">Primer pick</label>
              <select id="primero" className="input" value={e.primero} onChange={(ev) => cambiar({ ...e, primero: ev.target.value as Lado })}><option value="u">Nosotros</option><option value="r">Rival</option></select></div>
            <div><label className="label" htmlFor="bans">Bans por equipo</label>
              <select id="bans" className="input" value={e.bans} onChange={(ev) => {
                const bans = ev.target.value as Estado["bans"], n = FASES[bans][0] + FASES[bans][1], d = structuredClone(e.d);
                d.u.b = d.u.b.slice(0, n); d.r.b = d.r.b.slice(0, n); cambiar({ ...e, bans, d });
              }}><option value="5">5 (3 + 2)</option><option value="4">4 (2 + 2)</option><option value="0">Sin bans</option></select></div>
            <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
              <input type="checkbox" className="size-5 accent-acento" checked={e.sinRepetir} onChange={(ev) => cambiar({ ...e, sinRepetir: ev.target.checked })} />
              No repetir héroes en la serie
            </label>
            {e.usados.u.length + e.usados.r.length > 0 && (
              <div className="space-y-1 text-sm"><p><b>Ya usamos:</b> {y(e.usados.u)}</p><p><b>Ya usó el rival:</b> {y(e.usados.r)}</p>
                <button className="btn-secundario mt-2" onClick={() => cambiar({ ...e, d: vacio(), usados: { u: [], r: [] } })}>Nueva serie</button></div>
            )}
          </section>
        </aside>
      </div>

      <Quiz titulo="Entrena tus counters" intro="Te damos el pick del rival y eliges la mejor respuesta." generar={generar} icono={(n, size) => <Distintivo p={H.get(n) ?? { n }} size={size} />} />

      <footer className="space-y-1 text-xs text-suave">
        {datos.notas.map((n) => <p key={n}>{n}</p>)}
        <p>Fuentes: {datos.fuentes.map((f, i) => <span key={f.url}>{i > 0 && ", "}<a href={f.url} target="_blank" rel="noreferrer" className="underline">{f.texto}</a></span>)}.</p>
      </footer>
    </div>
  );
}
