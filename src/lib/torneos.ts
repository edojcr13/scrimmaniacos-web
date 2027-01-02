import { nombreRonda } from "./labels";
import { SUPABASE_URL } from "./supabase/env";
import type { Formato, Match, Tournament } from "./types";

export const BUCKET_TORNEOS = "torneos";
export const BUCKET_CAPTURAS = "capturas";
export const urlTorneo = (ruta: string) => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET_TORNEOS}/${ruta}`;
export const urlCaptura = (ruta: string) => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET_CAPTURAS}/${ruta}`;

/** Jugadores confirmados que pide un equipo para formalizar su inscripción. */
export const MINIMO_EQUIPO = 5;

export const FORMATOS: Record<Formato, { nombre: string; texto: string }> = {
  simple: { nombre: "Eliminación simple", texto: "Quien pierde una llave queda fuera." },
  doble: { nombre: "Doble eliminación", texto: "Hay llave de ganadores y de perdedores. Se puede perder una vez y seguir; la segunda derrota elimina." },
  liga: { nombre: "Todos contra todos (Round Robin)", texto: "Cada uno juega contra todos. Gana quien termina primero en la tabla." },
  suizo: { nombre: "Sistema suizo", texto: "Todos juegan las mismas rondas contra rivales con resultados parecidos. Nadie queda eliminado." },
  grupos: { nombre: "Grupos y llaves finales", texto: "Primero se juega por grupos y los mejores pasan a eliminación simple." },
};
export const LISTA_FORMATOS = Object.keys(FORMATOS) as Formato[];

/** Detalle propio de la modalidad, para la ficha del torneo. */
export function detalleFormato(t: Pick<Tournament, "format" | "swiss_rounds" | "groups" | "qualify">) {
  if (t.format === "suizo" && t.swiss_rounds) return `${t.swiss_rounds} rondas`;
  if (t.format === "grupos") return `${t.groups ?? 2} grupos, pasan ${t.qualify ?? 2} de cada uno`;
  return null;
}

export const letraGrupo = (n: number) => String.fromCharCode(64 + n);

/** Nombre de la etapa a la que pertenece una llave. */
export function nombreEtapa(m: Pick<Match, "bracket" | "round" | "group_no">, todas: Pick<Match, "bracket" | "round">[], formato: Formato) {
  const total = Math.max(...todas.filter((x) => x.bracket === m.bracket).map((x) => x.round), m.round);
  switch (m.bracket) {
    case "liga": return `Jornada ${m.round}`;
    case "suizo": return `Ronda ${m.round}`;
    case "grupo": return `Grupo ${letraGrupo(m.group_no ?? 1)}, jornada ${m.round}`;
    case "f": return m.round === 1 ? "Gran final" : "Final de desempate";
    case "l": return m.round === total ? "Final de perdedores" : `Perdedores, ronda ${m.round}`;
    default: return formato !== "doble" ? nombreRonda(m.round, total) : m.round === total ? "Final de ganadores" : `Ganadores, ronda ${m.round}`;
  }
}
/** Pase directo: la llave se resolvió sin jugarse. */
export const esPase = (m: Pick<Match, "a_bye" | "b_bye">) => m.a_bye || m.b_bye;
