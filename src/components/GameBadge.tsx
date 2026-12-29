import { JUEGOS, esJuego } from "@/lib/labels";

export default function GameBadge({ game }: { game: string }) {
  // Los registros antiguos de juegos retirados no muestran insignia.
  if (!esJuego(game)) return null;
  return (
    <span data-juego={game} className="rounded bg-acento px-2 py-0.5 text-xs font-bold text-black">
      {JUEGOS[game].corto}
    </span>
  );
}
