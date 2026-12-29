import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import MarcoImagen from "@/components/champions/MarcoImagen";
import TablaMovimientos from "@/components/champions/TablaMovimientos";
import Tipos, { EtiquetaTipo } from "@/components/champions/Tipos";
import { urlPersonaje } from "@/lib/catalogo";
import { estadistica } from "@/lib/champions/calculo";
import { ajustesDeHabilidad, defensas, enfrentar, naturalezasUtiles, objetosUtiles, roles, sinergias, type Razon, type Rival } from "@/lib/champions/ficha";
import { getBase } from "@/lib/champions/servidor";
import { ESTADISTICAS, type Base, type Especie, type Seis } from "@/lib/champions/tipos";
import { getFilasPersonajes } from "@/lib/supabase/personajes";
import { getViewer } from "@/lib/supabase/server";

type Props = { params: Promise<{ juego: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const p = (await getBase()).pokemon.find((x) => x.id === id);
  return { title: p ? `Ficha de ${p.n}` : "Ficha" };
}

function Barras({ s, antes }: { s: Seis; antes?: Seis }) {
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-suave"><tr><th className="pb-1 font-medium">Estadística</th><th className="pb-1 font-medium">Base</th><th className="pb-1"><span className="sr-only">Barra</span></th><th className="pb-1 text-right font-medium">En combate</th></tr></thead>
      <tbody className="tabular-nums">
        {s.map((v, i) => (
          <tr key={i}>
            <th className="w-24 py-1 text-left font-medium">{ESTADISTICAS[i]}</th>
            <td className="w-20 py-1 font-semibold">{v}{antes && antes[i] !== v && <span className={v > antes[i] ? "text-emerald-300" : "text-red-300"}> {v > antes[i] ? "+" : ""}{v - antes[i]}</span>}</td>
            <td className="py-1"><span className="block h-2 rounded bg-white/10"><span className="block h-2 rounded bg-acento" style={{ width: `${Math.min(100, (v / 200) * 100)}%` }} /></span></td>
            <td className="w-24 py-1 text-right text-suave">{estadistica(i, v, 0, { n: "", ...(i && { menos: i }) })} a {estadistica(i, v, 32, { n: "", ...(i && { mas: i }) })}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Debilidades({ e, b }: { e: Especie; b: Base }) {
  const d = defensas(e.t), nota = ajustesDeHabilidad(e, b);
  const filas = [["4", "Recibe el cuádruple"], ["2", "Recibe el doble"], ["0.5", "Recibe la mitad"], ["0.25", "Recibe la cuarta parte"], ["0", "No le afecta"]] as const;
  return (
    <div className="space-y-3 text-sm">
      {filas.filter(([k]) => d[k].length).map(([k, t]) => <div key={k}><p className="mb-1 text-suave">{t}</p><div className="flex flex-wrap gap-1">{d[k].map((x) => <EtiquetaTipo key={x} t={x} />)}</div></div>)}
      {nota.map((n) => <p key={n}>{n}</p>)}
    </div>
  );
}

const Habilidades = ({ e, b }: { e: Especie; b: Base }) => (
  <dl className="space-y-3 text-sm">{e.h.map((h) => <div key={h}><dt className="font-semibold">{b.habilidades[h].n}</dt><dd className="text-suave">{b.habilidades[h].d}</dd></div>)}</dl>
);
const Razones = ({ lista }: { lista: Razon[] }) => (
  <dl className="space-y-3 text-sm">{lista.map((r) => <div key={r.titulo}><dt className="font-semibold">{r.titulo}</dt><dd className="text-suave">{r.porque}</dd></div>)}</dl>
);

export default async function FichaPokemonPage({ params }: Props) {
  const { juego, id } = await params;
  if (juego !== "champions") notFound();
  const [b, filas, viewer] = await Promise.all([getBase(), getFilasPersonajes("champions"), getViewer()]);
  const mega = b.megas.find((m) => m.id === id);
  if (mega) redirect(`/champions/fichas/${mega.de}#megas`);
  const p = b.pokemon.find((x) => x.id === id);
  if (!p) notFound();

  const img = new Map(filas.filter((f) => f.image).map((f) => [f.name, urlPersonaje(f.image!)]));
  const megas = b.megas.filter((m) => m.de === p.id), base = new Map(b.megas.map((m) => [m.id, m.de]));
  const { amenazas, presas } = enfrentar(p, p.m, b);
  const edita = !!viewer && (viewer.profile.is_admin || viewer.profile.is_designer);

  const Rivales = ({ lista, vacio }: { lista: Rival[]; vacio: string }) => lista.length ? (
    <ul className="space-y-4">
      {lista.map((r) => (
        <li key={r.id} className="flex gap-3 text-sm">
          <MarcoImagen src={img.get(r.n)} n={r.n} className="size-14" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><Link href={`/champions/fichas/${base.get(r.id) ?? r.id}`} className="font-semibold hover:text-acento">{r.n}</Link><Tipos t={r.t} /></div>
            <p className="mt-1 text-suave">{r.porque}</p>
          </div>
        </li>
      ))}
    </ul>
  ) : <p className="text-sm text-suave">{vacio}</p>;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <Link href="/champions/fichas" className="text-acento hover:underline">Volver a las fichas</Link>
        {edita && <Link href={`/admin/champions?q=${encodeURIComponent(p.n)}`} className="btn-secundario">Editar datos</Link>}
      </div>

      <section className="grid gap-6 md:grid-cols-[16rem_1fr]">
        <MarcoImagen src={img.get(p.n)} n={p.n} className="w-full max-w-64" />
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{p.n}</h1>
          <div className="mt-3"><Tipos t={p.t} /></div>
          {p.nota && <p className="mt-4 max-w-2xl text-sm whitespace-pre-line">{p.nota}</p>}
          <div className="mt-5 max-w-xl"><Barras s={p.s} /></div>
          <p className="mt-2 text-xs text-suave">«En combate» va del mínimo al máximo a nivel 50, según puntos y naturaleza. Suma de base: {p.s.reduce((x, y) => x + y, 0)}.</p>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <section className="card p-5"><h2 className="titulo mb-4">Funciones</h2>{(() => { const r = roles(p, p.m, b); return r.length ? <Razones lista={r} /> : <p className="text-sm text-suave">Ninguna de sus estadísticas o movimientos lo lleva a una función clara.</p>; })()}</section>
        <section className="card p-5"><h2 className="titulo mb-4">Habilidades</h2><Habilidades e={p} b={b} /></section>
        <section className="card p-5"><h2 className="titulo mb-4">Debilidades y resistencias</h2><Debilidades e={p} b={b} /></section>
      </div>

      {megas.length > 0 && (
        <section id="megas" className="scroll-mt-24">
          <h2 className="titulo mb-4">{megas.length > 1 ? "Megaevoluciones" : "Megaevolución"}</h2>
          <div className="space-y-6">
            {megas.map((m) => (
              <article key={m.id} className="card grid gap-6 p-5 md:grid-cols-[12rem_1fr_1fr]">
                <MarcoImagen src={img.get(m.n)} n={m.n} className="w-full max-w-48" />
                <div>
                  <h3 className="font-display text-lg font-bold">{m.n}</h3>
                  <div className="my-2"><Tipos t={m.t} /></div>
                  <p className="mb-3 text-sm text-suave">Necesita {b.objetos[m.piedra]?.n ?? "su megapiedra"}.</p>
                  <Barras s={m.s} antes={p.s} />
                </div>
                <div className="space-y-5"><Habilidades e={m} b={b} />{m.nota && <p className="text-sm whitespace-pre-line">{m.nota}</p>}<Debilidades e={m} b={b} /></div>
              </article>
            ))}
          </div>
        </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card p-5"><h2 className="titulo mb-4">Quién lo complica</h2><Rivales lista={amenazas} vacio="Ningún rival habitual lo pone en peligro de un golpe." /></section>
        <section className="card p-5"><h2 className="titulo mb-4">A quién complica</h2><Rivales lista={presas} vacio="No amenaza a rivales habituales con daño directo." /></section>
      </div>
      <p className="-mt-4 text-xs text-suave">Comparación en dobles: quien ataca lleva 32 puntos en su mejor ataque y 32 en Velocidad; quien recibe, 32 en PS y 17 en cada defensa. Sin objetos. Es una referencia para comparar, no una probabilidad de ganar.</p>

      <section className="card p-5"><h2 className="titulo mb-4">Con quién combina</h2><Rivales lista={sinergias(p, b)} vacio="No encontramos una combinación clara con sus datos." /></section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card p-5"><h2 className="titulo mb-4">Objetos que le sirven</h2><Razones lista={objetosUtiles(p, b)} /><Link href="/champions/fichas?ver=objetos" className="mt-4 inline-block text-sm text-acento hover:underline">Ver todos los objetos</Link></section>
        <section className="card p-5"><h2 className="titulo mb-4">Naturalezas que le sirven</h2><Razones lista={naturalezasUtiles(p, b)} /><Link href="/champions/fichas?ver=naturalezas" className="mt-4 inline-block text-sm text-acento hover:underline">Ver todas las naturalezas</Link></section>
      </div>

      <section><h2 className="titulo mb-4">Movimientos que aprende ({p.m.length})</h2><TablaMovimientos lista={p.m.map((m) => ({ id: m, ...b.movimientos[m] }))} propios={p.t} /></section>
    </div>
  );
}
