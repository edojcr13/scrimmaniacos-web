import type { Personaje } from "@/lib/catalogo";
import { CLASES, type Clase } from "@/lib/practica/moba";

/** Iniciales: "Li Bai" → LB, "Erin" → Er. */
function iniciales(n: string) {
  const p = n.replace(/[()]/g, "").split(/[\s.&-]+/).filter(Boolean);
  return p.length > 1 ? (p[0][0] + p[1][0]).toUpperCase() : n.slice(0, 2);
}

export const COLOR_TIPO: Record<string, string> = {
  Normal: "#c4c1a4", Fuego: "#ff9650", Agua: "#76a6ff", Planta: "#7fd66a", Eléctrico: "#ffdc3d", Hielo: "#9ce6e4",
  Lucha: "#ee7268", Veneno: "#cc80d8", Tierra: "#e6c56e", Volador: "#b3a5fb", Psíquico: "#ff86a8", Bicho: "#bccb3a",
  Roca: "#cdb766", Fantasma: "#a48fd0", Dragón: "#9c82ff", Siniestro: "#a79080", Acero: "#c2c2dc", Hada: "#f7a8d8",
};

function fondo({ clase, t1 }: Personaje) {
  if (t1) return "#0a0a0c";
  return clase ? CLASES[clase].color : "#d4d4d8";
}

/** Imagen de referencia del personaje o, si es un héroe sin imagen, sus iniciales sobre el color de su clase. */
export function Distintivo({ p, size = 32 }: { p: Personaje; size?: number }) {
  // Los Pokémon reservan el espacio de su imagen oficial: sin ella, el marco queda vacío.
  if (p.t1 && !p.img) return <span aria-hidden className="inline-block shrink-0 rounded-lg border border-borde bg-fondo" style={{ width: size, height: size }} />;
  return (
    <span
      aria-hidden
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-black/30 font-rotulo leading-none font-bold text-black"
      style={{ width: size, height: size, fontSize: size * 0.44, background: p.n ? fondo(p) : "#52525b" }}
    >
      {p.img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.img} alt="" width={size} height={size} loading="lazy" draggable={false} className="absolute inset-0 size-full object-cover" />
      ) : p.n && iniciales(p.n)}
    </span>
  );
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
