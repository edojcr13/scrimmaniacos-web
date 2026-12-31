import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { guardarRegistro } from "@/app/acciones";
import SubmitButton from "@/components/SubmitButton";
import { createClient, getViewer } from "@/lib/supabase/server";
import { OTRO, PREFIJOS, partirNumero } from "@/lib/telefono";

export const metadata: Metadata = { title: "Completa tu registro" };

export default async function RegistroPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const destino = typeof next === "string" ? next : "/";
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(destino)}`);
  const supabase = await createClient();
  const [{ data: registro }, { data: publico }] = await Promise.all([
    supabase.from("member_private").select("whatsapp, discord, correo, novedades").eq("user_id", viewer.user.id).maybeSingle(),
    supabase.from("player_contacts").select("whatsapp, discord").eq("user_id", viewer.user.id).maybeSingle(),
  ]);
  const previo = registro ? registro.whatsapp : publico?.whatsapp;
  const pais = (await headers()).get("x-vercel-ip-country");
  const { prefijo, numero } = previo ? partirNumero(previo) : { prefijo: PREFIJOS.find((p) => p[0] === pais)?.[2] ?? "", numero: "" };

  return (
    <div className="mx-auto max-w-md py-8">
      <form action={guardarRegistro} className="card space-y-5 p-6 sm:p-8">
        <input type="hidden" name="next" value={destino} />
        <header>
          <h1 className="titulo">{registro ? "Tus datos de contacto" : "Un último paso"}</h1>
          <p className="mt-2 text-sm text-suave">
            {registro ? "Cambia tus datos o decide si quieres recibir novedades." : "¿Cómo te contactamos? De preferencia tu WhatsApp. Si no tienes, deja tu Discord o tu correo. Llena al menos uno."}
          </p>
        </header>
        <div>
          <label className="label" htmlFor="prefijo">País de tu número</label>
          <select id="prefijo" name="prefijo" className="input" defaultValue={prefijo}>
            <option value="">Elige tu país</option>
            {PREFIJOS.map(([iso, nombre, p]) => <option key={iso} value={p}>{nombre} ({p})</option>)}
            <option value={OTRO}>Otro país (escribe el número con su código)</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="numero">WhatsApp</label>
          <input id="numero" name="numero" type="tel" autoComplete="tel-national" className="input" defaultValue={numero} maxLength={24} />
        </div>
        <div>
          <label className="label" htmlFor="discord">Discord</label>
          <input id="discord" name="discord" className="input" defaultValue={(registro ? registro.discord : publico?.discord) ?? ""} maxLength={60} placeholder="Tu usuario" />
        </div>
        <div>
          <label className="label" htmlFor="correo">Correo</label>
          <input id="correo" name="correo" type="email" autoComplete="email" className="input" defaultValue={registro?.correo ?? ""} maxLength={120} />
        </div>
        <p className="text-xs text-suave">Es privado: no aparece en tu perfil. Solo lo ve el dueño de la web, para tu cuenta y los torneos en los que participes.</p>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="novedades" value="si" defaultChecked={!!registro?.novedades} className="mt-1 size-4 shrink-0 accent-acento" />
          <span>Quiero recibir torneos y novedades de Scrim Maniacos por WhatsApp, Discord o correo. Es opcional y puedo cancelarlo cuando quiera.</span>
        </label>
        <p className="text-xs text-suave">¿Tienes menos de 14 años? Pide a tu mamá, papá o tutor que complete esto con sus datos.</p>
        <SubmitButton className="btn-primario w-full py-3">{registro ? "Guardar cambios" : "Completar registro"}</SubmitButton>
        <p className="text-xs text-suave">Lee cómo cuidamos tus datos en la <Link href="/privacidad" className="underline hover:text-texto">política de privacidad</Link>.</p>
      </form>
    </div>
  );
}
