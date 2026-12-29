"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import MarcoImagen from "@/components/champions/MarcoImagen";
import Tipos from "@/components/champions/Tipos";
import { clave } from "@/lib/catalogo";
import { ESTADISTICAS, type Seis } from "@/lib/champions/tipos";
import { TIPOS, type Tipo } from "@/lib/practica/pokemon";

export type Tarjeta = { id: string; n: string; t: Tipo[]; s: Seis; h: string[]; roles: string[]; img?: string; mega?: true };

export default function ListaPokemon({ lista, roles }: { lista: Tarjeta[]; roles: string[] }) {
  const [q, setQ] = useState(""), [tipo, setTipo] = useState(""), [rol, setRol] = useState(""), [orden, setOrden] = useState(""), [mega, setMega] = useState(false);
  const vistos = useMemo(() => {
    const k = clave(q);
    const r = lista.filter((p) => (!k || clave(p.n).includes(k) || p.h.some((h) => clave(h).includes(k))) && (!tipo || p.t.includes(tipo as Tipo)) && (!rol || p.roles.includes(rol)) && (!mega || p.mega));
    const i = orden === "" ? -1 : Number(orden);
    return i < 0 ? r : [...r].sort((a, b) => (i === 6 ? b.s.reduce((x, y) => x + y, 0) - a.s.reduce((x, y) => x + y, 0) : b.s[i] - a.s[i]));
  }, [lista, q, tipo, rol, orden, mega]);

  return (
    <div>
      <div className="card mb-6 grid grid-cols-2 gap-4 p-5 lg:grid-cols-4">
        <div className="col-span-2 lg:col-span-1"><label className="label" htmlFor="q">Nombre o habilidad</label><input id="q" type="search" className="input" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div><label className="label" htmlFor="tipo">Tipo</label><select id="tipo" className="input" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todos</option>{TIPOS.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div><label className="label" htmlFor="rol">Función</label><select id="rol" className="input" value={rol} onChange={(e) => setRol(e.target.value)}><option value="">Todas</option>{roles.map((r) => <option key={r}>{r}</option>)}</select></div>
        <div><label className="label" htmlFor="orden">Ordenar por</label><select id="orden" className="input" value={orden} onChange={(e) => setOrden(e.target.value)}><option value="">Nombre</option>{ESTADISTICAS.map((n, i) => <option key={n} value={i}>{n}</option>)}<option value="6">Suma de estadísticas</option></select></div>
        <label className="col-span-full flex cursor-pointer items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5 accent-acento" checked={mega} onChange={(e) => setMega(e.target.checked)} />Solo los que megaevolucionan</label>
      </div>
      <p role="status" className="mb-4 text-sm text-suave">{vistos.length === 1 ? "1 Pokémon" : `${vistos.length} Pokémon`}</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {vistos.map((p) => (
          <li key={p.id} style={{ contentVisibility: "auto", containIntrinsicSize: "auto 270px" }}>
            <Link href={`/champions/fichas/${p.id}`} className="card flex h-full flex-col gap-3 p-3 hover:border-acento">
              <MarcoImagen src={p.img} n={p.n} className="w-full" />
              <span className="leading-tight font-semibold">{p.n}</span>
              <Tipos t={p.t} />
              {orden !== "" && <span className="text-sm text-suave">{orden === "6" ? `Suma ${p.s.reduce((x, y) => x + y, 0)}` : `${ESTADISTICAS[Number(orden)]} ${p.s[Number(orden)]}`}</span>}
            </Link>
          </li>
        ))}
      </ul>
      {!vistos.length && <p className="card p-6 text-center text-sm text-suave">Ningún Pokémon coincide. Prueba con menos filtros.</p>}
    </div>
  );
}
