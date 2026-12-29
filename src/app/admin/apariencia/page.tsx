import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { getCuadros } from "@/lib/supabase/cuadros";
import { cambiarDisenador } from "@/app/acciones";
import Avatar from "@/components/Avatar";
import Emblema from "@/components/Emblema";
import SubmitButton from "@/components/SubmitButton";
import Vacio from "@/components/Vacio";
import { GRUPOS, MAX_MB, MAX_SEGUNDOS, type Slot } from "@/lib/cuadros";
import type { Juego, Profile } from "@/lib/types";
import EditorCuadro from "./EditorCuadro";

export const metadata: Metadata = { title: "Apariencia" };

type Persona = Pick<Profile, "id" | "display_name" | "username" | "avatar_url">;
const CAMPOS = "id, display_name, username, avatar_url";

function Original({ slot }: { slot: Slot }) {
  if (slot === "logo") return <Image src="/logo-sm.webp" alt="" width={400} height={236} unoptimized className="w-full" />;
  const juego = slot.split("-")[1] as Juego;
  return <span data-juego={juego} className="h-3/4"><Emblema juego={juego} className="h-full text-acento" /></span>;
}

export default async function AparienciaPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/admin/apariencia");
  const esDueno = !!viewer.profile.is_owner;
  if (!esDueno && !viewer.profile.is_designer) {
    redirect("/?error=" + encodeURIComponent("Solo el dueño y quien él designe pueden cambiar las imágenes."));
  }
  const { q: pedido } = await searchParams;
  const q = typeof pedido === "string" ? pedido.replace(/[%_,()*\\".]/g, "").trim() : "";

  const supabase = await createClient();
  const [cuadros, { data: designados }, { data: hallados }] = await Promise.all([
    getCuadros(),
    esDueno
      ? supabase.from("profiles").select(CAMPOS).eq("is_designer", true).eq("is_owner", false).order("display_name")
      : Promise.resolve({ data: [] }),
    esDueno && q
      ? supabase.from("profiles").select(CAMPOS).eq("is_designer", false).eq("is_owner", false).or(`display_name.ilike.%${q}%,username.ilike.%${q}%`).limit(10)
      : Promise.resolve({ data: [] }),
  ]);
  const con = (designados ?? []) as unknown as Persona[];
  const sin = (hallados ?? []) as unknown as Persona[];

  const fila = (p: Persona, dar: boolean) => (
    <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Avatar src={p.avatar_url} nombre={p.display_name} size={36} />
      <div className="min-w-0 flex-1">
        <Link href={`/jugadores/${p.id}`} className="font-semibold hover:text-acento">{p.display_name}</Link>
        {p.username && <p className="text-xs text-suave">@{p.username}</p>}
      </div>
      <form action={cambiarDisenador}>
        <input type="hidden" name="user_id" value={p.id} />
        <input type="hidden" name="permiso" value={dar ? "si" : "no"} />
        <SubmitButton className={dar ? "btn-primario" : "btn-peligro"} confirmar={dar ? `¿Dejar que ${p.display_name} cambie las imágenes?` : `¿Quitar el permiso a ${p.display_name}?`}>
          {dar ? "Dar permiso" : "Quitar permiso"}
        </SubmitButton>
      </form>
    </li>
  );

  return (
    <div className="space-y-12">
      <div className="max-w-3xl">
        {viewer.profile.is_admin && <Link href="/admin" className="text-sm text-acento hover:underline">Volver a administración</Link>}
        <h1 className="titulo mt-2">Apariencia</h1>
        <p className="mt-2 text-sm text-suave">
          Puedes poner una imagen (JPG, PNG o WebP), un GIF o un video corto (MP4 o WebM). Las fotos se ajustan solas al tamaño del cuadro.
          Los GIF y videos pueden pesar hasta {MAX_MB} MB, y los videos durar hasta {MAX_SEGUNDOS} segundos; se repiten y van sin sonido.
          Un MP4 pesa mucho menos que un GIF y se ve mejor.
        </p>
        <p className="mt-2 text-sm text-suave">Sube arte propio o que tengas permiso de usar. Las imágenes de héroes y Pokémon van en <Link href="/admin/personajes" className="text-acento hover:underline">Personajes</Link>.</p>
      </div>

      {GRUPOS.map((g) => (
        <section key={g.titulo}>
          <h2 className="titulo">{g.titulo}</h2>
          <p className="mt-1 mb-4 text-sm text-suave">{g.texto}</p>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {g.cuadros.map((c) => (
              <EditorCuadro key={c.slot} cuadro={c} actual={cuadros[c.slot]}><Original slot={c.slot} /></EditorCuadro>
            ))}
          </div>
        </section>
      ))}

      {esDueno && (
        <section className="max-w-3xl">
          <h2 className="titulo">Quién puede cambiar las imágenes</h2>
          <p className="mt-1 mb-4 text-sm text-suave">Tú siempre puedes. Este permiso es aparte del de staff: quien lo tenga solo entra a esta página y a Personajes. Primero debe haber entrado a la web.</p>
          {con.length > 0 && <ul className="card mb-4 divide-y divide-borde">{con.map((p) => fila(p, false))}</ul>}
          <form className="mb-4 flex gap-3">
            <input name="q" defaultValue={q} required className="input" placeholder="Nombre o usuario" aria-label="Nombre o usuario" />
            <button className="btn-secundario">Buscar</button>
          </form>
          {q && (sin.length ? (
            <ul className="card divide-y divide-borde">{sin.map((p) => fila(p, true))}</ul>
          ) : (
            <Vacio>No encontramos a nadie con ese nombre, o ya tiene el permiso.</Vacio>
          ))}
        </section>
      )}
    </div>
  );
}
