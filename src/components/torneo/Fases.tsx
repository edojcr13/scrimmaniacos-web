import Link from "next/link";
import Bracket, { Llave } from "@/components/Bracket";
import { nombreInscripcion } from "@/lib/datos";
import { letraGrupo, nombreEtapa } from "@/lib/torneos";
import type { Match, Posicion, Registration, Tournament } from "@/lib/types";

type Props = { t: Tournament; matches: Match[]; porId: Map<string, Registration>; mias: Set<string>; tabla: Posicion[] };

/** Todo lo que se ve de un torneo sorteado, según su modalidad. */
export default function Fases({ t, matches, porId, mias, tabla }: Props) {
  const de = (b: Match["bracket"]) => matches.filter((m) => m.bracket === b);
  const d = { porId, mias };
  const cuadro = (b: Match["bracket"], titulo: string, texto?: string) => de(b).length > 0 && (
    <section>
      <h3 className="mb-1 text-lg font-semibold">{titulo}</h3>
      {texto && <p className="mb-4 text-sm text-suave">{texto}</p>}
      <Bracket matches={de(b)} todas={matches} formato={t.format} {...d} />
    </section>
  );

  if (t.format === "simple") return <Bracket matches={matches} todas={matches} formato={t.format} {...d} />;
  if (t.format === "doble") {
    return (
      <div className="space-y-10">
        {cuadro("w", "Llave de ganadores", "Quien pierde aquí baja a la llave de perdedores.")}
        {cuadro("l", "Llave de perdedores", "Quien pierde aquí queda eliminado.")}
        {cuadro("f", "Gran final", "Quien viene de ganadores llega invicto. Si pierde la primera, se juega una final de desempate.")}
      </div>
    );
  }
  if (t.format === "grupos") {
    const grupos = [...new Set(tabla.map((p) => p.group_no ?? 1))].sort((a, b) => a - b);
    return (
      <div className="space-y-10">
        {cuadro("w", "Llaves finales")}
        {grupos.map((g) => (
          <section key={g}>
            <h3 className="mb-4 text-lg font-semibold">Grupo {letraGrupo(g)}</h3>
            <Tabla filas={tabla.filter((p) => p.group_no === g)} porId={porId} mias={mias} pasan={t.qualify ?? 2} desempate="Entre empatados" />
            <Jornadas matches={matches.filter((m) => m.bracket === "grupo" && m.group_no === g)} todas={matches} t={t} {...d} />
          </section>
        ))}
      </div>
    );
  }
  return (
    <div>
      <Tabla filas={tabla} porId={porId} mias={mias} desempate={t.format === "suizo" ? "Fuerza de rivales" : "Entre empatados"} />
      <Jornadas matches={matches} todas={matches} t={t} {...d} />
    </div>
  );
}

function Tabla({ filas, porId, mias, pasan = 0, desempate }: { filas: Posicion[]; porId: Map<string, Registration>; mias: Set<string>; pasan?: number; desempate: string }) {
  return (
    <div className="card overflow-x-auto" tabIndex={0} role="group" aria-label="Tabla de posiciones">
      <table className="w-full min-w-96 text-sm">
        <thead className="text-left text-suave">
          <tr className="border-b border-borde">
            <th className="w-10 px-3 py-2 text-right font-semibold"><span className="sr-only">Puesto</span></th>
            <th className="px-3 py-2 font-semibold">Participante</th>
            <th className="px-2 py-2 text-right font-semibold">Jugadas</th><th className="px-2 py-2 text-right font-semibold">Ganadas</th><th className="px-2 py-2 text-right font-semibold">Perdidas</th>
            <th className="px-2 py-2 text-right font-semibold" title="Rondas ganadas menos perdidas">Rondas</th>
            <th className="px-3 py-2 text-right font-semibold" title="Primer desempate">{desempate}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-borde tabular-nums">
          {[...filas].sort((a, b) => a.pos - b.pos).map((p) => {
            const r = porId.get(p.reg_id), href = r?.team ? `/equipos/${r.team.id}` : r?.player ? `/jugadores/${r.player.id}` : null, dif = p.favor - p.contra;
            return (
              <tr key={p.reg_id} className={p.pos <= pasan ? "bg-emerald-500/10" : ""}>
                <td className={`px-3 py-2 text-right font-semibold ${p.pos <= pasan ? "text-emerald-300" : "text-suave"}`}>{p.pos}</td>
                <td className={`max-w-48 truncate px-3 py-2 font-semibold ${mias.has(p.reg_id) ? "text-acento" : ""}`}>{href ? <Link href={href} className="hover:text-acento">{nombreInscripcion(r)}</Link> : nombreInscripcion(r)}</td>
                <td className="px-2 py-2 text-right">{p.jugadas}</td><td className="px-2 py-2 text-right">{p.ganadas}</td><td className="px-2 py-2 text-right">{p.perdidas}</td>
                <td className="px-2 py-2 text-right">{dif > 0 ? `+${dif}` : dif}</td><td className="px-3 py-2 text-right text-suave">{p.desempate}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {pasan > 0 && <p className="border-t border-borde px-3 py-2 text-xs text-suave">En verde, los {pasan === 1 ? "que pasan: el primero" : `${pasan} que pasan`} a las llaves finales.</p>}
    </div>
  );
}

function Jornadas({ matches, todas, t, porId, mias }: { matches: Match[]; todas: Match[]; t: Tournament; porId: Map<string, Registration>; mias: Set<string> }) {
  const rondas = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b);
  // Abierta la primera jornada con llaves por jugar; las demás, plegadas.
  const actual = rondas.find((r) => matches.some((m) => m.round === r && m.status !== "confirmado")) ?? rondas.at(-1);
  return (
    <div className="mt-6 space-y-3">
      {rondas.map((r) => {
        const col = matches.filter((m) => m.round === r).sort((a, b) => a.position - b.position), faltan = col.filter((m) => m.status !== "confirmado").length;
        return (
          <details key={r} open={r === actual} className="group">
            <summary className="flex cursor-pointer items-center justify-between rounded-lg border border-borde bg-panel px-4 py-3 text-sm font-semibold hover:border-acento">
              <span>{nombreEtapa(col[0], todas, t.format).replace(/^Grupo \w, j/, "J")}</span>
              <span className="font-normal text-suave">{faltan ? `${faltan === 1 ? "Falta 1 llave" : `Faltan ${faltan} llaves`}` : "Completa"}</span>
            </summary>
            <div className="grid gap-3 py-3 sm:grid-cols-2 lg:grid-cols-3">{col.map((m) => <Llave key={m.id} m={m} porId={porId} mias={mias} />)}</div>
          </details>
        );
      })}
    </div>
  );
}
