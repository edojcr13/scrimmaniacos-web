import Link from "next/link";
import Avatar from "@/components/Avatar";
import GameBadge from "@/components/GameBadge";
import Logo from "@/components/TeamLogo";
import type { FilaRanking } from "@/lib/ranking";

export default function TablaRanking({ filas, conJuego = false }: { filas: FilaRanking[]; conJuego?: boolean }) {
  return (
    <ol className="card divide-y divide-borde">
      {filas.map((f, i) => (
        <li key={f.clave} className="flex items-center gap-3 px-4 py-3 text-sm sm:gap-4">
          <span className={`w-6 shrink-0 text-right font-rotulo text-xl font-bold ${i < 3 && f.points ? "text-acento" : "text-suave"}`}>{i + 1}</span>
          {f.equipo ? <Logo equipo={f.equipo} size={32} /> : <Avatar src={f.avatar ?? null} nombre={f.nombre} size={32} />}
          <div className="min-w-0 flex-1">
            {f.href ? <Link href={f.href} className="block truncate font-semibold hover:text-acento">{f.nombre}</Link> : <span className="block truncate font-semibold">{f.nombre}</span>}
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-suave">
              {conJuego && f.juego && <GameBadge game={f.juego} />}
              {f.wins} ganadas, {f.losses} perdidas{f.titles > 0 && <span className="text-acento">🏆 {f.titles === 1 ? "1 título" : `${f.titles} títulos`}</span>}
            </p>
          </div>
          <span className="shrink-0 text-right font-semibold tabular-nums">{f.points} pts</span>
        </li>
      ))}
    </ol>
  );
}
