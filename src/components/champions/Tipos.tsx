import { COLOR_TIPO } from "@/components/practica/Distintivo";
import type { Tipo } from "@/lib/practica/pokemon";

export function EtiquetaTipo({ t }: { t: Tipo }) {
  return <span className="inline-block rounded px-2 py-0.5 text-xs font-bold text-black" style={{ background: COLOR_TIPO[t] }}>{t}</span>;
}
export default function Tipos({ t }: { t: Tipo[] }) {
  return <span className="inline-flex flex-wrap gap-1">{t.map((x) => <EtiquetaTipo key={x} t={x} />)}</span>;
}
