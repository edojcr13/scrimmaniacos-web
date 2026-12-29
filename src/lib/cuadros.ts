import { SUPABASE_URL } from "./supabase/env";
import { JUEGOS, LISTA_JUEGOS } from "./labels";
import type { Juego } from "./types";

export type Slot = `portada-${Juego}` | `cabecera-${Juego}` | "logo";

/** Fila de site_media: el archivo que ocupa un cuadro y cómo se encuadra. */
export type Medio = { slot: string; path: string; poster: string | null; contain: boolean; pos_x: number; pos_y: number };
export type Cuadros = Partial<Record<Slot, Medio>>;

export type Especificacion = { slot: Slot; nombre: string; ancho: number; alto: number; nota: string; animado: boolean };

export const MAX_MB = 4;
export const MAX_SEGUNDOS = 15;
export const BUCKET = "sitio";

export const GRUPOS: { titulo: string; texto: string; cuadros: Especificacion[] }[] = [
  {
    titulo: "Portada",
    texto: "Los tres cuadros donde se escoge el juego.",
    cuadros: LISTA_JUEGOS.map((j) => ({
      slot: `portada-${j}` as Slot, nombre: JUEGOS[j].nombre, ancho: 960, alto: 540, animado: true, nota: "Horizontal, 16:9.",
    })),
  },
  {
    titulo: "Cabecera de cada juego",
    texto: "El fondo grande al entrar a un juego. El texto va a la izquierda, así que pon lo importante a la derecha.",
    cuadros: LISTA_JUEGOS.map((j) => ({
      slot: `cabecera-${j}` as Slot, nombre: JUEGOS[j].nombre, ancho: 1920, alto: 600, animado: true, nota: "Horizontal y ancha. En celular se recortan los lados.",
    })),
  },
  {
    titulo: "Logo",
    texto: "El logo del menú de arriba.",
    cuadros: [{ slot: "logo", nombre: "Logo del menú", ancho: 400, alto: 400, animado: false, nota: "Mejor con fondo transparente. Se ve entero y pequeño." }],
  },
];

export const CUADROS = GRUPOS.flatMap((g) => g.cuadros);

export function urlMedio(path: string) {
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
}

export const esVideo = (path: string) => /\.(mp4|webm)$/.test(path);
