"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { guardarFoto } from "@/app/acciones";
import Avatar from "@/components/Avatar";
import Recorte from "@/components/Recorte";
import { BUCKET_AVATAR } from "@/lib/avatar";
import { createClient } from "@/lib/supabase/client";

export default function EditorFoto({ userId, src, nombre, children }: { userId: string; src: string | null; nombre: string; children: React.ReactNode }) {
  const router = useRouter();
  const [foto, setFoto] = useState<ImageBitmap | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setAviso(null);
    try {
      setFoto(await createImageBitmap(archivo));
    } catch {
      setAviso({ ok: false, texto: "No se pudo abrir la foto. Usa JPG, PNG o WebP." });
    }
  }

  async function guardar(blob: Blob) {
    setOcupado(true);
    setAviso(null);
    const archivos = createClient().storage.from(BUCKET_AVATAR);
    const ruta = `${userId}/${Date.now()}.jpg`;
    let subida = false;
    try {
      const { error } = await archivos.upload(ruta, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (error) throw new Error("No se pudo subir la foto. Revisa tu conexión e intenta de nuevo.");
      subida = true;
      const { error: fallo } = await guardarFoto(ruta);
      if (fallo) throw new Error(fallo);
      setFoto(null);
      setAviso({ ok: true, texto: "Foto actualizada." });
      router.refresh();
    } catch (err) {
      if (subida) await archivos.remove([ruta]);
      setAviso({ ok: false, texto: err instanceof Error ? err.message : "No se pudo guardar la foto." });
    }
    setOcupado(false);
  }

  async function quitar() {
    if (!window.confirm("¿Quitar tu foto de perfil? Se verá la inicial de tu nombre.")) return;
    setOcupado(true);
    const { error } = await guardarFoto(null);
    setOcupado(false);
    setAviso(error ? { ok: false, texto: error } : { ok: true, texto: "Quitaste tu foto." });
    router.refresh();
  }

  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
        <Avatar src={src} nombre={nombre} size={80} />
        <div>
          {children}
          <div className="mt-3 flex flex-wrap gap-3">
            <input id="foto" type="file" accept="image/png,image/jpeg,image/webp" onChange={elegir} disabled={ocupado} className="peer sr-only" />
            <label htmlFor="foto" className="btn-secundario cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-acento">{src ? "Cambiar foto" : "Subir foto"}</label>
            {src && !foto && <button type="button" onClick={quitar} disabled={ocupado} className="btn text-suave hover:text-texto">Quitar</button>}
          </div>
        </div>
      </div>
      {foto && (
        <div className="card mt-4 p-6">
          <Recorte
            key={`${foto.width}x${foto.height}`} foto={foto} lado={400} tipo="image/jpeg" redondo ocupado={ocupado}
            onGuardar={guardar} onCancelar={() => setFoto(null)} onError={(texto) => setAviso({ ok: false, texto })}
          />
        </div>
      )}
      {aviso && <p role="status" className={`mt-3 text-sm ${aviso.ok ? "text-emerald-300" : "text-red-300"}`}>{aviso.texto}</p>}
    </div>
  );
}
