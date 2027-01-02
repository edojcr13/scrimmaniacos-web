"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { crearEquipo } from "@/app/acciones";
import Avatar from "@/components/Avatar";
import BuscarJugador from "@/components/equipo/BuscarJugador";
import CamposRedes from "@/components/equipo/CamposRedes";
import ElegirImagen from "@/components/equipo/ElegirImagen";
import { LISTA_REDES_EQUIPO } from "@/lib/comunidad";
import { subirEscudo } from "@/lib/escudo";
import { JUEGOS, LISTA_JUEGOS, MAX_JUGADORES } from "@/lib/labels";
import type { Candidato, Juego } from "@/lib/types";

type Yo = { id: string; nombre: string; avatar: string | null };

function Fila({ puesto, persona, nota, onQuitar }: { puesto: string; persona: Pick<Candidato, "nombre" | "avatar">; nota: string; onQuitar?: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-borde bg-fondo px-3 py-2">
      <Avatar src={persona.avatar} nombre={persona.nombre} size={36} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{persona.nombre}</p>
        <p className="text-xs text-suave"><span className="text-acento">{puesto}</span>, {nota}</p>
      </div>
      {onQuitar && <button type="button" onClick={onQuitar} className="btn-peligro px-2 py-1 text-xs" aria-label={`Quitar a ${persona.nombre}`}>Quitar</button>}
    </div>
  );
}

export default function FormEquipo({ yo, inicial, ocupados }: { yo: Yo; inicial: Juego; /** Juegos en los que ya tengo equipo. */ ocupados: Juego[] }) {
  const router = useRouter();
  const [juego, setJuego] = useState<Juego>(inicial);
  const [sub, setSub] = useState<Candidato | null>(null);
  const [jugadores, setJugadores] = useState<Candidato[]>([]);
  const [imagen, setImagen] = useState<{ blob: Blob; url: string; ruta?: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const elegidos = [yo.id, ...(sub ? [sub.id] : []), ...jugadores.map((j) => j.id)];
  const yaTengo = ocupados.includes(juego);

  useEffect(() => () => { if (imagen) URL.revokeObjectURL(imagen.url); }, [imagen?.url]); // eslint-disable-line react-hooks/exhaustive-deps

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget), v = (k: string) => String(fd.get(k) ?? "");
    if (!imagen) { setError("Sube la imagen del equipo."); return; }
    setOcupado(true);
    setError(null);
    try {
      let ruta = imagen.ruta;
      if (!ruta) {
        const r = await subirEscudo(yo.id, imagen.blob);
        if ("error" in r) throw new Error(r.error);
        ruta = r.ruta;
        setImagen({ ...imagen, ruta });
      }
      const r = await crearEquipo({
        game: juego, name: v("name"), tag: v("tag"), description: v("description"), logo: ruta,
        redes: Object.fromEntries(LISTA_REDES_EQUIPO.map((x) => [x, v(`red_${x}`)])), sub: sub?.id ?? null, jugadores: jugadores.map((j) => j.id),
      });
      if (r.error) throw new Error(r.error);
      router.push(`/equipos/${r.id}?ok=${encodeURIComponent(elegidos.length > 1 ? "Equipo creado. Avisa a tus compañeros para que entren y confirmen." : "Equipo creado. Ya puedes agregar a tus compañeros.")}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear el equipo. Intenta de nuevo.");
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={enviar} data-juego={juego} className="card space-y-8 p-6">
      <div className="space-y-5">
        <div>
          <label className="label" htmlFor="game">Juego</label>
          <select id="game" className="input" value={juego} onChange={(e) => { setJuego(e.target.value as Juego); setSub(null); setJugadores([]); }}>
            {LISTA_JUEGOS.map((j) => <option key={j} value={j}>{JUEGOS[j].nombre}</option>)}
          </select>
          {yaTengo && <p role="alert" className="mt-2 text-sm text-red-300">Ya estás en un equipo de {JUEGOS[juego].corto}. Solo puedes estar en uno por juego.</p>}
        </div>
        <div>
          <p className="label">Imagen del equipo</p>
          <ElegirImagen texto={imagen ? "Cambiar imagen" : "Subir imagen"} ocupado={ocupado} onLista={(blob) => { setImagen({ blob, url: URL.createObjectURL(blob) }); setError(null); }} onError={setError}>
            {imagen
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={imagen.url} alt="Imagen elegida" className="size-20 rounded-lg object-cover" />
              : <span aria-hidden className="size-20 rounded-lg border-2 border-dashed border-borde" />}
          </ElegirImagen>
        </div>
        <div className="grid gap-5 sm:grid-cols-[1fr_8rem]">
          <div>
            <label className="label" htmlFor="name">Nombre del equipo</label>
            <input id="name" name="name" className="input" required minLength={3} maxLength={40} />
          </div>
          <div>
            <label className="label" htmlFor="tag">Tag</label>
            <input id="tag" name="tag" className="input uppercase" required pattern="[A-Za-z0-9]{2,5}" title="De 2 a 5 letras o números" placeholder="ej. SMX" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="description">Descripción (opcional)</label>
          <textarea id="description" name="description" className="input min-h-20" maxLength={300} placeholder="Horarios, país, qué buscan…" />
        </div>
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="font-semibold">Plantilla</h2>
          <p className="mt-1 text-sm text-suave">Todos deben estar registrados en la web. Cada uno confirmará que es parte del equipo. Puedes completar la lista después.</p>
        </div>
        <Fila puesto="Capitán" persona={yo} nota="eres tú" />
        {sub
          ? <Fila puesto="Subcapitán" persona={sub} nota="debe confirmar" onQuitar={() => setSub(null)} />
          : <BuscarJugador id="sub" juego={juego} etiqueta="Subcapitán" elegidos={elegidos} onElegir={setSub} />}
        {jugadores.map((j, i) => <Fila key={j.id} puesto={`Jugador ${i + 1}`} persona={j} nota="debe confirmar" onQuitar={() => setJugadores(jugadores.filter((x) => x.id !== j.id))} />)}
        {jugadores.length < MAX_JUGADORES && (
          <BuscarJugador key={`j${jugadores.length}`} id="jugador" juego={juego} etiqueta={`Jugador ${jugadores.length + 1} de ${MAX_JUGADORES}`} elegidos={elegidos} onElegir={(c) => setJugadores([...jugadores, c])} />
        )}
      </section>

      <CamposRedes />

      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button type="submit" disabled={ocupado || yaTengo} className="btn-primario w-full py-3">{ocupado ? "Creando…" : "Crear equipo"}</button>
    </form>
  );
}
