import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Avatar from "@/components/Avatar";
import Vacio from "@/components/Vacio";
import { JUEGOS, esJuego } from "@/lib/labels";
import type { PlayerGame, Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Jugadores" };

type Fila = Pick<PlayerGame, "role"> & { profile: Pick<Profile, "id" | "display_name" | "avatar_url" | "country"> };
type Props = { params: Promise<{ juego: string }>; searchParams: Promise<{ q?: string; rol?: string }> };

export default async function JugadoresPage({ params, searchParams }: Props) {
  const { juego } = await params;
  if (!esJuego(juego)) notFound();
  const { q, rol: rolPedido } = await searchParams;
  const { roles, corto } = JUEGOS[juego];
  const rol = rolPedido && Object.hasOwn(roles, rolPedido) ? rolPedido : undefined;

  const supabase = await createClient();
  let consulta = supabase
    .from("player_games")
    .select("role, profile:profiles!inner(id, display_name, avatar_url, country)")
    .eq("game", juego)
    .order("created_at", { ascending: false })
    .limit(60);
  if (rol) consulta = consulta.eq("role", rol);
  if (q) consulta = consulta.ilike("profile.display_name", `%${q.replace(/[%_,()]/g, "")}%`);
  const { data } = await consulta;
  const jugadores = (data ?? []) as unknown as Fila[];

  const filtro = (valor: string | undefined, texto: string) => (
    <Link
      key={texto}
      href={`/${juego}/jugadores${valor ? `?rol=${valor}` : ""}`}
      aria-current={rol === valor ? "page" : undefined}
      className="rounded-lg bg-white/5 px-3 py-2 text-sm text-suave hover:text-texto aria-[current=page]:bg-acento aria-[current=page]:font-semibold aria-[current=page]:text-black"
    >
      {texto}
    </Link>
  );

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h1 className="titulo">Jugadores</h1>
        <form className="flex gap-2">
          {rol && <input type="hidden" name="rol" value={rol} />}
          <input name="q" defaultValue={q} placeholder="Buscar por nick" aria-label="Buscar por nick" className="input w-56" />
          <button className="btn-secundario">Buscar</button>
        </form>
      </div>
      {Object.keys(roles).length > 0 && (
        <div className="mb-5 flex flex-wrap gap-2">
          {filtro(undefined, "Todos")}
          {Object.entries(roles).map(([valor, texto]) => filtro(valor, texto))}
        </div>
      )}
      {jugadores.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {jugadores.map(({ role, profile: p }) => (
            <Link key={p.id} href={`/jugadores/${p.id}`} className="card flex items-center gap-3 p-4 transition hover:border-acento">
              <Avatar src={p.avatar_url} nombre={p.display_name} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{p.display_name}</p>
                <p className="text-xs text-suave">{[role && roles[role], p.country].filter(Boolean).join(", ")}</p>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <Vacio>
          {q || rol ? "Ningún jugador coincide con la búsqueda." : `Aún no hay jugadores de ${corto}.`}{" "}
          <Link href="/perfil" className="text-acento hover:underline">Agrega {corto} a tu perfil</Link>
        </Vacio>
      )}
    </div>
  );
}
