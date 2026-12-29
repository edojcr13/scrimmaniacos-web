import { HOK } from "./practica/hok";
import { MLBB } from "./practica/mlbb";
import { POKEMON } from "./practica/pokemon";
import type { Juego } from "./types";

/** Sugerencias al escribir. No limitan: se puede poner un personaje que no esté aquí. */
export const PERSONAJES: Record<Juego, string[]> = {
  champions: Object.keys(POKEMON),
  hok: HOK.heroes.map((h) => h.n),
  mlbb: MLBB.heroes.map((h) => h.n),
};
