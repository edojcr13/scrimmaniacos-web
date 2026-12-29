import type { PlayerGame, PlayerHero } from "@/lib/types";

const pct = (n: number | null) => (n === null ? "sin dato" : `${Number(n).toLocaleString("es")} %`);
const num = (n: number | null) => (n === null ? "sin dato" : n.toLocaleString("es"));

/** Partidas, porcentaje de victorias y personajes más usados. */
export default function Estadisticas({ ficha, heroes, personajes }: {
  ficha: Pick<PlayerGame, "matches" | "win_rate">; heroes: PlayerHero[]; personajes: string;
}) {
  return (
    <div className="space-y-4">
      <dl className="flex gap-8">
        <div><dt className="text-xs text-suave">Victorias</dt><dd className="font-rotulo text-2xl leading-tight font-bold text-acento">{pct(ficha.win_rate)}</dd></div>
        <div><dt className="text-xs text-suave">Partidas</dt><dd className="font-rotulo text-2xl leading-tight font-bold">{num(ficha.matches)}</dd></div>
      </dl>
      {heroes.length > 0 && (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-suave">
            <tr><th className="pb-1 font-medium">{personajes}</th><th className="pb-1 text-right font-medium">Victorias</th><th className="pb-1 text-right font-medium">Partidas</th></tr>
          </thead>
          <tbody className="tabular-nums">
            {[...heroes].sort((a, b) => a.position - b.position).map((h) => (
              <tr key={h.hero} className="border-t border-borde">
                <th className="py-1.5 text-left font-semibold">{h.hero}</th>
                <td className="py-1.5 text-right">{h.win_rate === null ? "" : pct(h.win_rate)}</td>
                <td className="py-1.5 text-right text-suave">{h.matches === null ? "" : num(h.matches)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
