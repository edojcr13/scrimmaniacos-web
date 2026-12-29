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

/** Tipos de Pokémon habituales para autocompletar. No indica cuáles permite el reglamento vigente. */
const LISTA = `Venusaur Planta/Veneno, Charizard Fuego/Volador, Blastoise Agua, Pikachu Eléctrico, Raichu Eléctrico, Clefable Hada, Ninetales Fuego, Ninetales de Alola Hielo/Hada, Arcanine Fuego, Arcanine de Hisui Fuego/Roca, Alakazam Psíquico, Machamp Lucha, Slowbro Agua/Psíquico, Gengar Fantasma/Veneno, Kangaskhan Normal, Starmie Agua/Psíquico, Scizor Bicho/Acero, Gyarados Agua/Volador, Vaporeon Agua, Jolteon Eléctrico, Flareon Fuego, Espeon Psíquico, Umbreon Siniestro, Leafeon Planta, Glaceon Hielo, Sylveon Hada, Aerodactyl Roca/Volador, Snorlax Normal, Dragonite Dragón/Volador, Meganium Planta, Typhlosion Fuego, Typhlosion de Hisui Fuego/Fantasma, Feraligatr Agua, Ampharos Eléctrico, Azumarill Agua/Hada, Politoed Agua, Slowking Agua/Psíquico, Steelix Acero/Tierra, Heracross Bicho/Lucha, Skarmory Acero/Volador, Houndoom Siniestro/Fuego, Tyranitar Roca/Siniestro, Pelipper Agua/Volador, Gardevoir Psíquico/Hada, Gallade Psíquico/Lucha, Sableye Siniestro/Fantasma, Aggron Acero/Roca, Medicham Lucha/Psíquico, Manectric Eléctrico, Sharpedo Agua/Siniestro, Camerupt Fuego/Tierra, Torkoal Fuego, Altaria Dragón/Volador, Milotic Agua, Absol Siniestro, Glalie Hielo, Metagross Acero/Psíquico, Salamence Dragón/Volador, Torterra Planta/Tierra, Infernape Fuego/Lucha, Empoleon Agua/Acero, Luxray Eléctrico, Roserade Planta/Veneno, Garchomp Dragón/Tierra, Lucario Lucha/Acero, Hippowdon Tierra, Toxicroak Veneno/Lucha, Abomasnow Planta/Hielo, Weavile Siniestro/Hielo, Rhyperior Tierra/Roca, Gliscor Tierra/Volador, Mamoswine Hielo/Tierra, Froslass Hielo/Fantasma, Rotom Lavado Eléctrico/Agua, Rotom Calor Eléctrico/Fuego, Rotom Corte Eléctrico/Planta, Serperior Planta, Emboar Fuego/Lucha, Samurott Agua, Samurott de Hisui Agua/Siniestro, Excadrill Tierra/Acero, Audino Normal, Conkeldurr Lucha, Whimsicott Planta/Hada, Krookodile Tierra/Siniestro, Cofagrigus Fantasma, Garbodor Veneno, Zoroark Siniestro, Zoroark de Hisui Normal/Fantasma, Reuniclus Psíquico, Vanilluxe Hielo, Emolga Eléctrico/Volador, Chandelure Fantasma/Fuego, Beartic Hielo, Golurk Tierra/Fantasma, Hydreigon Siniestro/Dragón, Volcarona Bicho/Fuego, Chesnaught Planta/Lucha, Delphox Fuego/Psíquico, Greninja Agua/Siniestro, Talonflame Fuego/Volador, Vivillon Bicho/Volador, Florges Hada, Meowstic Psíquico, Aegislash Acero/Fantasma, Aromatisse Hada, Slurpuff Hada, Clawitzer Agua, Heliolisk Eléctrico/Normal, Tyrantrum Roca/Dragón, Aurorus Roca/Hielo, Hawlucha Lucha/Volador, Dedenne Eléctrico/Hada, Goodra Dragón, Goodra de Hisui Acero/Dragón, Klefki Acero/Hada, Trevenant Fantasma/Planta, Gourgeist Fantasma/Planta, Avalugg Hielo, Noivern Volador/Dragón, Decidueye Planta/Fantasma, Incineroar Fuego/Siniestro, Primarina Agua/Hada, Toucannon Normal/Volador, Crabominable Lucha/Hielo, Lycanroc Roca, Toxapex Veneno/Agua, Mudsdale Tierra, Araquanid Agua/Bicho, Salazzle Veneno/Fuego, Tsareena Planta, Oranguru Normal/Psíquico, Passimian Lucha, Mimikyu Fantasma/Hada, Kommo-o Dragón/Lucha, Rillaboom Planta, Cinderace Fuego, Inteleon Agua, Corviknight Volador/Acero, Dragapult Dragón/Fantasma, Grimmsnarl Siniestro/Hada, Hatterene Psíquico/Hada, Indeedee Psíquico/Normal, Wyrdeer Normal/Psíquico, Kleavor Bicho/Roca, Basculegion Agua/Fantasma, Sneasler Lucha/Veneno, Meowscarada Planta/Siniestro, Skeledirge Fuego/Fantasma, Quaquaval Agua/Lucha, Maushold Normal, Garganacl Roca, Armarouge Fuego/Psíquico, Ceruledge Fuego/Fantasma, Bellibolt Eléctrico, Kilowattrel Eléctrico/Volador, Scovillain Planta/Fuego, Espathra Psíquico, Tinkaton Hada/Acero, Palafin Agua, Orthworm Acero, Glimmora Roca/Veneno, Farigiraf Normal/Psíquico, Kingambit Siniestro/Acero, Annihilape Lucha/Fantasma, Dondozo Agua, Tatsugiri Dragón/Agua, Baxcalibur Dragón/Hielo, Gholdengo Acero/Fantasma, Sinistcha Planta/Fantasma, Archaludon Acero/Dragón, Hydrapple Planta/Dragón, Amoonguss Planta/Veneno`;

export const POKEMON: Record<string, [Tipo, Tipo | ""]> = Object.fromEntries(
  LISTA.split(", ").map((x) => {
    const i = x.lastIndexOf(" ");
    const [a, b = ""] = x.slice(i + 1).split("/");
    return [x.slice(0, i), [a as Tipo, b as Tipo | ""]];
  }),
);
