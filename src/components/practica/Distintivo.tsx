import { CLASES, type Clase } from "@/lib/practica/moba";

/** Iniciales: "Li Bai" → LB, "Erin" → Er. */
function iniciales(n: string) {
  const p = n.replace(/[()]/g, "").split(/[\s.&-]+/).filter(Boolean);
  return p.length > 1 ? (p[0][0] + p[1][0]).toUpperCase() : n.slice(0, 2);
}

function Circulo({ nombre, fondo, size }: { nombre: string; fondo: string; size: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full border-2 border-black/30 font-rotulo leading-none font-bold text-black"
      style={{ width: size, height: size, fontSize: size * 0.44, background: fondo }}
    >
      {nombre ? iniciales(nombre) : ""}
    </span>
  );
}

/** Distintivo propio de un héroe: iniciales sobre el color de su clase. */
export function DistintivoHeroe({ nombre, clase, size = 32 }: { nombre: string; clase?: Clase; size?: number }) {
  return <Circulo nombre={nombre} fondo={clase ? CLASES[clase].color : "#d4d4d8"} size={size} />;
}

export const COLOR_TIPO: Record<string, string> = {
  Normal: "#c4c1a4", Fuego: "#ff9650", Agua: "#76a6ff", Planta: "#7fd66a", Eléctrico: "#ffdc3d", Hielo: "#9ce6e4",
  Lucha: "#ee7268", Veneno: "#cc80d8", Tierra: "#e6c56e", Volador: "#b3a5fb", Psíquico: "#ff86a8", Bicho: "#bccb3a",
  Roca: "#cdb766", Fantasma: "#a48fd0", Dragón: "#9c82ff", Siniestro: "#a79080", Acero: "#c2c2dc", Hada: "#f7a8d8",
};

/** Distintivo de un Pokémon: iniciales sobre los colores de sus tipos. */
export function DistintivoPokemon({ nombre, t1, t2, size = 32 }: { nombre: string; t1: string; t2: string; size?: number }) {
  const a = COLOR_TIPO[t1] ?? "#52525b", b = COLOR_TIPO[t2] ?? a;
  return <Circulo nombre={nombre} fondo={`linear-gradient(135deg, ${a} 50%, ${b} 50%)`} size={size} />;
}

export function LeyendaClases({ usadas }: { usadas: Clase[] }) {
  return (
    <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-suave" aria-label="Colores por clase">
      {(Object.keys(CLASES) as Clase[]).filter((c) => usadas.includes(c)).map((c) => (
        <li key={c} className="flex items-center gap-1.5">
          <span className="size-3 rounded-full" style={{ background: CLASES[c].color }} />{CLASES[c].nombre}
        </li>
      ))}
    </ul>
  );
}
