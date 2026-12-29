import { createClient } from "./server";
import type { FilaPersonaje } from "@/lib/catalogo";
import type { Juego } from "@/lib/types";

/** Cambios de la administración sobre la lista de fábrica, de un juego o de todos. */
export async function getFilasPersonajes(juego?: Juego): Promise<FilaPersonaje[]> {
  const supabase = await createClient();
  const consulta = supabase.from("characters").select("game, name, image, data");
  const { data } = await (juego ? consulta.eq("game", juego) : consulta);
  return (data ?? []) as unknown as FilaPersonaje[];
}
