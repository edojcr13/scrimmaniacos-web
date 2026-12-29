import { createClient } from "./server";
import type { Cuadros, Medio } from "@/lib/cuadros";

/** Lo que hay puesto en cada cuadro. Un cuadro sin archivo muestra el diseño original. */
export async function getCuadros(): Promise<Cuadros> {
  const supabase = await createClient();
  const { data } = await supabase.from("site_media").select("slot, path, poster, contain, pos_x, pos_y");
  return Object.fromEntries(((data ?? []) as Medio[]).map((m) => [m.slot, m])) as Cuadros;
}
