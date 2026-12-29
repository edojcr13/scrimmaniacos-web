import { createClient } from "./server";
import type { Cruces, FilaPersonaje } from "@/lib/catalogo";
import type { Juego } from "@/lib/types";

/** Cambios de la administración sobre la lista de fábrica, de un juego o de todos. */
export async function getFilasPersonajes(juego?: Juego): Promise<FilaPersonaje[]> {
  const supabase = await createClient();
  const consulta = supabase.from("characters").select("game, name, image, data");
  const { data } = await (juego ? consulta.eq("game", juego) : consulta);
  return (data ?? []) as unknown as FilaPersonaje[];
}

/** Cruces guardados de un juego y cuándo se trajeron. */
export async function getCruces(juego: Juego): Promise<{ datos: Cruces; fecha: string | null }> {
  const supabase = await createClient();
  const { data } = await supabase.from("matchups").select("data, updated_at").eq("game", juego).maybeSingle();
  return { datos: (data?.data ?? {}) as Cruces, fecha: (data?.updated_at as string | undefined) ?? null };
}
