"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { guardarTorneo, type DatosTorneo } from "@/app/acciones";
import { ACEPTA_TODO, preparar, type Listo } from "@/app/admin/apariencia/preparar";
import DateTimeInput from "@/components/DateTimeInput";
import Medio from "@/components/Medio";
import { MAX_MB, MAX_SEGUNDOS, esVideo, type Especificacion } from "@/lib/cuadros";
import { JUEGOS, LISTA_JUEGOS } from "@/lib/labels";
import { createClient } from "@/lib/supabase/client";
import { BUCKET_TORNEOS, FORMATOS, LISTA_FORMATOS, MINIMO_EQUIPO, urlTorneo } from "@/lib/torneos";
import type { Formato, Juego, Tournament } from "@/lib/types";

const CUADRO = { ancho: 1600, alto: 600, animado: true } as Especificacion;
const modoDe = (j: Juego) => (JUEGOS[j].porEquipos ? "equipos" : "individual");

/** Crea un torneo (sin `t`) o edita uno. */
export default function FormTorneo({ t, juego: inicial }: { t?: Tournament; juego: Juego }) {
  const router = useRouter();
  const [juego, setJuego] = useState<Juego>(t?.game ?? inicial);
  const [modo, setModo] = useState<string>(t?.mode ?? modoDe(inicial));
  const [formato, setFormato] = useState<Formato>(t?.format ?? "simple");
  const [capitanes, setCapitanes] = useState(t?.captains_manage ?? true);
  const [banner, setBanner] = useState<{ path: string | null; poster: string | null }>({ path: t?.banner_path ?? null, poster: t?.banner_poster ?? null });
  const [nuevo, setNuevo] = useState<(Listo & { url: string }) | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fijo = !!t && t.status !== "inscripciones" && t.status !== "borrador";

  useEffect(() => () => { if (nuevo) URL.revokeObjectURL(nuevo.url); }, [nuevo]);

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setError(null);
    setOcupado("Preparando…");
    try {
      const listo = await preparar(archivo, CUADRO);
      setNuevo({ ...listo, url: URL.createObjectURL(listo.archivo) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo abrir el archivo.");
    }
    setOcupado(null);
  }

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter), v = (k: string) => String(fd.get(k) ?? ""), n = (k: string) => Number.parseInt(v(k), 10) || null;
    setError(null);
    setOcupado("Guardando…");
    const archivos = createClient().storage.from(BUCKET_TORNEOS), subidos: string[] = [];
    try {
      let b = banner;
      if (nuevo) {
        const marca = Date.now();
        const subir = async (blob: Blob, ruta: string) => {
          const { error: fallo } = await archivos.upload(ruta, blob, { contentType: blob.type, cacheControl: "31536000" });
          if (fallo) throw new Error("No se pudo subir el banner. Revisa tu conexión e intenta de nuevo.");
          subidos.push(ruta);
          return ruta;
        };
        b = { path: await subir(nuevo.archivo, `banner/${marca}.${nuevo.ext}`), poster: nuevo.poster ? await subir(nuevo.poster, `banner/${marca}-quieta.${nuevo.posterExt}`) : null };
      }
      const datos: DatosTorneo = {
        id: t?.id, name: v("name"), game: juego, mode: modo, format: formato, best_of: n("best_of") ?? t?.best_of ?? 3, max_participants: n("max_participants") ?? t?.max_participants ?? 16,
        starts_at: v("starts_at"), swiss_rounds: n("swiss_rounds"), groups: n("groups"), qualify: n("qualify"), captains_manage: capitanes, require_proof: capitanes ? fd.get("require_proof") === "on" : t?.require_proof ?? true,
        confirm_minutes: capitanes ? Number.parseInt(v("confirm_minutes"), 10) : t?.confirm_minutes ?? 30, description: v("description"), rules: v("rules"), banner_path: b.path, banner_poster: b.poster, borrador: v("como") === "borrador",
      };
      const r = await guardarTorneo(datos);
      if (r.error) throw new Error(r.error);
      router.push(`/torneos/${r.id}?ok=${encodeURIComponent(t ? "Torneo actualizado." : datos.borrador ? "Borrador guardado. Solo la administración lo ve." : "Torneo creado con inscripciones abiertas.")}`);
      router.refresh();
    } catch (err) {
      if (subidos.length) await archivos.remove(subidos);
      setError(err instanceof Error ? err.message : "No se pudo guardar. Intenta de nuevo.");
      setOcupado(null);
    }
  }

  const vista = nuevo ? { src: nuevo.url, poster: null, video: nuevo.archivo.type.startsWith("video/") } : banner.path ? { src: urlTorneo(banner.path), poster: banner.poster && urlTorneo(banner.poster), video: esVideo(banner.path) } : null;

  return (
    <form onSubmit={enviar} data-juego={juego} className="card space-y-10 p-6">
      <section className="space-y-5">
        <h2 className="text-lg font-semibold">Presentación</h2>
        <div>
          <label className="label" htmlFor="name">Nombre del torneo</label>
          <input id="name" name="name" className="input" required minLength={3} maxLength={80} placeholder="Copa Maníacos #1" defaultValue={t?.name} />
        </div>
        <div>
          <p className="label">Banner (opcional)</p>
          <p className="mb-3 text-sm text-suave">Imagen, GIF o video corto. Mejor de 1600 × 600 px. GIF y video: hasta {MAX_MB} MB, y el video hasta {MAX_SEGUNDOS} segundos.</p>
          {vista && <div className="mb-3 aspect-[8/3] overflow-hidden rounded-xl border border-borde bg-black"><Medio {...vista} /></div>}
          <div className="flex flex-wrap gap-3">
            <input id="banner" type="file" accept={ACEPTA_TODO} onChange={elegir} disabled={!!ocupado} className="peer sr-only" />
            <label htmlFor="banner" className="btn-secundario cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-acento">{vista ? "Cambiar banner" : "Subir banner"}</label>
            {vista && <button type="button" disabled={!!ocupado} onClick={() => { setNuevo(null); setBanner({ path: null, poster: null }); }} className="btn text-suave hover:text-texto">Quitar</button>}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="description">Descripción y premios</label>
          <textarea id="description" name="description" className="input min-h-20" defaultValue={t?.description ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor="rules">Reglas</label>
          <textarea id="rules" name="rules" className="input min-h-40" placeholder="Formato de sala, baneos, puntualidad, qué pasa si un equipo no llega…" defaultValue={t?.rules ?? ""} />
        </div>
        <div className="sm:max-w-xs"><p className="label">Inicio (tu hora local)</p><DateTimeInput name="starts_at" defaultValue={t?.starts_at ?? undefined} /></div>
      </section>

      <section className="space-y-5">
        <h2 className="text-lg font-semibold">Modalidad</h2>
        {fijo && <p className="text-sm text-suave">El sorteo ya se hizo, por eso la modalidad, los cupos y las rondas por llave quedan fijos.</p>}
        {!t && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="game">Juego</label>
              <select id="game" className="input" value={juego} onChange={(e) => { const j = e.target.value as Juego; setJuego(j); setModo(modoDe(j)); }}>
                {LISTA_JUEGOS.map((j) => <option key={j} value={j}>{JUEGOS[j].nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="mode">Participan</label>
              <select id="mode" className="input" value={modo} onChange={(e) => setModo(e.target.value)}><option value="equipos">Equipos</option><option value="individual">Jugadores individuales</option></select>
            </div>
          </div>
        )}
        <fieldset disabled={fijo} className="space-y-5 disabled:opacity-60">
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Modalidad del torneo">
            {LISTA_FORMATOS.map((f) => (
              <label key={f} className={`cursor-pointer rounded-xl border p-4 has-focus-visible:outline-2 has-focus-visible:outline-acento ${formato === f ? "border-acento bg-acento/10" : "border-borde hover:border-acento/60"}`}>
                <span className="flex items-center gap-2 font-semibold"><input type="radio" name="format" value={f} checked={formato === f} onChange={() => setFormato(f)} className="accent-acento" /> {FORMATOS[f].nombre}</span>
                <span className="mt-1 block text-sm text-suave">{FORMATOS[f].texto}</span>
              </label>
            ))}
          </div>
          {formato === "suizo" && (
            <div className="sm:max-w-xs">
              <label className="label" htmlFor="swiss_rounds">Rondas que juegan todos</label>
              <select id="swiss_rounds" name="swiss_rounds" className="input" defaultValue={t?.swiss_rounds ?? ""}>
                <option value="">Automático, según los inscritos</option>
                {[2, 3, 4, 5, 6, 7, 8].map((x) => <option key={x} value={x}>{x} rondas</option>)}
              </select>
            </div>
          )}
          {formato === "grupos" && (
            <div className="grid gap-5 sm:grid-cols-2">
              <div><label className="label" htmlFor="groups">Cantidad de grupos</label><select id="groups" name="groups" className="input" defaultValue={t?.groups ?? 2}>{[2, 3, 4, 5, 6, 8, 12, 16].map((x) => <option key={x}>{x}</option>)}</select></div>
              <div><label className="label" htmlFor="qualify">Pasan de cada grupo</label><select id="qualify" name="qualify" className="input" defaultValue={t?.qualify ?? 2}>{[1, 2, 3, 4].map((x) => <option key={x}>{x}</option>)}</select></div>
            </div>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="best_of">Cada llave se juega a</label>
              <select id="best_of" name="best_of" className="input" defaultValue={t?.best_of ?? 3}>
                {[1, 3, 5, 7].map((x) => <option key={x} value={x}>{x === 1 ? "BO1, una sola ronda" : `BO${x}, gana quien llegue a ${(x + 1) / 2}`}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="max_participants">Cupos</label>
              <input id="max_participants" name="max_participants" type="number" min={2} max={128} required defaultValue={t?.max_participants ?? 16} className="input" />
            </div>
          </div>
        </fieldset>
        {modo === "equipos" && juego !== "champions" && <p className="text-sm text-suave">Los equipos incompletos pueden preinscribirse. Su inscripción se formaliza sola al llegar a {MINIMO_EQUIPO} jugadores confirmados, y solo entonces ocupan un cupo.</p>}
      </section>

      <section className="space-y-5">
        <h2 className="text-lg font-semibold">Quién pone los resultados</h2>
        <label className="flex items-start gap-3">
          <input type="checkbox" checked={capitanes} onChange={(e) => setCapitanes(e.target.checked)} className="mt-1 size-4 shrink-0 accent-acento" />
          <span><span className="font-semibold">Los capitanes gestionan sus llaves</span><span className="mt-1 block text-sm text-suave">Ellos ponen el resultado de cada ronda y el rival confirma. La administración siempre puede intervenir. Si lo desmarcas, solo la administración pone resultados.</span></span>
        </label>
        {capitanes && (
          <>
            <label className="flex items-start gap-3">
              <input type="checkbox" name="require_proof" defaultChecked={t?.require_proof ?? true} className="mt-1 size-4 shrink-0 accent-acento" />
              <span><span className="font-semibold">Pedir captura en cada ronda</span><span className="mt-1 block text-sm text-suave">Sin la captura del resultado no podrán guardar la ronda.</span></span>
            </label>
            <div className="sm:max-w-sm">
              <label className="label" htmlFor="confirm_minutes">Tiempo del rival para confirmar</label>
              <select id="confirm_minutes" name="confirm_minutes" className="input" defaultValue={t?.confirm_minutes ?? 30}>
                <option value={15}>15 minutos</option><option value={30}>30 minutos</option><option value={60}>1 hora</option><option value={180}>3 horas</option><option value={720}>12 horas</option><option value={1440}>24 horas</option><option value={0}>Sin límite</option>
              </select>
              <p className="mt-2 text-sm text-suave">Si no responde a tiempo, el resultado queda confirmado solo.</p>
            </div>
          </>
        )}
      </section>

      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" name="como" value="abrir" disabled={!!ocupado} className="btn-primario py-3">{ocupado ?? (t ? "Guardar cambios" : "Crear y abrir inscripciones")}</button>
        {!t && <button type="submit" name="como" value="borrador" disabled={!!ocupado} className="btn-secundario py-3">Guardar como borrador</button>}
      </div>
    </form>
  );
}
