"use client";

import { useEffect, useMemo, useState } from "react";
import { guardarImagenes } from "@/app/acciones";
import CampoPersonaje from "@/components/ElegirPersonaje";
import { buscador, type Personaje } from "@/lib/catalogo";
import type { Juego } from "@/lib/types";
import { aCuadrado, adivinar, borrarSubidas, ladoDe, subir } from "./imagen";

type Item = { id: string; blob: Blob; url: string; nombre: string };

/** Sube muchas imágenes a la vez y las reparte por el nombre del archivo. */
export default function SubirVarias({ juego, personajes, onListo }: { juego: Juego; personajes: Personaje[]; onListo: (texto: string) => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [ocupado, setOcupado] = useState("");
  const [error, setError] = useState("");
  const buscar = useMemo(() => buscador(personajes), [personajes]);
  const nombres = useMemo(() => personajes.map((p) => p.n), [personajes]);
  const existe = (n: string) => nombres.includes(buscar(n).n);
  const asignados = items.filter((i) => existe(i.nombre));
  const repetidos = asignados.map((i) => buscar(i.nombre).n).filter((n, k, a) => a.indexOf(n) !== k);

  useEffect(() => () => { items.forEach((i) => URL.revokeObjectURL(i.url)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivos = [...(e.target.files ?? [])] as File[];
    e.target.value = "";
    setError("");
    setOcupado("Preparando…");
    const malos: string[] = [];
    const nuevos: Item[] = [];
    for (const a of archivos) {
      try {
        const blob = await aCuadrado(a, ladoDe(juego));
        nuevos.push({ id: `${a.name}-${Date.now()}-${nuevos.length}`, blob, url: URL.createObjectURL(blob), nombre: adivinar(a.name, nombres) });
      } catch { malos.push(a.name); }
    }
    setItems((v) => [...v, ...nuevos]);
    if (malos.length) setError(`No se pudieron abrir: ${malos.join(", ")}.`);
    setOcupado("");
  }

  async function guardar() {
    setError("");
    const rutas: { nombre: string; ruta: string }[] = [];
    try {
      for (const [k, i] of asignados.entries()) {
        setOcupado(`Subiendo ${k + 1} de ${asignados.length}…`);
        rutas.push({ nombre: buscar(i.nombre).n, ruta: await subir(juego, i.blob) });
      }
      const { error: fallo } = await guardarImagenes(juego, rutas);
      if (fallo) throw new Error(fallo);
      setItems((v) => v.filter((i) => !asignados.includes(i)));
      onListo(rutas.length === 1 ? "Se guardó 1 imagen." : `Se guardaron ${rutas.length} imágenes.`);
    } catch (err) {
      if (rutas.length) await borrarSubidas(rutas.map((r) => r.ruta));
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    }
    setOcupado("");
  }

  return (
    <section className="card space-y-4 p-5">
      <div>
        <h2 className="font-semibold">Subir varias imágenes</h2>
        <p className="mt-1 text-sm text-suave">Si el archivo se llama como el personaje, por ejemplo «{nombres[0]}.png», se asigna solo. A los demás les pones el nombre aquí.</p>
      </div>
      <div>
        <input id="varias" type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={elegir} disabled={!!ocupado} className="peer sr-only" />
        <label htmlFor="varias" className="btn-secundario cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-acento">Elegir imágenes</label>
      </div>
      {items.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i, k) => (
            <li key={i.id} className={`flex items-center gap-3 rounded-lg border p-3 ${existe(i.nombre) ? "border-borde" : "border-amber-400/60"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={i.url} alt="" className="size-14 shrink-0 rounded-lg bg-black/40 object-cover" />
              <div className="min-w-0 flex-1">
                <CampoPersonaje
                  valor={i.nombre} list="personajes" placeholder="¿Quién es?" etiqueta={`Personaje de la imagen ${k + 1}`} personajes={personajes} actual={buscar(i.nombre)}
                  onCambio={(nombre) => setItems((v) => v.map((x) => (x.id === i.id ? { ...x, nombre } : x)))}
                />
              </div>
              <button type="button" aria-label={`Descartar la imagen ${k + 1}`} onClick={() => setItems((v) => v.filter((x) => x.id !== i.id))} className="shrink-0 px-1 text-suave hover:text-texto">✕</button>
            </li>
          ))}
        </ul>
      )}
      {items.length > asignados.length && <p className="text-sm text-amber-300">Faltan nombres en {items.length - asignados.length}. Esas no se guardan todavía.</p>}
      {repetidos.length > 0 && <p className="text-sm text-amber-300">Hay más de una imagen para {[...new Set(repetidos)].join(", ")}. Descarta la que sobra.</p>}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {(ocupado || asignados.length > 0) && (
        <button type="button" onClick={guardar} disabled={!!ocupado || repetidos.length > 0} className="btn-primario">
          {ocupado || (asignados.length === 1 ? "Guardar 1 imagen" : `Guardar ${asignados.length} imágenes`)}
        </button>
      )}
    </section>
  );
}
