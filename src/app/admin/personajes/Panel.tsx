"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Distintivo } from "@/components/practica/Distintivo";
import { clave } from "@/lib/catalogo";
import type { Juego } from "@/lib/types";
import Editor, { type Completo } from "./Editor";
import SubirVarias from "./SubirVarias";

export default function Panel({ juego, lista }: { juego: Juego; lista: Completo[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sinImagen, setSinImagen] = useState(false);
  const [abierto, setAbierto] = useState<Completo | "nuevo" | null>(null);
  const [varias, setVarias] = useState(false);
  const [aviso, setAviso] = useState("");
  const con = lista.filter((p) => p.img).length;
  const vistos = lista.filter((p) => clave(p.n).includes(clave(q)) && (!sinImagen || !p.img));
  const listo = (texto: string) => { setAbierto(null); setAviso(texto); router.refresh(); };

  return (
    <div className="space-y-6">
      <datalist id="personajes">{lista.map((p) => <option key={p.n} value={p.n} />)}</datalist>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primario" onClick={() => setAbierto("nuevo")}>{juego === "champions" ? "Agregar Pokémon" : "Agregar héroe"}</button>
        <button type="button" className="btn-secundario" aria-expanded={varias} onClick={() => setVarias(!varias)}>Subir varias imágenes</button>
        <p className="text-sm text-suave sm:ml-auto">{con} de {lista.length} tienen imagen</p>
      </div>
      <p role="status" className={aviso ? "text-sm text-emerald-300" : "sr-only"}>{aviso}</p>
      {varias && <SubirVarias juego={juego} personajes={lista} onListo={listo} />}

      <div className="flex flex-wrap items-center gap-4">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" aria-label="Buscar personaje" className="input sm:w-64" />
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="size-5 accent-acento" checked={sinImagen} onChange={(e) => setSinImagen(e.target.checked)} />Solo los que no tienen imagen
        </label>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
        {vistos.map((p) => (
          <button key={p.n} type="button" onClick={() => { setAviso(""); setAbierto(p); }} className="card flex flex-col items-center gap-2 p-3 text-center text-sm leading-tight font-semibold hover:border-acento">
            <Distintivo p={p} size={64} /><span className="wrap-anywhere">{p.n}</span>
            {p.agregado && <span className="text-xs font-normal text-acento">Agregado</span>}
          </button>
        ))}
      </div>
      {!vistos.length && <p className="text-sm text-suave">Ninguno coincide.</p>}
      {abierto && (
        <Editor key={abierto === "nuevo" ? "" : abierto.n} juego={juego} personaje={abierto === "nuevo" ? null : abierto} personajes={lista.map(({ n, img, clase, t1, t2 }) => ({ n, img, clase, t1, t2 }))} onCerrar={() => setAbierto(null)} onListo={listo} />
      )}
    </div>
  );
}
