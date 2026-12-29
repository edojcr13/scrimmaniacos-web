import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { eliminarFicha, guardarFicha } from "@/app/acciones";
import SubmitButton from "@/components/SubmitButton";
import { PERSONAJES } from "@/lib/personajes";
import { JUEGOS, MAX_HEROES, esJuego } from "@/lib/labels";
import type { PlayerContact, PlayerGame, PlayerHero } from "@/lib/types";

export const metadata: Metadata = { title: "Mi ficha" };

export default async function FichaPage({ params }: { params: Promise<{ juego: string }> }) {
  const { juego } = await params;
  if (!esJuego(juego)) notFound();
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=/${juego}/ficha`);
  const { nombre, roles, idEtiqueta, personajes } = JUEGOS[juego];

  const supabase = await createClient();
  const [{ data }, { data: contacto }] = await Promise.all([
    supabase.from("player_games").select("*, player_heroes(hero, matches, win_rate, position)").eq("user_id", viewer.user.id).eq("game", juego).maybeSingle(),
    supabase.from("player_contacts").select("*").eq("user_id", viewer.user.id).maybeSingle(),
  ]);
  const ficha = data as unknown as (PlayerGame & { player_heroes: PlayerHero[] }) | null;
  const heroes = [...(ficha?.player_heroes ?? [])].sort((a, b) => a.position - b.position);
  const c = contacto as PlayerContact | null;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="titulo">Mi ficha de {nombre}</h1>
      <p className="mt-2 mb-6 text-sm text-suave">Con ella los equipos te encuentran al buscar jugadores. Copia los números de tu perfil dentro del juego.</p>

      <form action={guardarFicha} className="card space-y-6 p-6">
        <input type="hidden" name="game" value={juego} />
        <div className="grid gap-5 sm:grid-cols-2">
          {Object.keys(roles).length > 0 && (
            <div>
              <label className="label" htmlFor="role">Línea principal</label>
              <select id="role" name="role" className="input" defaultValue={ficha?.role ?? ""}>
                <option value="">Sin línea fija</option>
                {Object.entries(roles).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="label" htmlFor="game_id">{idEtiqueta}</label>
            <input id="game_id" name="game_id" className="input" defaultValue={ficha?.game_id ?? ""} maxLength={40} />
          </div>
          <div>
            <label className="label" htmlFor="matches">Partidas jugadas</label>
            <input id="matches" name="matches" type="number" min={0} max={200000} className="input" defaultValue={ficha?.matches ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="win_rate">% de victorias</label>
            <input id="win_rate" name="win_rate" type="number" min={0} max={100} step={0.1} className="input" defaultValue={ficha?.win_rate ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="clan">Clan en el juego</label>
            <input id="clan" name="clan" className="input" defaultValue={ficha?.clan ?? ""} maxLength={40} />
          </div>
        </div>

        <fieldset>
          <legend className="mb-3 font-semibold">{personajes} que más usas</legend>
          <datalist id="personajes">{PERSONAJES[juego].map((h) => <option key={h} value={h} />)}</datalist>
          <div className="grid grid-cols-[1fr_5rem_5.5rem] gap-x-3 gap-y-2">
            <span className="label">Nombre</span><span className="label">% vict.</span><span className="label">Partidas</span>
            {Array.from({ length: MAX_HEROES }, (_, i) => {
              const h = heroes[i];
              const n = i + 1;
              return [
                <input key={`h${n}`} name={`heroe_${n}`} list="personajes" autoComplete="off" maxLength={40} className="input" defaultValue={h?.hero ?? ""} aria-label={`Nombre ${n}`} />,
                <input key={`w${n}`} name={`heroe_wr_${n}`} type="number" min={0} max={100} step={0.1} className="input" defaultValue={h?.win_rate ?? ""} aria-label={`Porcentaje de victorias ${n}`} />,
                <input key={`p${n}`} name={`heroe_partidas_${n}`} type="number" min={0} max={200000} className="input" defaultValue={h?.matches ?? ""} aria-label={`Partidas ${n}`} />,
              ];
            })}
          </div>
        </fieldset>

        <label className="flex cursor-pointer items-center gap-3 font-semibold">
          <input type="checkbox" name="looking_for_team" defaultChecked={ficha?.looking_for_team} className="size-5 accent-acento" />
          Estoy buscando equipo
        </label>
        {!c?.discord && !c?.whatsapp && (
          <p className="text-sm text-suave">Todavía no tienes contacto. <Link href="/perfil" className="text-acento hover:underline">Agrégalo en tu perfil</Link> para que puedan escribirte.</p>
        )}
        <SubmitButton>{ficha ? "Guardar ficha" : "Publicar ficha"}</SubmitButton>
      </form>

      {ficha && (
        <form action={eliminarFicha} className="mt-4">
          <input type="hidden" name="game" value={juego} />
          <SubmitButton className="btn-peligro" confirmar={`¿Quitar tu ficha de ${nombre}?`}>Quitar mi ficha</SubmitButton>
        </form>
      )}
    </div>
  );
}
