import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { actualizarPerfil } from "@/app/acciones";
import SubmitButton from "@/components/SubmitButton";
import Avatar from "@/components/Avatar";
import { JUEGOS, LISTA_JUEGOS, PAISES } from "@/lib/labels";
import type { PlayerGame } from "@/lib/types";

export const metadata: Metadata = { title: "Mi perfil" };

export default async function PerfilPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/perfil");
  const p = viewer.profile;
  const supabase = await createClient();
  const { data } = await supabase.from("player_games").select("*").eq("user_id", viewer.user.id);
  const mios = new Map(((data ?? []) as PlayerGame[]).map((g) => [g.game, g]));

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center gap-4">
        <Avatar src={p.avatar_url} nombre={p.display_name} size={64} />
        <div>
          <h1 className="titulo">Mi perfil</h1>
          <Link href={`/jugadores/${p.id}`} className="text-sm text-acento hover:underline">Ver mi perfil público</Link>
        </div>
      </div>

      <form action={actualizarPerfil} className="card space-y-6 p-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="display_name">Nombre visible / nick</label>
            <input id="display_name" name="display_name" className="input" defaultValue={p.display_name} maxLength={30} required />
          </div>
          <div>
            <label className="label" htmlFor="username">Usuario</label>
            <input id="username" name="username" className="input" defaultValue={p.username ?? ""} pattern="[A-Za-z0-9_]{3,20}" placeholder="ej. maniaco_07" />
          </div>
          <div>
            <label className="label" htmlFor="country">País</label>
            <select id="country" name="country" className="input" defaultValue={p.country ?? ""}>
              <option value="">Sin indicar</option>
              {PAISES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <fieldset>
          <legend className="font-semibold">Mis juegos</legend>
          <p className="mt-1 mb-4 text-sm text-suave">Marca los que juegas para aparecer en su lista de jugadores.</p>
          <div className="divide-y divide-borde border-y border-borde">
            {LISTA_JUEGOS.map((j) => {
              const { nombre, roles, idEtiqueta } = JUEGOS[j];
              const mio = mios.get(j);
              return (
                <div key={j} data-juego={j} className="group py-4">
                  <label className="flex cursor-pointer items-center gap-3 font-semibold">
                    <input type="checkbox" name={`juega_${j}`} defaultChecked={!!mio} className="size-5 accent-acento" />
                    {nombre}
                  </label>
                  <div className="mt-4 hidden gap-5 group-has-[input:checked]:grid sm:grid-cols-2">
                    {Object.keys(roles).length > 0 && (
                      <div>
                        <label className="label" htmlFor={`rol_${j}`}>Línea principal</label>
                        <select id={`rol_${j}`} name={`rol_${j}`} className="input" defaultValue={mio?.role ?? ""}>
                          <option value="">Sin línea fija</option>
                          {Object.entries(roles).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                        </select>
                      </div>
                    )}
                    <div>
                      <label className="label" htmlFor={`id_${j}`}>{idEtiqueta}</label>
                      <input id={`id_${j}`} name={`id_${j}`} className="input" defaultValue={mio?.game_id ?? ""} maxLength={40} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </fieldset>

        <div>
          <label className="label" htmlFor="bio">Sobre mí</label>
          <textarea id="bio" name="bio" className="input min-h-24" defaultValue={p.bio ?? ""} maxLength={300} placeholder="Horarios en los que juegas, logros, qué equipo buscas…" />
        </div>
        <SubmitButton>Guardar cambios</SubmitButton>
      </form>
    </div>
  );
}
