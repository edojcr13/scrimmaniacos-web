"use client";

import { useState } from "react";
import Recorte from "@/components/Recorte";

type Props = { texto: string; ocupado: boolean; children: React.ReactNode; onLista: (blob: Blob) => Promise<void> | void; onError: (texto: string) => void };

/** Botón para subir la imagen del equipo y encuadrarla. `children` es la vista actual. */
export default function ElegirImagen({ texto, ocupado, children, onLista, onError }: Props) {
  const [foto, setFoto] = useState<ImageBitmap | null>(null);

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    try {
      setFoto(await createImageBitmap(archivo));
    } catch {
      onError("No se pudo abrir la imagen. Usa JPG, PNG o WebP.");
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-4">
        {children}
        <div>
          <input id="escudo" type="file" accept="image/png,image/jpeg,image/webp" onChange={elegir} disabled={ocupado} className="peer sr-only" />
          <label htmlFor="escudo" className="btn-secundario cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-acento">{texto}</label>
        </div>
      </div>
      {foto && (
        <div className="mt-4 rounded-xl border border-borde p-4">
          <Recorte
            key={`${foto.width}x${foto.height}`} foto={foto} lado={400} tipo="image/jpeg" ocupado={ocupado}
            onGuardar={async (b) => { await onLista(b); setFoto(null); }} onCancelar={() => setFoto(null)} onError={onError}
          />
        </div>
      )}
    </div>
  );
}
