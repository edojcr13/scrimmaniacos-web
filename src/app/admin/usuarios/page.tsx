import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import Vacio from "@/components/Vacio";
import { createClient, getViewer } from "@/lib/supabase/server";
import ListaUsuarios, { type Registrado } from "./ListaUsuarios";

export const metadata: Metadata = { title: "Personas registradas" };

export default async function UsuariosPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/admin/usuarios");
  if (!viewer.profile.is_admin) redirect("/?error=" + encodeURIComponent("Esta sección es solo para la administración."));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_users");

  return (
    <div>
      <Link href="/admin" className="text-sm text-acento hover:underline">Volver a administración</Link>
      <h1 className="titulo mt-2">Personas registradas</h1>
      <p className="mt-2 mb-6 max-w-2xl text-sm text-suave">Todos los que han entrado con su cuenta, desde el más reciente, y los juegos en los que publicaron su ficha.{viewer.profile.is_owner ? " El correo, el contacto de registro y quién acepta novedades solo los ves tú. Para enviar información, filtra por «Aceptan novedades» y descarga la lista." : ""}</p>
      {error ? <Vacio>No pudimos cargar la lista. Vuelve a intentarlo en un momento.</Vacio> : <ListaUsuarios lista={(data ?? []) as unknown as Registrado[]} esDueno={!!viewer.profile.is_owner} />}
    </div>
  );
}
