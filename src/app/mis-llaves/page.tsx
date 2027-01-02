import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import GameBadge from "@/components/GameBadge";
import { ESTADO_LLAVE } from "@/components/Bracket";
import LocalTime from "@/components/LocalTime";
import Vacio from "@/components/Vacio";
import { createClient, getViewer } from "@/lib/supabase/server";
import type { MiLlave } from "@/lib/types";

export const metadata: Metadata = { title: "Mis llaves" };

export default async function MisLlavesPage() {
  if (!(await getViewer())) redirect("/login?next=/mis-llaves");
  const supabase = await createClient();
  await supabase.rpc("confirm_due");
  const { data } = await supabase.rpc("my_matches");
  const llaves = (data ?? []) as MiLlave[];
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="titulo mb-2">Mis llaves</h1>
      <p className="mb-6 text-sm text-suave">Las que te tocan en torneos en curso. Ábrelas para hablar con tu rival y poner los resultados.</p>
      {llaves.length ? (
        <ul className="card divide-y divide-borde">
          {llaves.map((m) => (
            <li key={m.match_id}>
              <Link href={`/llaves/${m.match_id}`} className="block px-5 py-4 hover:bg-white/5">
                <span className="flex flex-wrap items-center gap-2"><GameBadge game={m.game} /><span className="font-semibold wrap-anywhere">Contra {m.rival}</span></span>
                <span className="mt-1 block text-sm text-suave">{m.torneo}{m.scheduled_at && <>, <LocalTime iso={m.scheduled_at} /></>}</span>
                <span className={`mt-1 block text-sm ${m.turno ? "font-semibold text-acento" : ESTADO_LLAVE[m.estado].clase}`}>{m.turno ? "Tu rival puso el resultado: confírmalo" : ESTADO_LLAVE[m.estado].texto}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <Vacio>No tienes llaves por jugar. Cuando se sortee un torneo en el que participes, aparecerán aquí.</Vacio>}
    </div>
  );
}
