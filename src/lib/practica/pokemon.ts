import lista from "@/lib/champions/lista.json";

export const TIPOS = ["Normal", "Fuego", "Agua", "Planta", "Eléctrico", "Hielo", "Lucha", "Veneno", "Tierra", "Volador", "Psíquico", "Bicho", "Roca", "Fantasma", "Dragón", "Siniestro", "Acero", "Hada"] as const;
export type Tipo = (typeof TIPOS)[number];
export type Miembro = { n: string; t1: Tipo | ""; t2: Tipo | "" };

/** Tipo atacante → [x2, x0.5, x0], con los índices de TIPOS. */
const TABLA: [number[], number[], number[]][] = [
  [[], [12, 16], [13]],
  [[3, 5, 11, 16], [1, 2, 12, 14], []],
  [[1, 8, 12], [2, 3, 14], []],
  [[2, 8, 12], [1, 3, 7, 9, 11, 14, 16], []],
  [[2, 9], [3, 4, 14], [8]],
  [[3, 8, 9, 14], [1, 2, 5, 16], []],
  [[0, 5, 12, 15, 16], [7, 9, 10, 11, 17], [13]],
  [[3, 17], [7, 8, 12, 13], [16]],
  [[1, 4, 7, 12, 16], [3, 11], [9]],
  [[3, 6, 11], [4, 12, 16], []],
  [[6, 7], [10, 16], [15]],
  [[3, 10, 15], [1, 6, 7, 9, 13, 16, 17], []],
  [[1, 5, 9, 11], [6, 8, 16], []],
  [[10, 13], [15], [0]],
  [[14], [16], [17]],
  [[10, 13], [6, 15, 17], []],
  [[5, 12, 17], [1, 2, 4, 16], []],
  [[6, 14, 15], [1, 7, 16], []],
];

export function eficacia(ataque: Tipo, defensa: (Tipo | "")[]) {
  const [doble, medio, nulo] = TABLA[TIPOS.indexOf(ataque)];
  return defensa.reduce((x, t) => {
    if (!t) return x;
    const i = TIPOS.indexOf(t);
    return x * (doble.includes(i) ? 2 : medio.includes(i) ? 0.5 : nulo.includes(i) ? 0 : 1);
  }, 1);
}

/** Pokémon del reglamento vigente con sus tipos. */
export const POKEMON = Object.fromEntries((lista.base as [string, Tipo, Tipo?][]).map(([n, a, b]) => [n, [a, b ?? ""]])) as Record<string, [Tipo, Tipo | ""]>;
export const MEGAS = Object.fromEntries((lista.megas as [string, Tipo, Tipo?][]).map(([n, a, b]) => [n, [a, b ?? ""]])) as Record<string, [Tipo, Tipo | ""]>;
