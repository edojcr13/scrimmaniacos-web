"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { guardarCuadro, quitarCuadro } from "@/app/acciones";
import Medio from "@/components/Medio";
import { BUCKET, esVideo, urlMedio, type Especificacion, type Medio as Fila } from "@/lib/cuadros";
import { createClient } from "@/lib/supabase/client";
import { ACEPTA_IMAGEN, ACEPTA_TODO, preparar, type Listo } from "./preparar";

export default function EditorCuadro({ cuadro, actual: inicial, children }: { cuadro: Especificacion; actual?: Fila; children: React.ReactNode }) {
  const router = useRouter();
  const [actual, setActual] = useState<Fila | undefined>(inicial);
  const [nuevo, setNuevo] = useState<(Listo & { url: string }) | null>(null);
  const [x, setX] = useState(actual?.pos_x ?? 50);
  const [y, setY] = useState(actual?.pos_y ?? 50);
  const [contain, setContain] = useState(actual?.contain ?? cuadro.slot === "logo");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  useEffect(() => () => { if (nuevo) URL.revokeObjectURL(nuevo.url); }, [nuevo]);

  const hay = !!(nuevo || actual);
  const cambio = !!nuevo || (!!actual && (x !== actual.pos_x || y !== actual.pos_y || contain !== actual.contain));
  const chico = !!nuevo && (nuevo.ancho < cuadro.ancho * 0.6 || nuevo.alto < cuadro.alto * 0.6);
  const vista = nuevo
    ? { src: nuevo.url, poster: null, video: nuevo.archivo.type.startsWith("video/") }
    : actual && { src: urlMedio(actual.path), poster: actual.poster && urlMedio(actual.poster), video: esVideo(actual.path) };

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setAviso(null);
    setOcupado("Preparando…");
    try {
      const listo = await preparar(archivo, cuadro);
      setNuevo({ ...listo, url: URL.createObjectURL(listo.archivo) });
      setX(50);
      setY(50);
    } catch (err) {
      setAviso({ ok: false, texto: err instanceof Error ? err.message : "No se pudo abrir el archivo." });
    }
    setOcupado(null);
  }

  async function guardar() {
    setAviso(null);
    setOcupado("Guardando…");
    const archivos = createClient().storage.from(BUCKET);
    const subidos: string[] = [];
    try {
      const subir = async (blob: Blob, ext: string, marca: string) => {
        const ruta = `${cuadro.slot}/${Date.now()}${marca}.${ext}`;
        const { error } = await archivos.upload(ruta, blob, { contentType: blob.type, cacheControl: "31536000" });
        if (error) throw new Error("No se pudo subir el archivo. Revisa tu conexión e intenta de nuevo.");
        subidos.push(ruta);
        return ruta;
      };
      const path = nuevo ? await subir(nuevo.archivo, nuevo.ext, "") : actual!.path;
      const poster = nuevo ? (nuevo.poster ? await subir(nuevo.poster, nuevo.posterExt!, "-quieta") : null) : actual!.poster;
      const { error } = await guardarCuadro({ slot: cuadro.slot, path, poster, contain, x, y });
      if (error) throw new Error(error);
      setActual({ slot: cuadro.slot, path, poster, contain, pos_x: x, pos_y: y });
      setNuevo(null);
      setAviso({ ok: true, texto: "Guardado. Ya se ve en la web." });
      router.refresh();
    } catch (err) {
      if (subidos.length) await archivos.remove(subidos);
      setAviso({ ok: false, texto: err instanceof Error ? err.message : "No se pudo guardar." });
    }
    setOcupado(null);
  }

  async function quitar() {
    if (!window.confirm("¿Quitar este archivo y volver al diseño original?")) return;
    setAviso(null);
    setOcupado("Quitando…");
    const { error } = await quitarCuadro(cuadro.slot);
    setOcupado(null);
    if (error) return setAviso({ ok: false, texto: error });
    setActual(undefined);
    setX(50);
    setY(50);
    setContain(cuadro.slot === "logo");
    setAviso({ ok: true, texto: "Volvió el diseño original." });
    router.refresh();
  }

  function descartar() {
    setNuevo(null);
    setX(actual?.pos_x ?? 50);
    setY(actual?.pos_y ?? 50);
    setContain(actual?.contain ?? cuadro.slot === "logo");
    setAviso(null);
  }

  const id = `archivo-${cuadro.slot}`;
  return (
    <div className="card flex flex-col gap-4 p-4">
      <div>
        <h3 className="font-semibold">{cuadro.nombre}</h3>
        <p className="mt-1 text-sm text-suave">{cuadro.ancho} × {cuadro.alto} px. {cuadro.nota}</p>
      </div>

      <div
        className={`flex items-center justify-center overflow-hidden rounded-xl border border-borde bg-black/50 ${cuadro.slot === "logo" ? "size-32" : "w-full"}`}
        style={{ aspectRatio: `${cuadro.ancho} / ${cuadro.alto}` }}
      >
        {vista ? <Medio {...vista} contain={contain} x={x} y={y} /> : children}
      </div>

      {hay && (
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block text-suave">Tamaño</span>
            <select className="input" value={contain ? "entera" : "llenar"} onChange={(e) => setContain(e.target.value === "entera")}>
              <option value="llenar">Llenar el cuadro</option>
              <option value="entera">Mostrar completa</option>
            </select>
          </label>
          {!contain && (
            <div className="grid grid-cols-2 gap-4 text-sm text-suave">
              <label>Izquierda o derecha<input type="range" min={0} max={100} value={x} onChange={(e) => setX(Number(e.target.value))} className="mt-1 w-full accent-acento" /></label>
              <label>Arriba o abajo<input type="range" min={0} max={100} value={y} onChange={(e) => setY(Number(e.target.value))} className="mt-1 w-full accent-acento" /></label>
            </div>
          )}
        </div>
      )}

      {chico && <p className="text-sm text-amber-300">Este archivo mide {nuevo.ancho} × {nuevo.alto} px y puede verse borroso.</p>}
      {aviso && <p role="status" className={`text-sm ${aviso.ok ? "text-emerald-300" : "text-red-300"}`}>{aviso.texto}</p>}

      <div className="mt-auto flex flex-wrap gap-3">
        <input id={id} type="file" accept={cuadro.animado ? ACEPTA_TODO : ACEPTA_IMAGEN} onChange={elegir} disabled={!!ocupado} className="peer sr-only" />
        <label htmlFor={id} className="btn-secundario cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-acento">{hay ? "Cambiar archivo" : "Elegir archivo"}</label>
        {cambio && <button type="button" onClick={guardar} disabled={!!ocupado} className="btn-primario">{ocupado ?? "Guardar"}</button>}
        {cambio && <button type="button" onClick={descartar} disabled={!!ocupado} className="btn-secundario">Descartar</button>}
        {!cambio && actual && <button type="button" onClick={quitar} disabled={!!ocupado} className="btn-peligro">{ocupado ?? "Volver al original"}</button>}
        {!cambio && !actual && ocupado && <span className="self-center text-sm text-suave">{ocupado}</span>}
      </div>
    </div>
  );
}
