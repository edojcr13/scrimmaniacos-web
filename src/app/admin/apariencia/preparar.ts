import { MAX_MB, MAX_SEGUNDOS, type Especificacion } from "@/lib/cuadros";

export type Listo = { archivo: Blob; ext: string; poster: Blob | null; posterExt: string | null; ancho: number; alto: number };

const EXT: Record<string, string> = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "video/mp4": "mp4", "video/webm": "webm" };
export const ACEPTA_IMAGEN = "image/png,image/jpeg,image/webp,image/avif";
export const ACEPTA_TODO = `${ACEPTA_IMAGEN},image/gif,video/mp4,video/webm`;

/** Dibuja la fuente al tamaño justo para llenar el cuadro, sin agrandarla ni deformarla. */
async function aImagen(fuente: CanvasImageSource, w: number, h: number, c: Especificacion): Promise<Blob> {
  const escala = Math.min(1, Math.max(c.ancho / w, c.alto / h));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, Math.round(w * escala));
  lienzo.height = Math.max(1, Math.round(h * escala));
  lienzo.getContext("2d")!.drawImage(fuente, 0, 0, lienzo.width, lienzo.height);
  const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, "image/webp", 0.86));
  if (!blob) throw new Error("Tu navegador no pudo preparar la imagen. Prueba con otra.");
  return blob;
}

function pesa(archivo: Blob) {
  if (archivo.size > MAX_MB * 1024 * 1024) {
    throw new Error(`El archivo pesa ${(archivo.size / 1024 / 1024).toFixed(1)} MB y el máximo es ${MAX_MB} MB. Recórtalo o comprímelo.`);
  }
}

async function cuadroDeVideo(archivo: File, c: Especificacion) {
  const url = URL.createObjectURL(archivo);
  const v = document.createElement("video");
  try {
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    await new Promise<void>((ok, mal) => {
      const reloj = setTimeout(() => mal(new Error("El video tardó demasiado en abrirse. Prueba con un MP4 (H.264).")), 20000);
      v.onloadeddata = () => { clearTimeout(reloj); ok(); };
      v.onerror = () => { clearTimeout(reloj); mal(new Error("No se pudo leer el video. Guárdalo como MP4 (H.264).")); };
      v.src = url;
      v.load();
    });
    if (v.duration > MAX_SEGUNDOS + 0.5) throw new Error(`El video dura ${Math.round(v.duration)} segundos y el máximo es ${MAX_SEGUNDOS}.`);
    if (!v.videoWidth) throw new Error("No se pudo leer el video. Guárdalo como MP4 (H.264).");
    return { poster: await aImagen(v, v.videoWidth, v.videoHeight, c), ancho: v.videoWidth, alto: v.videoHeight };
  } finally {
    v.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}

/** Revisa el archivo elegido y lo deja listo para subir. Las fotos se reducen solas; GIF y video van tal cual. */
export async function preparar(archivo: File, c: Especificacion): Promise<Listo> {
  const permitidos = (c.animado ? ACEPTA_TODO : ACEPTA_IMAGEN).split(",");
  if (!permitidos.includes(archivo.type)) {
    throw new Error(c.animado ? "Usa JPG, PNG, WebP, GIF, MP4 o WebM." : "Usa JPG, PNG o WebP.");
  }
  if (archivo.type.startsWith("video/")) {
    pesa(archivo);
    const { poster, ancho, alto } = await cuadroDeVideo(archivo, c);
    return { archivo, ext: EXT[archivo.type], poster, posterExt: EXT[poster.type], ancho, alto };
  }

  let mapa: ImageBitmap;
  try {
    mapa = await createImageBitmap(archivo);
  } catch {
    throw new Error("No se pudo abrir la imagen. Puede estar dañada.");
  }
  const { width: ancho, height: alto } = mapa;
  if (archivo.type === "image/gif") pesa(archivo);
  const quieta = await aImagen(mapa, ancho, alto, c);
  mapa.close();
  if (archivo.type === "image/gif") return { archivo, ext: "gif", poster: quieta, posterExt: EXT[quieta.type], ancho, alto };
  pesa(quieta);
  return { archivo: quieta, ext: EXT[quieta.type], poster: null, posterExt: null, ancho, alto };
}
