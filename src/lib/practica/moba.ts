export const CLASES = {
  tanque: { nombre: "Tanque", color: "#7db4ff" },
  luchador: { nombre: "Luchador", color: "#ff9d85" },
  asesino: { nombre: "Asesino", color: "#cf9bff" },
  mago: { nombre: "Mago", color: "#5fdcf0" },
  tirador: { nombre: "Tirador", color: "#ffd257" },
  soporte: { nombre: "Soporte", color: "#74e39a" },
} as const;
export type Clase = keyof typeof CLASES;

export type Heroe = {
  n: string;
  /** Líneas, la principal primero. */
  l: string[];
  tier: string;
  wr?: number;
  /** Tipo de daño: físico, mágico o sin clasificar. */
  d: "F" | "M" | "?";
  frente: boolean;
  control: boolean;
  clase?: Clase;
  /** Imagen de referencia, si la administración puso una. */
  img?: string;
  /** Héroes que lo castigan. */
  por: string[];
  /** Héroes a los que castiga. */
  contra: string[];
};

export type DatosMoba = { heroes: Heroe[]; notas: string[]; fuentes: { texto: string; url: string }[]; sinRepetir: boolean };

export const separar = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

export function construir(o: {
  /** "linea,linea|tier|Héroe 50.1, Héroe" por renglón. */
  tiers: [string[], string, string][];
  lineasExtra?: Record<string, string>;
  /** [héroe, lo castigan, castiga a] */
  cruces: [string, string, string][];
  /** Clase principal; si un héroe se repite, vale la primera. */
  clases: Partial<Record<Clase, string>>;
  wr?: string; magicos: string; sinTipo: string; frente: string; control: string; lineaMagica: string;
}): Heroe[] {
  const h = new Map<string, Heroe & { p: Set<string>; c: Set<string> }>();
  for (const [l, tier, nombres] of o.tiers) for (const x of separar(nombres)) {
    const m = /^(.*?)(?: (\d+\.\d))?$/.exec(x)!;
    h.set(m[1], { n: m[1], l: [...l], tier, wr: m[2] ? Number(m[2]) : undefined, d: "F", frente: false, control: false, por: [], contra: [], p: new Set(), c: new Set() });
  }
  for (const [linea, nombres] of Object.entries(o.lineasExtra ?? {})) for (const n of separar(nombres)) {
    const x = h.get(n);
    if (x && !x.l.includes(linea)) x.l.push(linea);
  }
  for (const x of separar(o.wr ?? "")) { const m = /^(.*) ([\d.]+)$/.exec(x); if (m && h.has(m[1])) h.get(m[1])!.wr = Number(m[2]); }
  const enlazar = (gana: string, pierde: string) => { const g = h.get(gana), p = h.get(pierde); if (g && p) { g.c.add(pierde); p.p.add(gana); } };
  for (const [n, por, contra] of o.cruces) { separar(por).forEach((x) => enlazar(x, n)); separar(contra).forEach((x) => enlazar(n, x)); }
  const mag = separar(o.magicos), sin = separar(o.sinTipo), fr = separar(o.frente), ct = separar(o.control);
  const claseDe = new Map<string, Clase>();
  for (const [c, nombres] of Object.entries(o.clases)) for (const n of separar(nombres)) if (!claseDe.has(n)) claseDe.set(n, c as Clase);
  return [...h.values()].map(({ p, c, ...x }) => ({
    ...x,
    d: (sin.includes(x.n) ? "?" : x.l[0] === o.lineaMagica || mag.includes(x.n) ? "M" : "F") as Heroe["d"],
    frente: fr.includes(x.n), control: ct.includes(x.n), clase: claseDe.get(x.n),
    // Si dos listas se contradicen, el cruce no cuenta para nadie.
    por: [...p].filter((y) => !c.has(y)), contra: [...c].filter((y) => !p.has(y)),
  })).sort((a, b) => a.n.localeCompare(b.n));
}
