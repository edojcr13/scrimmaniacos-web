import type { Tipo } from "@/lib/practica/pokemon";

/** PS, Ataque, Defensa, Ataque Especial, Defensa Especial, Velocidad. */
export type Seis = [number, number, number, number, number, number];
export const ESTADISTICAS = ["PS", "Ataque", "Defensa", "At. Esp.", "Def. Esp.", "Velocidad"] as const;
export const ATK = 1, DEF = 2, SPA = 3, SPD = 4, VEL = 5;

export type Especie = { id: string; n: string; t: Tipo[]; s: Seis; h: string[]; kg: number; /** Está en los niveles competitivos más altos de Showdown. */ usado?: 1; nota?: string };
export type Pokemon = Especie & { num: number; m: string[]; nfe?: 1; roles?: string[] };
export type Mega = Especie & { de: string; piedra: string };

export type Cambios = Partial<Record<"atk" | "def" | "spa" | "spd" | "spe" | "accuracy" | "evasion", number>>;
export type Secundario = { c: number; e?: string; v?: string; b?: Cambios; yo?: Cambios };
/** Efectos de un movimiento en forma que el motor puede calcular. */
export type Efecto = {
  b?: Cambios; yo?: Cambios; sec?: Secundario[]; e?: string; dren?: number; ret?: number; gol?: number | [number, number]; cura?: number; crit?: number;
  clima?: string; campo?: string; cambia?: 1; cae?: 1; lado?: string; v?: string; sala?: string; con?: "def"; conRival?: 1; contra?: "def" | "spd";
  fijo?: number; ohko?: 1; sf?: 1; ign?: 1; saca?: 1;
};
export type Categoria = "F" | "E" | "X";
export type Movimiento = {
  n: string; t: Tipo; c: Categoria; p: number; /** 0 si no puede fallar. */ a: number; pp: number; pr?: number;
  o: "uno" | "azar" | "usuario" | "todos" | "rivales" | "campo" | "equipo" | "ladoRival" | "aliado"; d: string; f: string[]; x?: Efecto;
};
export type Habilidad = { n: string; d: string };
export type Objeto = { n: string; g: "mega" | "baya" | "resiste" | "tipo" | "otro"; d: string; t?: Tipo; mega?: string[]; lanza?: number };
export type Naturaleza = { n: string; mas?: number; menos?: number };

export type Base = {
  reglamento: string; fecha: string; pokemon: Pokemon[]; megas: Mega[]; formas: (Omit<Especie, "kg"> & { de: string })[];
  movimientos: Record<string, Movimiento>; habilidades: Record<string, Habilidad>; objetos: Record<string, Objeto>; naturalezas: Record<string, Naturaleza>;
};
