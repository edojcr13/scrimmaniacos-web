import { getConfig } from "@/lib/supabase/comunidad";
import VentanaAsistente from "./VentanaAsistente";

export default async function Asistente() {
  const { bot } = await getConfig();
  return bot.activo ? <VentanaAsistente nombre={bot.nombre} saludo={bot.saludo} /> : null;
}
