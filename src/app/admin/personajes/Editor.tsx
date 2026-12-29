"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { borrarPersonaje, guardarDatosPersonaje, guardarImagenes } from "@/app/acciones";
import { VentanaPersonajes } from "@/components/ElegirPersonaje";
import { Distintivo } from "@/components/practica/Distintivo";
import Recorte from "@/components/Recorte";
import { TIERS, buscador, type DatosHeroe, type DatosPokemon, type Personaje } from "@/lib/catalogo";
import { JUEGOS } from "@/lib/labels";
import { CLASES, type Clase } from "@/lib/practica/moba";
import { TIPOS, type Tipo } from "@/lib/practica/pokemon";
import type { Juego } from "@/lib/types";
import { ladoDe, borrarSubidas, subir } from "./imagen";

export type Completo = Personaje & { heroe?: DatosHeroe; pokemon?: DatosPokemon; agregado: boolean; cambiado: boolean };

const TIER: Record<string, string> = { S: "S, de lo más fuerte", A: "A", B: "B", C: "C", D: "D", N: "Nuevo, sin clasificar" };

function Cruces({ titulo, ayuda, valor, onCambio, personajes }: { titulo: string; ayuda: string; valor: string[]; onCambio: (v: string[]) => void; personajes: Personaje[] }) {
  const [abierta, setAbierta] = useState(false);
  const buscar = useMemo(() => buscador(personajes), [personajes]);
  return (
    <div>
      <p className="font-semibold">{titulo}</p>
      <p className="mb-2 text-sm text-suave">{ayuda}</p>
      <div className="flex flex-wrap items-center gap-2">
        {valor.map((n) => (
          <button key={n} type="button" onClick={() => onCambio(valor.filter((x) => x !== n))} aria-label={`Quitar a ${n}`} className="flex items-center gap-2 rounded-lg bg-white/5 py-1 pr-3 pl-1 text-sm hover:bg-red-500/20">
            <Distintivo p={buscar(n)} size={28} />{n}<span aria-hidden className="text-suave">✕</span>
          </button>
        ))}
        <button type="button" className="btn-secundario" onClick={() => setAbierta(true)}>Agregar</button>
      </div>
      {abierta && (
        <VentanaPersonajes
          titulo={titulo} personajes={personajes.filter((p) => !valor.includes(p.n))} onCerrar={() => setAbierta(false)}
          onElegir={(n) => { onCambio([...valor, n]); setAbierta(false); }}
        />
      )}
    </div>
  );
}

