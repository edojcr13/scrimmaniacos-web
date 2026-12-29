import type { Personaje } from "@/lib/catalogo";
import type { Ambito, PlayerGame, PlayerHero } from "@/lib/types";
import { Distintivo } from "./practica/Distintivo";

const pct = (n: number | null) => (n === null ? "sin dato" : `${Number(n).toLocaleString("es")} %`);
const num = (n: number | null) => (n === null ? "sin dato" : n.toLocaleString("es"));

/** Partidas, porcentaje de victorias y personajes más usados, de la temporada o en general. */
export default function Estadisticas({ ficha, heroes, personajes, ambito, buscar }: {
  ficha: Pick<PlayerGame, "matches" | "win_rate" | "season_matches" | "season_win_rate">;
  heroes: PlayerHero[]; personajes: string; ambito: Ambito;
  /** Encuentra la imagen y los colores de un personaje por su nombre. */
  buscar: (n: string) => Personaje;
}) {
  const deTemporada = ambito === "temporada";
  const lista = heroes.filter((h) => h.scope === ambito).sort((a, b) => a.position - b.position);
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold">{deTemporada ? "Temporada actual" : "General"}</h3>
      <dl className="flex gap-8">
        <div><dt className="text-xs text-suave">Victorias</dt><dd className="font-rotulo text-2xl leading-tight font-bold text-acento">{pct(deTemporada ? ficha.season_win_rate : ficha.win_rate)}</dd></div>
        <div><dt className="text-xs text-suave">Partidas</dt><dd className="font-rotulo text-2xl leading-tight font-bold">{num(deTemporada ? ficha.season_matches : ficha.matches)}</dd></div>
      </dl>
      {lista.length > 0 && (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-suave">
            <tr><th className="pb-1 font-medium">{personajes}</th><th className="pb-1 text-right font-medium">Victorias</th><th className="pb-1 text-right font-medium">Partidas</th></tr>
          </thead>
          <tbody className="tabular-nums">
            {lista.map((h) => (
              <tr key={h.hero} className="border-t border-borde">
                <th className="py-1.5 text-left font-semibold"><span className="flex items-center gap-2"><Distintivo p={buscar(h.hero)} size={36} />{h.hero}</span></th>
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
