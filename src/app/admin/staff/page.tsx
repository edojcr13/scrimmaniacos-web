import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { cambiarStaff } from "@/app/acciones";
import Avatar from "@/components/Avatar";
import LocalTime from "@/components/LocalTime";
import SubmitButton from "@/components/SubmitButton";
import Vacio from "@/components/Vacio";
import type { Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Staff" };

type Persona = Pick<Profile, "id" | "display_name" | "username" | "avatar_url" | "is_admin" | "is_owner">;
type Registro = { id: number; action: string; detail: string; created_at: string; actor: { display_name: string } | null };

const CAMPOS = "id, display_name, username, avatar_url, is_admin, is_owner";

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/admin/staff");
  if (!viewer.profile.is_admin) redirect("/?error=" + encodeURIComponent("Esta sección es solo para la administración."));
  const esDueno = !!viewer.profile.is_owner;
  const { q: pedido } = await searchParams;
  const q = typeof pedido === "string" ? pedido.replace(/[%_,()*\\".]/g, "").trim() : "";

  const supabase = await createClient();
  const [{ data: staff }, { data: hallados }, { data: registro }] = await Promise.all([
    supabase.from("profiles").select(CAMPOS).eq("is_admin", true).order("is_owner", { ascending: false }).order("display_name"),
    esDueno
      ? (q ? supabase.from("profiles").select(CAMPOS).eq("is_admin", false).or(`display_name.ilike.%${q}%,username.ilike.%${q}%`) : supabase.from("profiles").select(CAMPOS).eq("is_admin", false)).order("created_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] }),
    supabase.from("staff_log").select("id, action, detail, created_at, actor:profiles(display_name)").order("created_at", { ascending: false }).limit(50),
  ]);
  const equipo = (staff ?? []) as unknown as Persona[];
  const resultados = (hallados ?? []) as unknown as Persona[];
  const cambios = (registro ?? []) as unknown as Registro[];

  const fila = (p: Persona, dar: boolean) => (
    <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Avatar src={p.avatar_url} nombre={p.display_name} size={36} />
      <div className="min-w-0 flex-1">
        <Link href={`/jugadores/${p.id}`} className="font-semibold hover:text-acento">{p.display_name}</Link>
        {p.username && <p className="text-xs text-suave">@{p.username}</p>}
      </div>
      {p.is_owner ? (
        <span className="rounded bg-acento px-2 py-0.5 text-xs font-bold text-black">Dueño</span>
      ) : esDueno ? (
        <form action={cambiarStaff}>
          <input type="hidden" name="user_id" value={p.id} />
          <input type="hidden" name="staff" value={dar ? "si" : "no"} />
          <SubmitButton
            className={dar ? "btn-primario" : "btn-peligro"}
            confirmar={dar ? `¿Dar permiso de administración a ${p.display_name}?` : `¿Quitar el permiso a ${p.display_name}?`}
          >
            {dar ? "Dar permiso" : "Quitar permiso"}
          </SubmitButton>
        </form>
      ) : null}
    </li>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <div>
        <Link href="/admin" className="text-sm text-acento hover:underline">Volver a administración</Link>
        <h1 className="titulo mt-2">Staff</h1>
        <p className="mt-2 text-sm text-suave">El staff crea y edita torneos, sortea brackets, fija resultados, resuelve disputas y cancela scrims. Solo el dueño da o quita permisos.</p>
      </div>

      <ul className="card divide-y divide-borde">{equipo.map((p) => fila(p, false))}</ul>

      {esDueno && (
        <section>
          <h2 className="mb-3 font-semibold">Agregar a alguien</h2>
          <p className="mb-3 text-sm text-suave">Primero debe entrar a la web con Google, Discord o Twitch. Aquí salen los últimos en registrarse; también puedes buscar o ver a <Link href="/admin/usuarios" className="text-acento hover:underline">todas las personas registradas</Link>.</p>
          <form className="mb-4 flex gap-3">
            <input name="q" defaultValue={q} required className="input" placeholder="Nombre o usuario" aria-label="Nombre o usuario" />
            <button className="btn-secundario">Buscar</button>
          </form>
          {resultados.length ? (
            <ul className="card divide-y divide-borde">{resultados.map((p) => fila(p, true))}</ul>
          ) : (
            <Vacio>{q ? "No encontramos a nadie con ese nombre, o ya forma parte del staff." : "Todos los registrados ya forman parte del staff."}</Vacio>
          )}
        </section>
      )}

      <section>
        <h2 className="mb-3 font-semibold">Registro de cambios</h2>
        {cambios.length ? (
          <ul className="card divide-y divide-borde text-sm">
            {cambios.map((c) => (
              <li key={c.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3">
                <span className="font-semibold">{c.actor?.display_name ?? "Cuenta borrada"}</span>
                <span>{c.action.charAt(0).toLowerCase() + c.action.slice(1)}: {c.detail}</span>
                <span className="ml-auto text-xs text-suave"><LocalTime iso={c.created_at} /></span>
              </li>
            ))}
          </ul>
        ) : (
          <Vacio>Todavía no hay cambios registrados.</Vacio>
        )}
      </section>
    </div>
  );
}
