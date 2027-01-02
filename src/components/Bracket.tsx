import Link from "next/link";
import { nombreInscripcion } from "@/lib/datos";
import { esPase, nombreEtapa } from "@/lib/torneos";
import type { Formato, Match, Registration } from "@/lib/types";
import LocalTime from "./LocalTime";

export const ESTADO_LLAVE: Record<Match["status"], { texto: string; clase: string }> = {
  pendiente: { texto: "Por jugar", clase: "text-suave" },
  reportado: { texto: "Falta que el rival confirme", clase: "text-sky-300" },
  disputa: { texto: "En revisión", clase: "text-red-300" },
  confirmado: { texto: "Final", clase: "text-emerald-300" },
};

type Datos = { porId: Map<string, Registration>; /** Inscripciones que represento: mis llaves se resaltan. */ mias: Set<string> };

/** Llaves por columnas. `matches` son las de un solo cuadro (ganadores, perdedores o final). */
export default function Bracket({ matches, todas, formato, ...d }: { matches: Match[]; todas: Match[]; formato: Formato } & Datos) {
  const visibles = matches.filter((m) => !(m.a_bye && m.b_bye));
  const rondas = [...new Set(visibles.map((m) => m.round))].sort((a, b) => a - b);
  return (
    <div className="overflow-x-auto pb-2" tabIndex={0} role="group" aria-label="Llaves. Desliza hacia los lados para ver todas las rondas.">
      <div className="flex min-w-max gap-6">
        {rondas.map((r) => {
          const col = visibles.filter((m) => m.round === r).sort((a, b) => a.position - b.position);
          return (
            <div key={r} className="flex w-60 flex-col">
              <h4 className="mb-3 text-center text-sm font-semibold text-suave">{nombreEtapa(col[0], todas, formato)}</h4>
              <div className="flex flex-1 flex-col justify-around gap-3">{col.map((m) => <Llave key={m.id} m={m} {...d} />)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Una llave, que abre su página con las rondas y el chat. */
export function Llave({ m, porId, mias }: { m: Match } & Datos) {
  const mia = (!!m.a_id && mias.has(m.a_id)) || (!!m.b_id && mias.has(m.b_id));
  const lado = (id: string | null, bye: boolean) => (bye ? "Pase directo" : id ? nombreInscripcion(porId.get(id)) : "Por definir");
  const cuerpo = (
    <>
      <Lado nombre={lado(m.a_id, m.a_bye)} score={m.score_a} gana={!!m.winner_id && m.winner_id === m.a_id} vacio={!m.a_id} />
      <span className="block border-t border-borde" />
      <Lado nombre={lado(m.b_id, m.b_bye)} score={m.score_b} gana={!!m.winner_id && m.winner_id === m.b_id} vacio={!m.b_id} />
      {!esPase(m) && (
        <span className={`flex justify-between gap-2 bg-fondo/60 px-3 py-1 text-xs ${m.help_at ? "text-red-300" : ESTADO_LLAVE[m.status].clase}`}>
          <span>{m.help_at ? "Con la administración" : ESTADO_LLAVE[m.status].texto}</span>
          {mia && m.status !== "confirmado" ? <span className="font-semibold text-acento">Tu llave</span> : m.scheduled_at && m.status !== "confirmado" && <span className="text-suave"><LocalTime iso={m.scheduled_at} /></span>}
        </span>
      )}
    </>
  );
  const clase = `card block overflow-hidden text-sm ${mia && m.status !== "confirmado" ? "border-acento" : ""}`;
  if (esPase(m) || !m.a_id || !m.b_id) return <div className={`${clase} ${esPase(m) ? "opacity-60" : ""}`}>{cuerpo}</div>;
  return <Link href={`/llaves/${m.id}`} className={`${clase} transition-colors hover:border-acento focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento`}>{cuerpo}</Link>;
}

function Lado({ nombre, score, gana, vacio }: { nombre: string; score: number | null; gana: boolean; vacio: boolean }) {
  return (
    <span className={`flex items-center justify-between gap-2 px-3 py-2 ${gana ? "bg-acento/10 font-semibold text-acento" : ""}`}>
      <span className={`truncate ${vacio ? "text-suave" : ""}`}>{nombre}</span>
      <span className="font-mono">{score ?? ""}</span>
    </span>
  );
}
