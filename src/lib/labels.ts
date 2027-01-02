import type { Juego, Puesto, Tournament } from "./types";

type InfoJuego = {
  nombre: string;
  corto: string;
  /** Textos de la tarjeta de la portada. */
  etiqueta: string;
  lema: string;
  /** Una frase para la página del juego. */
  intro: string;
  formato: string;
  /** Los MOBA se juegan 5 vs 5: las scrims y los torneos exigen equipo. */
  porEquipos: boolean;
  roles: Record<string, string>;
  /** Etiqueta del identificador dentro del juego. */
  idEtiqueta: string;
  /** Cómo se llaman los personajes que elige el jugador. */
  personajes: string;
};

export const JUEGOS: Record<Juego, InfoJuego> = {
  champions: {
    nombre: "Pokémon Champions",
    corto: "Champions",
    etiqueta: "Combate estratégico",
    lema: "Scrims diarias, formatos oficiales y torneos de liga competitiva.",
    intro: "Encuentra rival, inscríbete en torneos individuales y sube en el ranking de entrenadores.",
    formato: "1 vs 1",
    porEquipos: false,
    roles: {},
    idEtiqueta: "ID de entrenador",
    personajes: "Pokémon",
  },
  hok: {
    nombre: "Honor of Kings",
    corto: "HoK",
    etiqueta: "MOBA 5 vs 5",
    lema: "Domina la Grieta con tu escuadra en scrims competitivas y copas.",
    intro: "Arma tu quinteta, pacta scrims con otros equipos y compite por el primer puesto.",
    formato: "5 vs 5",
    porEquipos: true,
    roles: { clash: "Clash", jungla: "Jungla", mid: "Mid", farm: "Farm", roam: "Roam" },
    idEtiqueta: "ID o nick en el juego",
    personajes: "Héroes",
  },
  mlbb: {
    nombre: "Mobile Legends: Bang Bang",
    corto: "MLBB",
    etiqueta: "MOBA mobile 5 vs 5",
    lema: "Tierra del Amanecer, lista para tus scrims y torneos.",
    intro: "Junta a tu escuadra, publica tus scrims y demuestra en torneos quién manda en la región.",
    formato: "5 vs 5",
    porEquipos: true,
    roles: { exp: "EXP", jungla: "Jungla", mid: "Mid", gold: "Gold", roam: "Roam" },
    idEtiqueta: "ID y servidor",
    personajes: "Héroes",
  },
};

export const LISTA_JUEGOS = Object.keys(JUEGOS) as Juego[];

export const PUESTOS: Record<Puesto, string> = { capitan: "Capitán", subcapitan: "Subcapitán", titular: "Titular", suplente: "Suplente" };
/** Jugadores de un equipo además del capitán y el subcapitán. */
export const MAX_JUGADORES = 6;
export const MAX_EQUIPO = MAX_JUGADORES + 2;

/** Héroes o Pokémon que caben en una ficha. */
export const MAX_HEROES = 5;

export const SECCIONES = [
  { ruta: "torneos", texto: "Torneos" },
  { ruta: "scrims", texto: "Scrims" },
  { ruta: "equipos", texto: "Equipos" },
  { ruta: "jugadores", texto: "Jugadores" },
  { ruta: "fichas", texto: "Fichas", solo: "champions" },
  { ruta: "constructor", texto: "Constructor", solo: "champions" },
  { ruta: "calculadora", texto: "Calculadora", solo: "champions" },
  { ruta: "practica", texto: "Práctica" },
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
