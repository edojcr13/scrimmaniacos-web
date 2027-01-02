import Image from "next/image";
import Link from "next/link";
import { createClient, getViewer } from "@/lib/supabase/server";
import { getCuadros } from "@/lib/supabase/cuadros";
import { cerrarSesion } from "@/app/acciones";
import { JUEGOS, LISTA_JUEGOS } from "@/lib/labels";
import Avatar from "./Avatar";
import Cuadro from "./Cuadro";
import { Suspense } from "react";
import { EnlaceEnVivo } from "./EnVivo";
import EnlaceActivo from "./EnlaceActivo";

export default async function Nav() {
  const [viewer, cuadros] = await Promise.all([getViewer(), getCuadros()]);

  // Lo que espera a esta persona: equipos por confirmar, llaves por jugar y, para el staff, llamados.
  let avisos: { href: string; texto: string; clase: string }[] = [];
  if (viewer) {
    const supabase = await createClient();
    const [{ count: invitaciones }, { data: llaves }, { count: llamados }] = await Promise.all([
      supabase.from("team_invites").select("team_id", { count: "exact", head: true }).eq("user_id", viewer.user.id),
      supabase.rpc("my_matches"),
      viewer.profile.is_admin ? supabase.from("matches").select("id", { count: "exact", head: true }).not("help_at", "is", null) : Promise.resolve({ count: 0 }),
    ]);
    const n = llaves?.length ?? 0, cuantos = (x: number, uno: string, varios: string) => (x === 1 ? uno : `${x} ${varios}`);
    avisos = [
      ...(llamados ? [{ href: "/admin", texto: cuantos(llamados, "1 llamado", "llamados"), clase: "bg-red-400" }] : []),
      ...(n ? [{ href: "/mis-llaves", texto: cuantos(n, "1 llave", "llaves"), clase: "bg-sky-300" }] : []),
      ...(invitaciones ? [{ href: "/perfil#invitaciones", texto: cuantos(invitaciones, "1 invitación", "invitaciones"), clase: "bg-acento" }] : []),
    ];
  }

  return (
    <header className="sticky top-0 z-20 border-b border-borde bg-fondo/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-3 font-display text-base font-black tracking-wide sm:text-lg">
          <span className="flex size-12 items-center justify-center rounded-lg border border-borde bg-black p-1">
            <Cuadro medio={cuadros.logo}>
              <Image src="/logo-sm.webp" alt="" width={400} height={236} priority unoptimized className="w-full" />
            </Cuadro>
          </span>
          <span>SCRIM <span className="text-acento">MANIACOS</span></span>
        </Link>
        <nav aria-label="Juegos" className="order-3 flex w-full flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-suave sm:order-none sm:w-auto">
          {LISTA_JUEGOS.map((j) => (
            <span key={j} data-juego={j}>
              <EnlaceActivo href={`/${j}`} className="hover:text-texto aria-[current=page]:text-acento">{JUEGOS[j].corto}</EnlaceActivo>
            </span>
          ))}
          <EnlaceActivo href="/ranking" className="hover:text-texto aria-[current=page]:text-acento">Ranking</EnlaceActivo>
          <Suspense><EnlaceEnVivo /></Suspense>
          {viewer?.profile.is_admin && <EnlaceActivo href="/admin" className="hover:text-texto aria-[current=page]:text-acento">Admin</EnlaceActivo>}
          {viewer?.profile.is_designer && !viewer.profile.is_admin && <EnlaceActivo href="/admin/apariencia" className="hover:text-texto aria-[current=page]:text-acento">Apariencia</EnlaceActivo>}
        </nav>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
          {viewer ? (
            <>
              {avisos.map((a) => <Link key={a.href} href={a.href} className={`rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap text-black hover:opacity-90 ${a.clase}`}>{a.texto}</Link>)}
              <Link href="/perfil" className="flex items-center gap-2 text-sm hover:text-acento">
                <Avatar src={viewer.profile.avatar_url} nombre={viewer.profile.display_name} size={28} />
                <span className="hidden sm:inline">{viewer.profile.display_name}</span>
              </Link>
              <form action={cerrarSesion}>
                <button className="text-xs text-suave hover:text-texto">Salir</button>
              </form>
            </>
          ) : (
            <Link href="/login" className="btn-primario">Entrar</Link>
          )}
        </div>
      </div>
    </header>
  );
}
