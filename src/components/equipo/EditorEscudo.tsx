"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { guardarEscudo } from "@/app/acciones";
import Logo from "@/components/TeamLogo";
import { subirEscudo } from "@/lib/escudo";
import type { Team } from "@/lib/types";
import ElegirImagen from "./ElegirImagen";

/** Cambia la imagen de un equipo ya creado. */
export default function EditorEscudo({ equipo, userId }: { equipo: Pick<Team, "id" | "tag" | "logo_url">; userId: string }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  async function guardar(blob: Blob) {
    setOcupado(true);
    setAviso(null);
    const r = await subirEscudo(userId, blob);
    const error = "error" in r ? r.error : (await guardarEscudo(equipo.id, r.ruta)).error;
    setOcupado(false);
    setAviso(error ? { ok: false, texto: error } : { ok: true, texto: "Imagen actualizada." });
    router.refresh();
  }

  return (
    <div>
      <ElegirImagen texto={equipo.logo_url ? "Cambiar imagen" : "Subir imagen"} ocupado={ocupado} onLista={guardar} onError={(texto) => setAviso({ ok: false, texto })}>
        <Logo equipo={equipo} size={72} />
      </ElegirImagen>
      {aviso && <p role="status" className={`mt-3 text-sm ${aviso.ok ? "text-emerald-300" : "text-red-300"}`}>{aviso.texto}</p>}
    </div>
  );
}
