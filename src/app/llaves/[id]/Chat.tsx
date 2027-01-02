"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { enviarMensaje } from "@/app/acciones";
import { createClient } from "@/lib/supabase/client";

type Mensaje = { id: number; user_id: string | null; body: string; kind: "mensaje" | "ayuda"; created_at: string; autor: { display_name: string; is_admin: boolean } | null };
type Props = { llave: string; yo: string; escribe: boolean; esAdmin: boolean; /** Puede llamar a la administración. */ ayuda: boolean; /** Última actualización de la llave que ya se ve en pantalla. */ version: string };

const hora = (iso: string) => new Date(iso).toLocaleString("es-419", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Chat de la llave. Mientras la página está a la vista se actualiza solo, igual que el marcador. */
export default function Chat({ llave, yo, escribe, esAdmin, ayuda, version }: Props) {
  const router = useRouter();
  const [lista, setLista] = useState<Mensaje[] | null>(null);
  const [texto, setTexto] = useState("");
  const [llamando, setLlamando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const caja = useRef<HTMLDivElement>(null), ultimo = useRef(0), visto = useRef(version);
  useEffect(() => { visto.current = version; }, [version]);

  const leer = useCallback(async () => {
    const supabase = createClient();
    const [{ data, error: fallo }, { data: m }] = await Promise.all([
      supabase.from("match_messages").select("id, user_id, body, kind, created_at, autor:profiles(display_name, is_admin)").eq("match_id", llave).order("id", { ascending: false }).limit(200),
      supabase.from("matches").select("updated_at").eq("id", llave).maybeSingle(),
    ]);
    if (!fallo) setLista(((data ?? []) as unknown as Mensaje[]).reverse());
    if (m && m.updated_at !== visto.current) { visto.current = m.updated_at; router.refresh(); }
  }, [llave, router]);

  useEffect(() => {
    leer();
    const reloj = setInterval(() => { if (!document.hidden) leer(); }, 6000);
    const volver = () => { if (!document.hidden) leer(); };
    document.addEventListener("visibilitychange", volver);
    return () => { clearInterval(reloj); document.removeEventListener("visibilitychange", volver); };
  }, [leer]);

  // Baja solo cuando llega un mensaje nuevo, para no mover a quien lee los anteriores.
  useEffect(() => {
    const id = lista?.at(-1)?.id ?? 0;
    if (id > ultimo.current) { ultimo.current = id; caja.current?.scrollTo({ top: caja.current.scrollHeight }); }
  }, [lista]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim() && !llamando) return;
    setOcupado(true);
    setError(null);
    const r = await enviarMensaje(llave, texto, llamando).catch(() => ({ error: "No se pudo enviar. Revisa tu conexión." }));
    setOcupado(false);
    if (r.error) return setError(r.error);
    setTexto("");
    setLlamando(false);
    leer();
  }

  async function borrar(id: number) {
    if (!window.confirm("¿Borrar este mensaje?")) return;
    await createClient().from("match_messages").delete().eq("id", id);
    leer();
  }

  return (
    <aside className="card flex flex-col lg:sticky lg:top-24" aria-label="Chat de la llave">
      <div className="border-b border-borde p-4">
        <h2 className="font-semibold">Chat con el rival</h2>
        <p className="mt-1 text-sm text-suave">Coordinen aquí la hora, la sala y el código. Lo ven los dos equipos y la administración.</p>
      </div>
      <div ref={caja} role="log" aria-live="polite" tabIndex={0} aria-label="Mensajes" className="h-80 space-y-3 overflow-y-auto p-4 text-sm">
        {lista === null ? <p className="text-suave">Cargando…</p> : !lista.length ? <p className="text-suave">Todavía no hay mensajes.{escribe && " Escribe el primero."}</p> : lista.map((m) => (
          <div key={m.id} className={`max-w-[85%] rounded-xl px-3 py-2 ${m.kind === "ayuda" ? "border border-red-400/50 bg-red-500/10" : m.user_id === yo ? "ml-auto bg-acento/15" : "bg-fondo"} ${m.user_id === yo ? "ml-auto" : ""}`}>
            <p className="text-xs text-suave">
              <span className="font-semibold text-texto">{m.autor?.display_name ?? "Jugador"}</span>{m.autor?.is_admin && <span className="text-violet-300"> (administración)</span>}, {hora(m.created_at)}
              {esAdmin && <button type="button" onClick={() => borrar(m.id)} className="ml-2 underline hover:text-texto">Borrar</button>}
            </p>
            {m.kind === "ayuda" && <p className="mt-1 font-semibold text-red-300">Llamó a la administración</p>}
            <p className="mt-1 whitespace-pre-line wrap-anywhere">{m.body}</p>
          </div>
        ))}
      </div>
      {escribe ? (
        <form onSubmit={enviar} className="space-y-3 border-t border-borde p-4">
          {llamando && <p className="text-sm text-red-300">Cuéntale a la administración qué pasó. Recibirá un aviso.</p>}
          <label className="sr-only" htmlFor="mensaje">Mensaje</label>
          <textarea
            id="mensaje" className="input min-h-16" maxLength={500} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={llamando ? "Ej. el rival no se presenta" : "Escribe un mensaje"}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
          />
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={ocupado || (!texto.trim() && !llamando)} className={llamando ? "btn-peligro" : "btn-primario"}>{ocupado ? "Enviando…" : llamando ? "Llamar a la administración" : "Enviar"}</button>
            {llamando ? <button type="button" onClick={() => setLlamando(false)} className="btn text-suave hover:text-texto">Cancelar</button>
              : ayuda && <button type="button" onClick={() => setLlamando(true)} className="btn-secundario">Llamar a un administrador</button>}
          </div>
        </form>
      ) : <p className="border-t border-borde p-4 text-sm text-suave">Aquí escriben el capitán, el subcapitán y la administración.</p>}
    </aside>
  );
}
