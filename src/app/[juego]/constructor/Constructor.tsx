"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { borrarEquipoChampions, guardarEquipoChampions } from "@/app/acciones";
import { VentanaPersonajes } from "@/components/ElegirPersonaje";
import MarcoImagen from "@/components/champions/MarcoImagen";
import { EtiquetaTipo } from "@/components/champions/Tipos";
import type { Personaje } from "@/lib/catalogo";
import { prepararCalculo } from "@/lib/champions/calculo";
import { LLEVAS, limpiarEquipo, megaDe, nueva, revisarEquipo, revisarPieza, sugerir, type Equipo, type Formato, type Pieza } from "@/lib/champions/equipo";
import type { Base } from "@/lib/champions/tipos";
import { TIPOS } from "@/lib/practica/pokemon";
import Analista from "./Analista";
import EditorPieza from "./EditorPieza";

const BORRADOR = "sm-champions-equipo";
const vacio: Equipo = { id: null, name: "", format: "dobles", shared: false, data: [] };
const FILTROS = Object.fromEntries(TIPOS.map((t) => [t, t]));

export default function Constructor({ b, personajes, megas, mios, inicial, de, conSesion }: {
  b: Base; personajes: Personaje[]; megas: Personaje[]; mios: Equipo[]; inicial: Equipo | null; /** Quién compartió el equipo abierto. */ de: string; conSesion: boolean;
}) {
  const router = useRouter();
  const [e, setE] = useState<Equipo>(inicial ?? vacio), [sel, setSel] = useState(0), [eligiendo, setEligiendo] = useState<number | null>(null);
  const [sucio, setSucio] = useState(false), [ocupado, setOcupado] = useState(false), [msg, setMsg] = useState<{ t: string; mal?: true } | null>(null);
  prepararCalculo(b);

  // Lo que no se ha guardado vuelve al abrir de nuevo la página o al entrar con la cuenta.
  useEffect(() => {
    if (inicial) return;
    try {
      const x = JSON.parse(localStorage.getItem(BORRADOR) ?? "null") as Equipo | null;
      const data = limpiarEquipo(x?.data, b);
      if (x && data.length) {
        setE({ id: mios.some((m) => m.id === x.id) ? x.id : null, name: String(x.name ?? "").slice(0, 40), format: x.format === "individual" ? "individual" : "dobles", shared: x.shared === true, data });
        setSucio(true);
      }
    } catch { /* Sin almacenamiento, se empieza de cero. */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const recordar = (x: Equipo | null) => { try { if (x) localStorage.setItem(BORRADOR, JSON.stringify(x)); else localStorage.removeItem(BORRADOR); } catch { /* Es solo una comodidad. */ } };

  const cambiar = (x: Partial<Equipo>) => { const n = { ...e, ...x }; setE(n); setSucio(true); setMsg(null); recordar(n); };
  const pieza = (i: number, z: Pieza) => cambiar({ data: e.data.map((y, k) => (k === i ? z : y)) });
  const abrir = (x: Equipo) => {
    if (sucio && e.data.length && !window.confirm("Tienes cambios sin guardar. ¿Abrir otro equipo y perderlos?")) return;
    setE(x); setSel(0); setSucio(false); setMsg(null); recordar(null);
    window.history.replaceState(null, "", x.id ? `?equipo=${x.id}` : window.location.pathname);
  };

  const img = useMemo(() => { const m = new Map([...personajes, ...megas].map((p) => [p.n, p.img])); return (n: string) => m.get(n); }, [personajes, megas]);
  const r = useMemo(() => { prepararCalculo(b); return revisarEquipo(e.data, e.format, b); }, [e.data, e.format, b]);
  const nombre = (z: Pieza) => megaDe(z, b)?.n ?? b.pokemon.find((p) => p.id === z.id)!.n;
  const otros = (i: number) => e.data.filter((_, k) => k !== i);
  const propuesta = (id: string, i: number) => sugerir(b.pokemon.find((p) => p.id === id)!, e.format, otros(i).flatMap((z) => z.obj || []), otros(i).some((z) => megaDe(z, b)), b);

  function elegir(n: string) {
    const p = b.pokemon.find((x) => x.n === n), i = eligiendo!;
    if (!p) return;
    const data = [...e.data];
    data[i] = nueva(p);
    cambiar({ data });
    setSel(i);
    setEligiendo(null);
  }
  async function guardar(copia = false) {
    setOcupado(true);
    setMsg(null);
    try {
      const x = { ...e, name: e.name.trim() || "Mi equipo", id: copia ? null : e.id };
      const res = await guardarEquipoChampions(x);
      if (res.error) return setMsg({ t: res.error, mal: true });
      setE({ ...x, id: res.id! });
      setSucio(false);
      recordar(null);
      setMsg({ t: "Equipo guardado." });
      window.history.replaceState(null, "", `?equipo=${res.id}`);
      router.refresh();
    } catch {
      setMsg({ t: "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.", mal: true });
    } finally {
      setOcupado(false);
    }
  }
  async function borrar(x: Equipo) {
    if (!window.confirm(`¿Borrar «${x.name}»? No se puede deshacer.`)) return;
    try {
      const res = await borrarEquipoChampions(x.id!);
      if (res.error) return setMsg({ t: res.error, mal: true });
      if (e.id === x.id) { setE({ ...e, id: null }); setSucio(true); window.history.replaceState(null, "", window.location.pathname); }
      setMsg({ t: `Se borró «${x.name}».` });
      router.refresh();
    } catch {
      setMsg({ t: "No se pudo borrar. Inténtalo de nuevo.", mal: true });
    }
  }
  async function copiarEnlace() {
    const url = `${window.location.origin}/champions/constructor?equipo=${e.id}`;
    try { await navigator.clipboard.writeText(url); setMsg({ t: "Enlace copiado." }); } catch { window.prompt("Copia el enlace:", url); }
  }

  const actual = e.data[sel];
  const pendientes = e.data.map((z) => revisarPieza(z, b).length);

  return (
    <div className="space-y-8">
      {de && <p className="card p-4 text-sm">Este equipo es de <strong>{de}</strong>. Puedes cambiarlo: si lo guardas, queda como copia tuya.</p>}

      {mios.length > 0 && (
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Tus equipos</h2><button type="button" className="btn-secundario" onClick={() => abrir(vacio)}>Equipo nuevo</button></div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mios.map((m) => (
              <li key={m.id} className={`card p-3 ${m.id === e.id ? "border-acento" : ""}`}>
                <button type="button" onClick={() => abrir(m)} className="block w-full text-left">
                  <span className="block truncate font-semibold hover:text-acento">{m.name}</span>
                  <span className="text-xs text-suave">{m.format === "dobles" ? "Dobles" : "Individual"}, {m.data.length} Pokémon{m.shared ? ", compartido" : ""}</span>
                  <span className="mt-2 flex gap-1">{m.data.map((z, i) => <MarcoImagen key={i} src={img(nombre(z))} n={nombre(z)} className="size-10" />)}</span>
                </button>
                <button type="button" onClick={() => borrar(m)} className="mt-2 text-xs text-suave hover:text-red-300">Borrar</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-4 flex flex-wrap items-end gap-4">
          <div className="min-w-48 flex-1 sm:max-w-xs"><label className="label" htmlFor="nombre">Nombre del equipo</label><input id="nombre" className="input" maxLength={40} placeholder="Mi equipo" value={e.name} onChange={(ev) => cambiar({ name: ev.target.value })} /></div>
          <div><label className="label" htmlFor="formato">Formato</label><select id="formato" className="input" value={e.format} onChange={(ev) => cambiar({ format: ev.target.value as Formato })}><option value="dobles">Dobles, llevas {LLEVAS.dobles}</option><option value="individual">Individual, llevas {LLEVAS.individual}</option></select></div>
          {conSesion ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primario" disabled={ocupado || !e.data.length || (!sucio && !!e.id)} onClick={() => guardar()}>{ocupado ? "Guardando…" : "Guardar"}</button>
              {e.id && <button type="button" className="btn-secundario" disabled={ocupado} onClick={() => guardar(true)}>Guardar como nuevo</button>}
            </div>
          ) : <Link href="/login?next=/champions/constructor" className="btn-primario">Entra para guardar</Link>}
        </div>
        {conSesion && (
          <div className="mb-4 flex flex-wrap items-center gap-4 text-sm">
            <label className="flex cursor-pointer items-center gap-2 font-semibold"><input type="checkbox" className="size-5 accent-acento" checked={e.shared} onChange={(ev) => cambiar({ shared: ev.target.checked })} />Quien tenga el enlace puede verlo</label>
            {e.shared && e.id && !sucio && <button type="button" className="text-acento hover:underline" onClick={copiarEnlace}>Copiar enlace</button>}
            {e.shared && (sucio || !e.id) && <span className="text-suave">Guarda para obtener el enlace.</span>}
          </div>
        )}
        <p role="status" className={msg ? `mb-4 text-sm ${msg.mal ? "text-red-300" : "text-emerald-300"}` : "sr-only"}>{msg?.t}</p>

        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const z = e.data[i];
            if (!z) return i > e.data.length ? <li key={i} aria-hidden className="aspect-[3/4] rounded-xl border border-dashed border-borde/60" /> : (
              <li key={i}><button type="button" onClick={() => setEligiendo(i)} className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-suave/60 text-sm font-semibold text-suave hover:border-acento hover:text-texto"><span aria-hidden className="text-3xl leading-none">+</span>Agregar</button></li>
            );
            return (
              <li key={i}>
                <button type="button" aria-pressed={sel === i} onClick={() => setSel(i)} className="card flex aspect-[3/4] w-full flex-col gap-1.5 p-2 text-left hover:border-suave aria-pressed:border-acento">
                  <MarcoImagen src={img(nombre(z))} n={nombre(z)} className="w-full" />
                  <span className="line-clamp-2 text-xs leading-tight font-semibold sm:text-sm">{nombre(z)}</span>
                  {pendientes[i] > 0 && <span className="mt-auto text-xs text-acento">{pendientes[i]} por revisar</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {actual ? (
        <EditorPieza
          key={`${sel}-${actual.id}`} z={actual} b={b} img={img} usados={otros(sel).flatMap((z) => z.obj || [])}
          onCambio={(z) => pieza(sel, z)} onSugerir={() => pieza(sel, propuesta(actual.id, sel))} onCambiarPokemon={() => setEligiendo(sel)}
          onQuitar={() => { cambiar({ data: otros(sel) }); setSel(Math.max(0, sel - 1)); }}
        />
      ) : <p className="card p-6 text-center text-sm text-suave">Agrega tu primer Pokémon para empezar.</p>}

      {e.data.length > 0 && <Analista eq={e.data} f={e.format} b={b} img={img} onAplicar={(data) => cambiar({ data })} />}

      {e.data.length > 1 && (
        <section className="space-y-6">
          <h2 className="titulo">Cómo encaja tu equipo</h2>
          {r.graves.length > 0 && <div className="card border-red-500/50 p-5"><h3 className="mb-2 font-semibold">No cumple el reglamento</h3><ul className="list-disc space-y-1 pl-5 text-sm text-red-300">{r.graves.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <div className="card p-5"><h3 className="mb-3 font-semibold">Lo que combina</h3>{r.sinergias.length ? <ul className="space-y-2 text-sm">{r.sinergias.map((x) => <li key={x.a + x.b + x.porque}>{x.porque}</li>)}</ul> : <p className="text-sm text-suave">Con lo que llevan ahora, ninguno ayuda a otro. Prueba con más movimientos o cambia una habilidad.</p>}</div>
            <div className="card p-5"><h3 className="mb-3 font-semibold">Lo que choca</h3>{r.avisos.length ? <ul className="space-y-2 text-sm">{r.avisos.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="text-sm text-suave">No encontramos nada que se estorbe.</p>}</div>
          </div>
          <div className="card p-5">
            <h3 className="mb-1 font-semibold">Tipos</h3>
            <p className="mb-4 text-sm text-suave">Cuántos del equipo son débiles a cada tipo, cuántos lo aguantan y si tus ataques le pegan fuerte.</p>
            <ul className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {r.tipos.map((x) => (
                <li key={x.t} className="flex items-center gap-3">
                  <span className="w-20 shrink-0"><EtiquetaTipo t={x.t} /></span>
                  <span className={x.debiles.length > x.aguantan.length && x.debiles.length > 1 ? "text-red-300" : ""} title={x.debiles.join(", ")}>{x.debiles.length} {x.debiles.length === 1 ? "débil" : "débiles"}</span>
                  <span title={x.aguantan.join(", ")}>{x.aguantan.length} {x.aguantan.length === 1 ? "aguanta" : "aguantan"}</span>
                  {!r.cobertura.includes(x.t) && <span className="text-suave">sin ataque fuerte</span>}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {eligiendo !== null && (
        <VentanaPersonajes
          titulo={e.data[eligiendo] ? "Cambiar Pokémon" : "Agregar Pokémon"} personajes={personajes} grupos={FILTROS}
          enGrupo={(n, t) => !!b.pokemon.find((p) => p.n === n)?.t.includes(t as never)}
          bloqueado={(n) => { const num = b.pokemon.find((p) => p.n === n)?.num; return otros(eligiendo).some((z) => b.pokemon.find((p) => p.id === z.id)?.num === num); }}
          onElegir={elegir} onCerrar={() => setEligiendo(null)}
        />
      )}
    </div>
  );
}
