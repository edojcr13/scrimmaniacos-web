"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { reportarRonda } from "@/app/acciones";
import { createClient } from "@/lib/supabase/client";
import { BUCKET_CAPTURAS } from "@/lib/torneos";

/** Reduce la captura a un JPG liviano que todavía se lee bien. */
async function aLiviana(archivo: File): Promise<Blob> {
  const mapa = await createImageBitmap(archivo).catch(() => null);
  if (!mapa) throw new Error("No se pudo abrir la captura. Usa JPG, PNG o WebP.");
  for (const [lado, calidad] of [[1600, 0.82], [1280, 0.7], [1000, 0.6]]) {
    const r = Math.min(1, lado / Math.max(mapa.width, mapa.height)), c = document.createElement("canvas");
    c.width = Math.round(mapa.width * r);
    c.height = Math.round(mapa.height * r);
    c.getContext("2d")!.drawImage(mapa, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", calidad));
    if (b && b.size < 1000000) return b;
  }
  throw new Error("La captura pesa demasiado. Recórtala e intenta de nuevo.");
}

type Props = { llave: string; userId: string; n: number; nombres: { a: string; b: string }; /** La captura es obligatoria. */ exige: boolean };

export default function PonerRonda({ llave, userId, n, nombres, exige }: Props) {
  const router = useRouter();
  const [gana, setGana] = useState<"a" | "b" | null>(null);
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url); }, [foto]);

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setError(null);
    setOcupado("Preparando…");
    try {
      const blob = await aLiviana(archivo);
      setFoto({ blob, url: URL.createObjectURL(blob) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo abrir la captura.");
    }
    setOcupado(null);
  }

  async function guardar() {
    if (!gana) return setError("Elige quién ganó la ronda.");
    if (exige && !foto) return setError("Sube la captura del resultado.");
    setError(null);
    setOcupado("Guardando…");
    const archivos = createClient().storage.from(BUCKET_CAPTURAS);
    let ruta: string | null = null;
    try {
      if (foto) {
        ruta = `${llave}/${userId}-${Date.now()}.jpg`;
        const { error: fallo } = await archivos.upload(ruta, foto.blob, { contentType: "image/jpeg", cacheControl: "31536000" });
        if (fallo) { ruta = null; throw new Error("No se pudo subir la captura. Revisa tu conexión e intenta de nuevo."); }
      }
      const r = await reportarRonda(llave, gana, ruta);
      if (r.error) throw new Error(r.error);
      router.refresh();
    } catch (err) {
      if (ruta) await archivos.remove([ruta]);
      setError(err instanceof Error ? err.message : "No se pudo guardar. Intenta de nuevo.");
      setOcupado(null);
    }
  }

  return (
    <div className="mt-5 space-y-4 border-t border-borde pt-5">
      <h3 className="font-semibold">¿Quién ganó la ronda {n}?</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["a", "b"] as const).map((l) => (
          <button key={l} type="button" aria-pressed={gana === l} disabled={!!ocupado} onClick={() => setGana(l)} className={`btn min-h-12 border wrap-anywhere ${gana === l ? "border-acento bg-acento/15 text-acento" : "border-borde hover:border-acento/60"}`}>{nombres[l]}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {foto && <img src={foto.url} alt="Captura elegida" className="h-16 w-28 rounded-lg border border-borde object-cover" />}
        <div>
          <input id="captura" type="file" accept="image/png,image/jpeg,image/webp" onChange={elegir} disabled={!!ocupado} className="peer sr-only" />
          <label htmlFor="captura" className="btn-secundario cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-acento">{foto ? "Cambiar captura" : exige ? "Subir captura del resultado" : "Subir captura (opcional)"}</label>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button type="button" onClick={guardar} disabled={!!ocupado} className="btn-primario">{ocupado ?? `Guardar ronda ${n}`}</button>
    </div>
  );
}
