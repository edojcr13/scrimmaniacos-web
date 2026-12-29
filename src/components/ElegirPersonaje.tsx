"use client";

import { useEffect, useRef, useState } from "react";
import { clave, type Personaje } from "@/lib/catalogo";
import { Distintivo } from "./practica/Distintivo";

/** Ventana para elegir a un personaje por su imagen. */
export function VentanaPersonajes({ titulo, personajes, grupos, enGrupo, bloqueado, extra, onElegir, onCerrar }: {
  titulo: string; personajes: Personaje[]; onElegir: (n: string) => void; onCerrar: () => void;
  /** Filtros, como las líneas de un MOBA. */
  grupos?: Record<string, string>; enGrupo?: (n: string, grupo: string) => boolean;
  /** Los que no se pueden elegir ahora se ven apagados. */
  bloqueado?: (n: string) => boolean;
  extra?: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [grupo, setGrupo] = useState("");
  useEffect(() => {
    ref.current?.showModal();
    // En pantallas táctiles, que el teclado no tape las imágenes al abrir.
    if (window.matchMedia("(pointer: coarse)").matches) ref.current?.focus();
  }, []);
  const vistos = personajes.filter((p) => clave(p.n).includes(clave(q)) && (!grupo || !enGrupo || enGrupo(p.n, grupo)));
  const primero = vistos.find((p) => !bloqueado?.(p.n));

  return (
    <dialog
      ref={ref} tabIndex={-1} aria-label={titulo} onClose={(e) => { e.stopPropagation(); onCerrar(); }}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}
      className="m-auto h-[85dvh] w-[min(64rem,calc(100vw-1.5rem))] rounded-xl border border-borde bg-panel p-0 text-texto outline-none backdrop:bg-black/75"
    >
      <div className="flex h-full flex-col">
        <div className="flex flex-wrap items-center gap-3 border-b border-borde p-4">
          <h2 className="w-full font-semibold sm:mr-auto sm:w-auto">{titulo}</h2>
          <input
            type="search" value={q} placeholder="Buscar por nombre" aria-label="Buscar por nombre" className="input flex-1 sm:max-w-56"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (q && primero) onElegir(primero.n); } }}
          />
          <button type="button" className="btn-secundario" onClick={() => ref.current?.close()}>Cerrar</button>
          {(grupos || extra) && (
            <div className="flex w-full flex-wrap items-center gap-2">
              {Object.entries({ "": "Todos", ...grupos }).map(([v, t]) => (
                <button key={v} type="button" aria-pressed={grupo === v} onClick={() => setGrupo(v)} className="rounded-lg bg-white/5 px-3 py-1.5 text-sm font-semibold text-suave hover:text-texto aria-pressed:bg-acento aria-pressed:text-black">{t}</button>
              ))}
              {extra}
            </div>
          )}
        </div>
        <div className="grid flex-1 auto-rows-min grid-cols-4 gap-1 overflow-y-auto p-3 sm:grid-cols-7 sm:gap-2 sm:p-4 lg:grid-cols-10">
          {vistos.map((p) => (
            <button key={p.n} type="button" disabled={bloqueado?.(p.n)} onClick={() => onElegir(p.n)} className="flex flex-col items-center gap-1.5 rounded-lg p-1.5 text-center text-xs leading-tight font-semibold hover:bg-white/10 disabled:opacity-30 disabled:grayscale">
              <Distintivo p={p} size={64} /><span className="wrap-anywhere">{p.n}</span>
            </button>
          ))}
          {!vistos.length && <p className="col-span-full text-sm text-suave">Ninguno coincide.</p>}
        </div>
      </div>
    </dialog>
  );
}

/** Casilla de texto con la imagen al lado: se escribe el nombre o se elige por la imagen. */
export default function CampoPersonaje({ valor, onCambio, personajes, etiqueta, actual, ...resto }: {
  valor: string; onCambio: (n: string) => void; personajes: Personaje[]; etiqueta: string; actual: Personaje;
  id?: string; name?: string; list?: string; placeholder?: string; maxLength?: number;
}) {
  const [abierta, setAbierta] = useState(false);
  return (
    <div className="flex min-w-0 items-center gap-2">
      <button type="button" onClick={() => setAbierta(true)} aria-label={`${etiqueta}: elegir por imagen`} title="Elegir por imagen" className="relative shrink-0 rounded-lg hover:brightness-125">
        <Distintivo p={actual} size={38} />
        {!valor && <span aria-hidden className="absolute inset-0 flex items-center justify-center text-xl font-bold text-white">+</span>}
      </button>
      <input {...resto} autoComplete="off" aria-label={etiqueta} className="input" value={valor} onChange={(e) => onCambio(e.target.value)} />
      {abierta && <VentanaPersonajes titulo={etiqueta} personajes={personajes} onCerrar={() => setAbierta(false)} onElegir={(n) => { onCambio(n); setAbierta(false); }} />}
    </div>
  );
}
