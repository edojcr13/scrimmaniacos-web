"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { guardarFoto } from "@/app/acciones";
import Avatar from "@/components/Avatar";
import { BUCKET_AVATAR } from "@/lib/avatar";
import { createClient } from "@/lib/supabase/client";

const VISTA = 240;
const FINAL = 400;
const limitar = (v: number, tope: number) => Math.min(tope, Math.max(-tope, v));

export default function EditorFoto({ userId, src, nombre, children }: { userId: string; src: string | null; nombre: string; children: React.ReactNode }) {
  const router = useRouter();
  const lienzo = useRef<HTMLCanvasElement>(null);
  const arrastre = useRef<{ x: number; y: number } | null>(null);
  const [foto, setFoto] = useState<ImageBitmap | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  /** Dibuja la foto en un cuadrado de `lado` px con el encuadre actual. */
  function dibujar(ctx: CanvasRenderingContext2D, lado: number) {
    if (!foto) return;
    const r = lado / VISTA;
    const escala = (VISTA / Math.min(foto.width, foto.height)) * zoom;
    const w = foto.width * escala;
    const h = foto.height * escala;
    ctx.fillStyle = "#121218";
    ctx.fillRect(0, 0, lado, lado);
    ctx.drawImage(foto, ((VISTA - w) / 2 + pos.x) * r, ((VISTA - h) / 2 + pos.y) * r, w * r, h * r);
  }

  /** Evita que quede un borde vacío dentro del círculo. */
  function encajar(x: number, y: number, z: number) {
    if (!foto) return { x: 0, y: 0 };
    const escala = (VISTA / Math.min(foto.width, foto.height)) * z;
    return { x: limitar(x, (foto.width * escala - VISTA) / 2), y: limitar(y, (foto.height * escala - VISTA) / 2) };
  }

  useEffect(() => {
    const ctx = lienzo.current?.getContext("2d");
    if (ctx) dibujar(ctx, VISTA * 2);
  });

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setAviso(null);
    try {
      const mapa = await createImageBitmap(archivo);
      foto?.close();
      setZoom(1);
      setPos({ x: 0, y: 0 });
      setFoto(mapa);
    } catch {
      setAviso({ ok: false, texto: "No se pudo abrir la foto. Usa JPG, PNG o WebP." });
    }
  }

  function cerrar() {
    foto?.close();
    setFoto(null);
  }

  async function guardar() {
    setOcupado(true);
    setAviso(null);
    const archivos = createClient().storage.from(BUCKET_AVATAR);
    const ruta = `${userId}/${Date.now()}.jpg`;
    let subida = false;
    try {
      const c = document.createElement("canvas");
      c.width = c.height = FINAL;
      dibujar(c.getContext("2d")!, FINAL);
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.88));
      if (!blob) throw new Error("Tu navegador no pudo preparar la foto. Prueba con otra.");
      const { error } = await archivos.upload(ruta, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (error) throw new Error("No se pudo subir la foto. Revisa tu conexión e intenta de nuevo.");
      subida = true;
      const { error: fallo } = await guardarFoto(ruta);
      if (fallo) throw new Error(fallo);
      cerrar();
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
        <div className="card mt-4 flex flex-col items-center gap-4 p-6">
          <p id="ayuda-foto" className="text-sm text-suave">Arrastra la foto para centrarla.</p>
          <canvas
            ref={lienzo}
            width={VISTA * 2}
            height={VISTA * 2}
            tabIndex={0}
            role="img"
            aria-label="Vista previa de tu foto. Usa las flechas para moverla."
            aria-describedby="ayuda-foto"
            style={{ width: VISTA, height: VISTA }}
            className="cursor-grab touch-none rounded-full border-2 border-acento active:cursor-grabbing"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              arrastre.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
            }}
            onPointerMove={(e) => {
              if (arrastre.current) setPos(encajar(e.clientX - arrastre.current.x, e.clientY - arrastre.current.y, zoom));
            }}
            onPointerUp={() => { arrastre.current = null; }}
            onPointerCancel={() => { arrastre.current = null; }}
            onKeyDown={(e) => {
              const paso = ({ ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] } as Record<string, number[]>)[e.key];
              if (!paso) return;
              e.preventDefault();
              setPos(encajar(pos.x + paso[0], pos.y + paso[1], zoom));
            }}
          />
          <label className="w-60 text-sm text-suave">
            Acercar
            <input
              type="range" min={1} max={3} step={0.01} value={zoom} className="mt-1 w-full accent-acento"
              onChange={(e) => {
                const z = Number(e.target.value);
                setZoom(z);
                setPos(encajar((pos.x * z) / zoom, (pos.y * z) / zoom, z));
              }}
            />
          </label>
          <div className="flex gap-3">
            <button type="button" onClick={guardar} disabled={ocupado} className="btn-primario">{ocupado ? "Guardando…" : "Guardar foto"}</button>
            <button type="button" onClick={cerrar} disabled={ocupado} className="btn-secundario">Cancelar</button>
          </div>
        </div>
      )}
      {aviso && <p role="status" className={`mt-3 text-sm ${aviso.ok ? "text-emerald-300" : "text-red-300"}`}>{aviso.texto}</p>}
    </div>
  );
}