/** Ventana para crear o corregir a un personaje y ponerle imagen. */
export default function Editor({ juego, personaje, personajes, onCerrar, onListo }: {
  juego: Juego; personaje: Completo | null; personajes: Personaje[]; onCerrar: () => void; onListo: (texto: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { roles, personajes: plural } = JUEGOS[juego];
  const esPokemon = juego === "champions";
  const [nombre, setNombre] = useState(personaje?.n ?? "");
  const [h, setH] = useState<DatosHeroe>(personaje?.heroe ?? { l: [Object.keys(roles)[0] ?? ""], tier: "N", d: "F", frente: false, control: false, por: [], contra: [] });
  const [p, setP] = useState<DatosPokemon>(personaje?.pokemon ?? { t1: "Normal", t2: "" });
  const [foto, setFoto] = useState<ImageBitmap | null>(null);
  const [nueva, setNueva] = useState<{ blob: Blob; url: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [inicial] = useState(() => JSON.stringify([h, p]));
  const tocado = JSON.stringify([h, p]) !== inicial;
  const otros = personajes.filter((x) => x.n !== personaje?.n);

  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => () => { if (nueva) URL.revokeObjectURL(nueva.url); }, [nueva]);

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const a = e.target.files?.[0];
    e.target.value = "";
    if (!a) return;
    setError("");
    try { setFoto(await createImageBitmap(a)); } catch { setError("No se pudo abrir la imagen. Usa JPG, PNG o WebP."); }
  }

  /** Corre un guardado y cierra la ventana si salió bien. */
  async function correr(tarea: () => Promise<{ error?: string }>, texto: string) {
    setOcupado(true);
    setError("");
    try {
      const { error: fallo } = await tarea();
      if (fallo) throw new Error(fallo);
      onListo(texto);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
      setOcupado(false);
    }
  }

  const guardar = () => correr(async () => {
    const n = nombre.trim();
    if (!personaje || tocado) {
      const r = await guardarDatosPersonaje(juego, n, esPokemon ? p : h, !personaje);
      if (r.error) return r;
    }
    if (nueva) {
      const ruta = await subir(juego, nueva.blob);
      const r = await guardarImagenes(juego, [{ nombre: n, ruta }]);
      if (r.error) { await borrarSubidas([ruta]); return r; }
    }
    return {};
  }, `${nombre.trim()} quedó guardado.`);

  const vista: Personaje = { n: nombre, img: nueva?.url ?? personaje?.img, ...(esPokemon ? p : { clase: h.clase }) };
  const linea = (l: string, si: boolean) => setH({ ...h, l: si ? [...h.l, l] : h.l.filter((x) => x !== l) });

  return (
    <dialog
      ref={ref} onClose={onCerrar} aria-label={personaje ? `Editar a ${personaje.n}` : `Agregar ${esPokemon ? "Pokémon" : "héroe"}`}
      className="m-auto max-h-[92dvh] w-[min(40rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-borde bg-panel p-0 text-texto backdrop:bg-black/75"
    >
      <div className="space-y-6 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 className="titulo">{personaje?.n ?? (esPokemon ? "Nuevo Pokémon" : "Nuevo héroe")}</h2>
          <button type="button" className="btn-secundario" onClick={() => ref.current?.close()}>Cerrar</button>
        </div>

        {foto ? (
          <Recorte
            key={`${foto.width}x${foto.height}`} foto={foto} lado={ladoDe(juego)} tipo="image/webp" ocupado={false} onCancelar={() => setFoto(null)} onError={setError}
            onGuardar={(blob) => { setNueva({ blob, url: URL.createObjectURL(blob) }); setFoto(null); }}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-5">
              <Distintivo p={vista} size={96} />
              <div className="flex flex-wrap gap-3">
                <input id="imagen" type="file" accept="image/png,image/jpeg,image/webp" onChange={elegir} disabled={ocupado} className="peer sr-only" />
                <label htmlFor="imagen" className="btn-secundario cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-acento">{vista.img ? "Cambiar imagen" : "Poner imagen"}</label>
                {personaje?.img && !nueva && (
                  <button type="button" disabled={ocupado} className="btn text-suave hover:text-texto" onClick={() => correr(() => guardarImagenes(juego, [{ nombre: personaje.n, ruta: null }]), `Se quitó la imagen de ${personaje.n}.`)}>Quitar imagen</button>
                )}
              </div>
            </div>

            {!personaje && (
              <div><label className="label" htmlFor="nombre">Nombre</label><input id="nombre" className="input" maxLength={40} value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
            )}

            {esPokemon && personaje && !personaje.agregado ? (
              <p className="text-sm text-suave">Sus tipos, estadísticas, habilidades y movimientos se editan en <Link href={`/admin/champions?q=${encodeURIComponent(personaje.n)}`} className="text-acento hover:underline">Datos de Champions</Link>.</p>
            ) : esPokemon ? (
              <div className="grid grid-cols-2 gap-4">
                <div><label className="label" htmlFor="t1">Primer tipo</label>
                  <select id="t1" className="input" value={p.t1} onChange={(e) => setP({ ...p, t1: e.target.value as Tipo })}>{TIPOS.map((t) => <option key={t}>{t}</option>)}</select></div>
                <div><label className="label" htmlFor="t2">Segundo tipo</label>
                  <select id="t2" className="input" value={p.t2} onChange={(e) => setP({ ...p, t2: e.target.value as Tipo | "" })}><option value="">Ninguno</option>{TIPOS.filter((t) => t !== p.t1).map((t) => <option key={t}>{t}</option>)}</select></div>
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div><label className="label" htmlFor="principal">Línea principal</label>
                    <select id="principal" className="input" value={h.l[0]} onChange={(e) => setH({ ...h, l: [e.target.value, ...h.l.slice(1).filter((x) => x !== e.target.value)] })}>
                      {Object.entries(roles).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select></div>
                  <div><label className="label" htmlFor="clase">Clase</label>
                    <select id="clase" className="input" value={h.clase ?? ""} onChange={(e) => setH({ ...h, clase: (e.target.value || undefined) as Clase | undefined })}>
                      <option value="">Sin indicar</option>{Object.entries(CLASES).map(([v, c]) => <option key={v} value={v}>{c.nombre}</option>)}
                    </select></div>
                  <div><label className="label" htmlFor="tier">Nivel en el meta</label>
                    <select id="tier" className="input" value={h.tier} onChange={(e) => setH({ ...h, tier: e.target.value })}>{TIERS.map((t) => <option key={t} value={t}>{TIER[t]}</option>)}</select></div>
                  <div><label className="label" htmlFor="dano">Daño</label>
                    <select id="dano" className="input" value={h.d} onChange={(e) => setH({ ...h, d: e.target.value as DatosHeroe["d"] })}><option value="F">Físico</option><option value="M">Mágico</option><option value="?">No sé</option></select></div>
                </div>
                <fieldset>
                  <legend className="mb-2 font-semibold">También juega en</legend>
                  <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                    {Object.entries(roles).filter(([v]) => v !== h.l[0]).map(([v, t]) => (
                      <label key={v} className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="size-5 accent-acento" checked={h.l.includes(v)} onChange={(e) => linea(v, e.target.checked)} />{t}</label>
                    ))}
                  </div>
                </fieldset>
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                  <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="size-5 accent-acento" checked={h.frente} onChange={(e) => setH({ ...h, frente: e.target.checked })} />Aguanta en primera línea</label>
                  <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="size-5 accent-acento" checked={h.control} onChange={(e) => setH({ ...h, control: e.target.checked })} />Tiene buen control</label>
                </div>
                <Cruces titulo="Lo castigan" ayuda="Héroes que le ganan. Se usan al sugerir picks y bans." valor={h.por} onCambio={(por) => setH({ ...h, por, contra: h.contra.filter((x) => !por.includes(x)) })} personajes={otros} />
                <Cruces titulo="Castiga a" ayuda="Héroes a los que les gana." valor={h.contra} onCambio={(contra) => setH({ ...h, contra, por: h.por.filter((x) => !contra.includes(x)) })} personajes={otros} />
              </>
            )}

            {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
            <div className="flex flex-wrap gap-3 border-t border-borde pt-5">
              <button type="button" onClick={guardar} disabled={ocupado || nombre.trim().length < 2 || (!!personaje && !tocado && !nueva)} className="btn-primario">{ocupado ? "Guardando…" : "Guardar"}</button>
              {personaje?.agregado && (
                <button type="button" disabled={ocupado} className="btn-peligro" onClick={() => { if (window.confirm(`¿Borrar a ${personaje.n}? También se borra su imagen.`)) correr(() => borrarPersonaje(juego, personaje.n), `${personaje.n} se borró.`); }}>Borrar</button>
              )}
              {personaje && !personaje.agregado && personaje.cambiado && (
                <button type="button" disabled={ocupado} className="btn-secundario" onClick={() => correr(() => guardarDatosPersonaje(juego, personaje.n, null, false), `${personaje.n} volvió a sus datos originales.`)}>Volver a los datos originales</button>
              )}
            </div>
          </>
        )}
        {foto && error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <p className="text-xs text-suave">Los cambios se ven en la práctica, las fichas y el buscador de {plural === "Pokémon" ? "Pokémon" : "héroes"}.</p>
      </div>
    </dialog>
  );
}
