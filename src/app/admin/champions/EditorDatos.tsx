"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { guardarDatoChampions } from "@/app/acciones";
import { clave } from "@/lib/catalogo";
import type { Clase, Edicion } from "@/lib/champions/ediciones";
import { ESTADISTICAS, type Categoria, type Seis } from "@/lib/champions/tipos";
import { TIPOS, type Tipo } from "@/lib/practica/pokemon";

type Opcion = { id: string; n: string };
export type Dato = {
  id: string; n: string; d?: string; editado: boolean; edicion: Edicion;
  s?: Seis; t?: Tipo[]; h?: string[]; m?: string[]; mega?: boolean; c?: Categoria; p?: number; a?: number; pr?: number; tm?: Tipo;
};

/** Elige varios elementos escribiendo su nombre. */
function Varios({ etiqueta, ids, onCambio, opciones, max }: { etiqueta: string; ids: string[]; onCambio: (v: string[]) => void; opciones: Opcion[]; max?: number }) {
  const [q, setQ] = useState("");
  const de = new Map(opciones.map((o) => [o.id, o.n])), lista = `op-${clave(etiqueta).replace(/\W+/g, "-")}`;
  const escribir = (v: string) => { const o = opciones.find((x) => clave(x.n) === clave(v)); if (o) { if (!ids.includes(o.id)) onCambio([...ids, o.id]); setQ(""); } else setQ(v); };
  return (
    <div>
      <p className="label">{etiqueta}</p>
      <div className="flex flex-wrap items-center gap-2">
        {ids.map((i) => <button key={i} type="button" onClick={() => onCambio(ids.filter((x) => x !== i))} aria-label={`Quitar ${de.get(i)}`} className="rounded-lg bg-white/5 px-3 py-1.5 text-sm hover:bg-red-500/20">{de.get(i)} <span aria-hidden className="text-suave">✕</span></button>)}
        {(!max || ids.length < max) && <><input list={lista} className="input w-52" placeholder="Escribe el nombre" aria-label={`Agregar a ${etiqueta}`} value={q} onChange={(e) => escribir(e.target.value)} /><datalist id={lista}>{opciones.filter((o) => !ids.includes(o.id)).map((o) => <option key={o.id} value={o.n} />)}</datalist></>}
      </div>
    </div>
  );
}

