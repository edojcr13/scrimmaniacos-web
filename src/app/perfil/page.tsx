import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { actualizarPerfil } from "@/app/acciones";
import SubmitButton from "@/components/SubmitButton";
import Avatar from "@/components/Avatar";
import { JUEGOS, LISTA_JUEGOS, PAISES } from "@/lib/labels";
import type { Juego, PlayerContact } from "@/lib/types";

export const metadata: Metadata = { title: "Mi perfil" };

export default async function PerfilPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/perfil");
  const p = viewer.profile;
  const supabase = await createClient();
  const [{ data: fichas }, { data: datosContacto }] = await Promise.all([
    supabase.from("player_games").select("game").eq("user_id", viewer.user.id),
    supabase.from("player_contacts").select("*").eq("user_id", viewer.user.id).maybeSingle(),
  ]);
  const mios = new Set(((fichas ?? []) as { game: Juego }[]).map((g) => g.game));
  const contacto = datosContacto as PlayerContact | null;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center gap-4">
        <Avatar src={p.avatar_url} nombre={p.display_name} size={64} />
        <div>
          <h1 className="titulo">Mi perfil</h1>
          <Link href={`/jugadores/${p.id}`} className="text-sm text-acento hover:underline">Ver mi perfil público</Link>
        </div>
      </div>

      <section className="mb-8">
        <h2 className="font-semibold">Mis juegos</h2>
        <p className="mt-1 mb-4 text-sm text-suave">Publica una ficha por cada juego con tu línea, estadísticas y personajes.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {LISTA_JUEGOS.map((j) => (
            <Link key={j} href={`/${j}/ficha`} data-juego={j} className="card border-t-4 border-t-acento p-4 hover:border-acento">
              <span className="block font-semibold">{JUEGOS[j].nombre}</span>
              <span className="mt-1 block text-sm text-acento">{mios.has(j) ? "Editar ficha" : "Crear ficha"}</span>
            </Link>
          ))}
        </div>
      </section>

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
          <legend className="font-semibold">Contacto</legend>
          <p className="mt-1 mb-4 text-sm text-suave">Es opcional. Lo verá cualquier persona que entre con su cuenta, nunca un visitante sin sesión.</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="discord">Discord</label>
              <input id="discord" name="discord" className="input" defaultValue={contacto?.discord ?? ""} maxLength={60} />
            </div>
            <div>
              <label className="label" htmlFor="whatsapp">WhatsApp con código de país</label>
              <input id="whatsapp" name="whatsapp" type="tel" className="input" defaultValue={contacto?.whatsapp ?? ""} placeholder="+51 999 999 999" />
            </div>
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
