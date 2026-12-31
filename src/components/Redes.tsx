import { LISTA_REDES, REDES, type Red } from "@/lib/comunidad";
import { getConfig } from "@/lib/supabase/comunidad";

/** Dibujos genéricos: cámara, nota, personas y video. */
const DIBUJO: Record<Red, React.ReactNode> = {
  instagram: <><path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z" /><circle cx="12" cy="13" r="3.2" /></>,
  tiktok: <><path d="M10 17V5l9-1.5V15" /><circle cx="7.5" cy="17" r="2.5" /><circle cx="16.5" cy="15" r="2.5" /></>,
  facebook: <><circle cx="9" cy="8.5" r="3" /><path d="M3.5 19c0-3.5 2.3-5.5 5.5-5.5s5.5 2 5.5 5.5M15.5 5.8a3 3 0 0 1 0 5.4M17 13.8c2.2 .6 3.5 2.4 3.5 5.2" /></>,
  youtube: <><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m10.5 9.5 4 2.5-4 2.5z" /></>,
};

/** Accesos a las redes oficiales. Si no hay ninguna cargada, no aparece. */
export default async function Redes() {
  const { redes } = await getConfig(), mias = LISTA_REDES.filter((r) => redes[r]);
  if (!mias.length) return null;
  return (
    <section aria-labelledby="redes">
      <h2 id="redes" className="titulo mb-4">Síguenos</h2>
      <ul className="grid gap-4 sm:auto-cols-fr sm:grid-flow-col">
        {mias.map((r) => (
          <li key={r}>
            <a href={redes[r]} target="_blank" rel="noreferrer" className="card flex h-full items-center gap-4 p-4 transition-colors hover:border-acento focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento">
              <svg viewBox="0 0 24 24" aria-hidden className="size-8 shrink-0 text-acento" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round">{DIBUJO[r]}</svg>
              <span><span className="block font-semibold">{REDES[r].nombre}</span><span className="block text-sm text-suave">{REDES[r].que}</span></span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export async function EnlacesRedes() {
  const { redes } = await getConfig();
  return <>{LISTA_REDES.filter((r) => redes[r]).map((r) => <span key={r}><a href={redes[r]} target="_blank" rel="noreferrer" className="underline hover:text-texto">{REDES[r].nombre}</a>{" · "}</span>)}</>;
}