function Ventana({ clase, x, habilidades, movimientos, onCerrar }: { clase: Clase; x: Dato; habilidades: Opcion[]; movimientos: Opcion[]; onCerrar: (aviso?: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const e = x.edicion;
  const [s, setS] = useState<Seis>(e.s ?? x.s ?? [1, 1, 1, 1, 1, 1]), [t, setT] = useState<Tipo[]>(e.t ?? x.t ?? []), [h, setH] = useState(e.h ?? x.h ?? []);
  const [mas, setMas] = useState(e.mas ?? []), [menos, setMenos] = useState(e.menos ?? []), [nota, setNota] = useState(e.nota ?? ""), [oculto, setOculto] = useState(!!e.oculto);
  const [tm, setTm] = useState<Tipo>(e.tm ?? x.tm ?? "Normal"), [c, setC] = useState<Categoria>(e.c ?? x.c ?? "F"), [p, setP] = useState(e.p ?? x.p ?? 0), [a, setA] = useState(e.a ?? x.a ?? 100), [pr, setPr] = useState(e.pr ?? x.pr ?? 0), [d, setD] = useState(e.d ?? x.d ?? "");
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState("");
  useEffect(() => { ref.current?.showModal(); }, []);

  /** Guarda solo lo que cambia respecto al dato original. */
  function cambios() {
    const dif = <T,>(v: T, o: T) => (JSON.stringify(v) === JSON.stringify(o) ? undefined : v), oc = oculto || undefined;
    if (clase === "pokemon") return { s: dif(s, x.s!), t: dif(t, x.t!), h: dif(h, x.h!), mas, menos, nota: nota.trim() || undefined, oculto: oc };
    if (clase === "movimiento") return { tm: dif(tm, x.tm!), c: dif(c, x.c!), p: dif(p, x.p!), a: dif(a, x.a!), pr: dif(pr, x.pr ?? 0), d: dif(d.trim(), x.d!), oculto: oc };
    return { d: dif(d.trim(), x.d!), oculto: oc };
  }
  async function guardar(datos: object | null, aviso: string) {
    setOcupado(true);
    setError("");
    try {
      const r = await guardarDatoChampions(clase, x.id, datos);
      if (r.error) throw new Error(r.error);
      onCerrar(aviso);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
      setOcupado(false);
    }
  }
  /** Mientras se escribe, el campo puede quedar vacío; el rango lo valida el propio formulario. */
  const num = (v: string) => (v === "" ? NaN : Number(v)), ver = (v: number) => (Number.isNaN(v) ? "" : v);

  return (
    <dialog ref={ref} onClose={() => onCerrar()} aria-label={`Editar ${x.n}`} className="m-auto max-h-[92dvh] w-[min(42rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-borde bg-panel p-0 text-texto backdrop:bg-black/75">
      <form className="space-y-5 p-5 sm:p-6" onSubmit={(ev) => { ev.preventDefault(); guardar(cambios(), `${x.n} quedó guardado.`); }}>
        <div className="flex items-start justify-between gap-4"><h2 className="titulo">{x.n}</h2><button type="button" className="btn-secundario" onClick={() => ref.current?.close()}>Cerrar</button></div>
        {clase === "pokemon" && (
          <>
            <fieldset><legend className="label">Estadísticas base</legend>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">{ESTADISTICAS.map((n, i) => <label key={n} className="text-xs text-suave">{n}<input type="number" min={1} max={255} required className="input mt-1" value={ver(s[i])} onChange={(ev) => setS(s.map((v, k) => (k === i ? num(ev.target.value) : v)) as Seis)} /></label>)}</div></fieldset>
            <div className="grid grid-cols-2 gap-4">
              <label className="label">Primer tipo<select className="input mt-1" value={t[0]} onChange={(ev) => setT([ev.target.value as Tipo, ...t.slice(1).filter((y) => y !== ev.target.value)])}>{TIPOS.map((y) => <option key={y}>{y}</option>)}</select></label>
              <label className="label">Segundo tipo<select className="input mt-1" value={t[1] ?? ""} onChange={(ev) => setT(ev.target.value ? [t[0], ev.target.value as Tipo] : [t[0]])}><option value="">Ninguno</option>{TIPOS.filter((y) => y !== t[0]).map((y) => <option key={y}>{y}</option>)}</select></label>
            </div>
            <Varios etiqueta="Habilidades" ids={h} onCambio={setH} opciones={habilidades} max={3} />
            {!x.mega && <>
              <Varios etiqueta="Movimientos que le faltan" ids={mas} onCambio={setMas} opciones={movimientos.filter((o) => !x.m!.includes(o.id))} />
              <Varios etiqueta="Movimientos que no debería tener" ids={menos} onCambio={setMenos} opciones={movimientos.filter((o) => x.m!.includes(o.id))} />
            </>}
            <label className="label">Nota para los jugadores<textarea className="input mt-1 min-h-24 normal-case" maxLength={600} value={nota} onChange={(ev) => setNota(ev.target.value)} /></label>
          </>
        )}
        {clase === "movimiento" && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <label className="label">Tipo<select className="input mt-1" value={tm} onChange={(ev) => setTm(ev.target.value as Tipo)}>{TIPOS.map((y) => <option key={y}>{y}</option>)}</select></label>
            <label className="label">Categoría<select className="input mt-1" value={c} onChange={(ev) => setC(ev.target.value as Categoria)}><option value="F">Físico</option><option value="E">Especial</option><option value="X">Estado</option></select></label>
            <label className="label">Potencia<input type="number" min={0} max={250} className="input mt-1" required value={ver(p)} onChange={(ev) => setP(num(ev.target.value))} /></label>
            <label className="label">Precisión, 0 si no falla<input type="number" min={0} max={100} className="input mt-1" required value={ver(a)} onChange={(ev) => setA(num(ev.target.value))} /></label>
            <label className="label">Prioridad<input type="number" min={-7} max={5} className="input mt-1" required value={ver(pr)} onChange={(ev) => setPr(num(ev.target.value))} /></label>
          </div>
        )}
        {clase !== "pokemon" && <label className="label">Efecto<textarea className="input mt-1 min-h-24 normal-case" required maxLength={300} value={d} onChange={(ev) => setD(ev.target.value)} /></label>}
        {(clase === "habilidad" || clase === "objeto" || clase === "movimiento") && <p className="text-xs text-suave">Cambiar el texto del efecto no cambia cómo lo calcula el motor.</p>}
        {clase !== "habilidad" && <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5 accent-acento" checked={oculto} onChange={(ev) => setOculto(ev.target.checked)} />No está disponible en el reglamento</label>}
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <div className="flex flex-wrap gap-3 border-t border-borde pt-5">
          <button className="btn-primario" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
          {x.editado && <button type="button" className="btn-secundario" disabled={ocupado} onClick={() => guardar(null, `${x.n} volvió a sus datos originales.`)}>Volver a los datos originales</button>}
        </div>
      </form>
    </dialog>
  );
}

export default function EditorDatos({ clase, lista, inicial, habilidades, movimientos }: { clase: Clase; lista: Dato[]; inicial: string; habilidades: Opcion[]; movimientos: Opcion[] }) {
  const router = useRouter();
  const [q, setQ] = useState(inicial), [solo, setSolo] = useState(false), [abierto, setAbierto] = useState<Dato | null>(null), [aviso, setAviso] = useState("");
  const vistos = lista.filter((x) => clave(x.n).includes(clave(q)) && (!solo || x.editado));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <input type="search" className="input sm:w-72" placeholder="Buscar" aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5 accent-acento" checked={solo} onChange={(e) => setSolo(e.target.checked)} />Solo los corregidos</label>
      </div>
      <p role="status" className={aviso ? "text-sm text-emerald-300" : "sr-only"}>{aviso}</p>
      <ul className="card divide-y divide-borde">
        {vistos.slice(0, 80).map((x) => (
          <li key={x.id} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
            <div className="min-w-0"><span className="font-semibold">{x.n}</span>{x.editado && <span className="ml-2 text-xs text-acento">{x.edicion.oculto ? "No disponible" : "Corregido"}</span>}{x.d && <p className="truncate text-suave">{x.d}</p>}</div>
            <button type="button" className="btn-secundario" onClick={() => { setAviso(""); setAbierto(x); }}>Editar</button>
          </li>
        ))}
        {!vistos.length && <li className="p-6 text-center text-sm text-suave">Nada coincide.</li>}
      </ul>
      {vistos.length > 80 && <p className="text-sm text-suave">Se muestran 80 de {vistos.length}. Escribe un nombre para encontrar los demás.</p>}
      {abierto && <Ventana key={abierto.id} clase={clase} x={abierto} habilidades={habilidades} movimientos={movimientos} onCerrar={(t) => { setAbierto(null); if (t) { setAviso(t); router.refresh(); } }} />}
    </div>
  );
}
