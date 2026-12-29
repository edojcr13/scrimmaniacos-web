import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { prepararCalculo } from "./calculo";
import datos from "./datos.json";
import { conEdiciones, type FilaEdicion } from "./ediciones";
import type { Base } from "./tipos";

/** Datos originales, tal como salen del juego. */
export const ORIGINAL = datos as unknown as Base;

export const getEdiciones = cache(async (): Promise<FilaEdicion[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("champions_edits").select("kind, id, data");
  return (data ?? []) as unknown as FilaEdicion[];
});

/** Datos de Champions con las correcciones de la administración. */
export const getBase = cache(async (): Promise<Base> => {
  const b = conEdiciones(ORIGINAL, await getEdiciones());
  prepararCalculo(b);
  return b;
});
