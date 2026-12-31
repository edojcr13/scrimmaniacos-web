import { urlDiscord } from "@/lib/comunidad";
import { getConfig, getDiscord } from "@/lib/supabase/comunidad";
import IconoChat from "./IconoChat";

const BOTON = "inline-flex items-center justify-center gap-2 rounded-lg bg-[#4752c4] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5865f2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/** Bloque del Discord oficial. Si no hay enlace configurado, no aparece. */
export default async function Discord() {
  const d = await getDiscord();
  if (!d) return null;
  const s = d.servidor, activos = s?.voz.filter((v) => v.gente) ?? [];
  return (
    <section className="card flex flex-wrap items-center gap-5 p-5 text-left sm:p-6">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {s?.icono ? <img src={s.icono} alt="" width={56} height={56} className="size-14 rounded-2xl" /> : <span className="flex size-14 items-center justify-center rounded-2xl bg-[#4752c4] text-white"><IconoChat className="size-7" /></span>}
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="font-semibold">Habla con la comunidad en Discord</h2>
        <p className="mt-1 text-sm text-suave">Es el canal oficial para coordinar tus partidas y hablar por voz mientras juegas.</p>
        {s && <p className="mt-1 text-sm"><span className="text-emerald-300">{s.enLinea.toLocaleString("es")} en línea</span> de {s.miembros.toLocaleString("es")} miembros</p>}
        {activos.length > 0 && <p className="mt-1 text-sm text-suave">En voz ahora: {activos.map((v) => `${v.nombre} (${v.gente})`).join(", ")}</p>}
      </div>
      <a href={urlDiscord(d.codigo)} target="_blank" rel="noreferrer" className={BOTON}><IconoChat />Entrar al Discord</a>
    </section>
  );
}

/** Aviso corto para las páginas donde los jugadores coordinan. */
export async function DiscordCorto({ children }: { children: React.ReactNode }) {
  const { discord } = await getConfig();
  if (!discord) return null;
  return (
    <div className="card space-y-3 p-5 text-sm">
      <p>{children}</p>
      <a href={urlDiscord(discord.codigo)} target="_blank" rel="noreferrer" className={BOTON}><IconoChat />Entrar al Discord</a>
    </div>
  );
}

export async function EnlaceDiscord() {
  const { discord } = await getConfig();
  return discord ? <><a href={urlDiscord(discord.codigo)} target="_blank" rel="noreferrer" className="underline hover:text-texto">Discord oficial</a>{" · "}</> : null;
}
