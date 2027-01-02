"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { invitarJugador } from "@/app/acciones";
import type { Candidato, Juego } from "@/lib/types";
import BuscarJugador from "./BuscarJugador";

/** Agrega jugadores a un equipo ya creado. */
export default function Invitar({ equipo, juego, elegidos, faltaSub }: { equipo: string; juego: Juego; elegidos: string[]; faltaSub: boolean }) {
  const router = useRouter();
  const [sub, setSub] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  async function agregar(c: Candidato) {
    setOcupado(true);
    const r = await invitarJugador(equipo, c.id, sub && faltaSub ? "subcapitan" : "titular").catch(() => ({ error: "No se pudo agregar. Intenta de nuevo." }));
    setOcupado(false);
    setSub(false);
    setAviso(r.error ? { ok: false, texto: r.error } : { ok: true, texto: `Agregaste a ${c.nombre}. Falta que confirme.` });
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <BuscarJugador id="agregar" juego={juego} etiqueta="Agregar jugador" elegidos={elegidos} ocupado={ocupado} onElegir={agregar} />
      {faltaSub && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={sub} onChange={(e) => setSub(e.target.checked)} className="size-4 accent-acento" /> Agregarlo como subcapitán
        </label>
      )}
      {aviso && <p role="status" className={`text-sm ${aviso.ok ? "text-emerald-300" : "text-red-300"}`}>{aviso.texto}</p>}
    </div>
  );
}
