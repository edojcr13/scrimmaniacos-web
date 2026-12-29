import type { Juego, Tournament } from "./types";

type InfoJuego = {
  nombre: string;
  corto: string;
  /** Una línea para la portada. */
  lema: string;
  /** Una frase para la página del juego. */
  intro: string;
  formato: string;
  /** Los MOBA se juegan 5 vs 5: las scrims y los torneos exigen equipo. */
  porEquipos: boolean;
  roles: Record<string, string>;
  /** Etiqueta del identificador dentro del juego. */
  idEtiqueta: string;
};

export const JUEGOS: Record<Juego, InfoJuego> = {
  champions: {
    nombre: "Pokémon Champions",
    corto: "Champions",
    lema: "Combates uno contra uno",
    intro: "Encuentra rival, inscríbete en torneos individuales y sube en el ranking de entrenadores.",
    formato: "1 vs 1",
    porEquipos: false,
    roles: {},
    idEtiqueta: "ID de entrenador",
  },
  hok: {
    nombre: "Honor of Kings",
    corto: "HoK",
    lema: "Cinco contra cinco por la corona",
    intro: "Arma tu quinteta, pacta scrims con otros equipos y compite por el primer puesto.",
    formato: "5 vs 5",
    porEquipos: true,
    roles: { clash: "Clash", jungla: "Jungla", mid: "Mid", farm: "Farm", roam: "Roam" },
    idEtiqueta: "ID o nick en el juego",
  },
  mlbb: {
    nombre: "Mobile Legends: Bang Bang",
    corto: "MLBB",
    lema: "Cinco contra cinco sin pausa",
    intro: "Junta a tu escuadra, publica tus scrims y demuestra en torneos quién manda en la región.",
    formato: "5 vs 5",
    porEquipos: true,
    roles: { exp: "EXP", jungla: "Jungla", mid: "Mid", gold: "Gold", roam: "Roam" },
    idEtiqueta: "ID y servidor",
  },
};

export const LISTA_JUEGOS = Object.keys(JUEGOS) as Juego[];

export const SECCIONES = [
  { ruta: "torneos", texto: "Torneos" },
  { ruta: "scrims", texto: "Scrims" },
  { ruta: "equipos", texto: "Equipos" },
  { ruta: "jugadores", texto: "Jugadores" },
  { ruta: "ranking", texto: "Ranking" },
] as const;

export type Seccion = (typeof SECCIONES)[number]["ruta"];

export const ESTADO_TORNEO: Record<Tournament["status"], string> = {
  borrador: "Borrador",
  inscripciones: "Inscripciones abiertas",
  en_curso: "En curso",
  finalizado: "Finalizado",
};

export const PAISES = [
  "Argentina", "Bolivia", "Chile", "Colombia", "Costa Rica", "Cuba", "Ecuador", "El Salvador",
  "España", "Estados Unidos", "Guatemala", "Honduras", "México", "Nicaragua", "Panamá",
  "Paraguay", "Perú", "Puerto Rico", "República Dominicana", "Uruguay", "Venezuela", "Otro",
];

export function nombreRonda(round: number, totalRounds: number) {
  const restantes = totalRounds - round;
  if (restantes === 0) return "Final";
  if (restantes === 1) return "Semifinales";
  if (restantes === 2) return "Cuartos de final";
  if (restantes === 3) return "Octavos de final";
  return `Ronda ${round}`;
}

export function esJuego(v: unknown): v is Juego {
  return typeof v === "string" && Object.hasOwn(JUEGOS, v);
}
