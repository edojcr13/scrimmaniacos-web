"use client";

import { useEffect, useRef, useState } from "react";

const VISTA = 240;
const limitar = (v: number, tope: number) => Math.min(tope, Math.max(-tope, v));

type Props = {
  foto: ImageBitmap;
  /** Lado del cuadrado final, en px. */
  lado: number;
  /** image/jpeg lleva fondo oscuro; image/webp conserva la transparencia. */
  tipo: "image/jpeg" | "image/webp";
  /** Forma en que se verá al final. */
  redondo?: boolean;
  ocupado: boolean;
  onGuardar: (blob: Blob) => void;
  onCancelar: () => void;
  onError: (texto: string) => void;
};

/** Encuadra una foto en un cuadrado o un círculo: se arrastra para centrar y se acerca con el control. */
export default function Recorte({ foto, lado, tipo, redondo = false, ocupado, onGuardar, onCancelar, onError }: Props) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const arrastre = useRef<{ x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  function dibujar(ctx: CanvasRenderingContext2D, tam: number, conFondo: boolean) {
    const r = tam / VISTA;
    const escala = (VISTA / Math.min(foto.width, foto.height)) * zoom;
    const w = foto.width * escala;
    const h = foto.height * escala;
    ctx.clearRect(0, 0, tam, tam);
    if (conFondo) {
      ctx.fillStyle = "#121218";
      ctx.fillRect(0, 0, tam, tam);
    }
    ctx.drawImage(foto, ((VISTA - w) / 2 + pos.x) * r, ((VISTA - h) / 2 + pos.y) * r, w * r, h * r);
  }

  /** Evita que quede un borde vacío. */
  function encajar(x: number, y: number, z: number) {
    const escala = (VISTA / Math.min(foto.width, foto.height)) * z;
    return { x: limitar(x, (foto.width * escala - VISTA) / 2), y: limitar(y, (foto.height * escala - VISTA) / 2) };
  }

  useEffect(() => {
    const ctx = lienzo.current?.getContext("2d");
    if (ctx) dibujar(ctx, VISTA * 2, true);
  });

  function guardar() {
    const c = document.createElement("canvas");
    c.width = c.height = lado;
    dibujar(c.getContext("2d")!, lado, tipo === "image/jpeg");
    c.toBlob((blob) => (blob ? onGuardar(blob) : onError("Tu navegador no pudo preparar la foto. Prueba con otra.")), tipo, 0.88);
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <p id="ayuda-foto" className="text-sm text-suave">Arrastra la foto para centrarla.</p>
      <canvas
        ref={lienzo} width={VISTA * 2} height={VISTA * 2} tabIndex={0} role="img"
        aria-label="Vista previa. Usa las flechas para mover la foto." aria-describedby="ayuda-foto"
        style={{ width: VISTA, height: VISTA }}
        className={`cursor-grab touch-none border-2 border-acento active:cursor-grabbing ${redondo ? "rounded-full" : "rounded-xl"}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          arrastre.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
        }}
        onPointerMove={(e) => { if (arrastre.current) setPos(encajar(e.clientX - arrastre.current.x, e.clientY - arrastre.current.y, zoom)); }}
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
        <button type="button" onClick={onCancelar} disabled={ocupado} className="btn-secundario">Cancelar</button>
      </div>
    </div>
  );
}
