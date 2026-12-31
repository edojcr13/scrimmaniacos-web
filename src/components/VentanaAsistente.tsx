"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Respuesta } from "@/lib/bot";

type Mensaje = Respuesta & { mio?: true };
const SUGERIDAS = ["¿Hay torneos abiertos?", "¿Cómo busco una scrim?", "¿Cómo armo mi equipo?", "¿Quién le gana a Garchomp?"];

export default function VentanaAsistente({ nombre, saludo }: { nombre: string; saludo: string }) {
  const ruta = usePathname();
  const [abierto, setAbierto] = useState(false), [msgs, setMsgs] = useState<Mensaje[]>([]), [q, setQ] = useState(""), [espera, setEspera] = useState(false);
  const fin = useRef<HTMLDivElement>(null), campo = useRef<HTMLInputElement>(null), boton = useRef<HTMLButtonElement>(null);
  useEffect(() => { fin.current?.scrollIntoView({ block: "nearest" }); }, [msgs, espera]);
  useEffect(() => { if (abierto && window.matchMedia("(pointer: fine)").matches) campo.current?.focus(); }, [abierto]);
  const cerrar = () => { setAbierto(false); boton.current?.focus(); };

  async function preguntar(texto: string) {
    const t = texto.trim();
    if (!t || espera) return;
    setMsgs((m) => [...m, { t, mio: true }]);
    setQ("");
    setEspera(true);
    let r: Respuesta;
    try {
      const x = await fetch("/api/bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: t, ruta, previos: msgs.slice(-6).map(({ t, mio }) => ({ t, mio: !!mio })) }) });
      if (!x.ok) throw new Error();
      r = await x.json();
    } catch {
      r = { t: "No pude responder ahora. Revisa tu conexión e inténtalo de nuevo." };
    }
    setMsgs((m) => [...m, r]);
    setEspera(false);
  }

  return (
    <>
      {abierto && (
        <section role="dialog" aria-label={`Chat con ${nombre}`} onKeyDown={(e) => { if (e.key === "Escape") cerrar(); }} className="fixed inset-x-3 bottom-20 z-30 flex h-[min(32rem,calc(100dvh-7rem))] flex-col overflow-hidden rounded-2xl border border-borde bg-panel shadow-2xl sm:right-5 sm:left-auto sm:w-96">
          <header className="flex items-center gap-3 border-b border-borde px-4 py-3">
            <Image src="/manny-cara.webp" alt="" width={40} height={40} unoptimized className="size-10 rounded-full" />
            <div className="min-w-0 flex-1"><h2 className="font-semibold">{nombre}</h2><p className="text-xs text-suave">Asistente con IA. Puede equivocarse.</p></div>
            <button type="button" onClick={cerrar} className="btn-secundario px-3 py-1.5 text-xs">Cerrar</button>
          </header>
          <div role="log" className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            {!msgs.length && <Image src="/manny.webp" alt={`${nombre}, el robot de Scrim Maniacos`} width={560} height={560} unoptimized className="mx-auto size-40 rounded-2xl" />}
            <p className="w-fit max-w-[85%] rounded-xl bg-white/5 px-3 py-2">{saludo}</p>
            {msgs.map((m, i) => (
              <div key={i} className={`w-fit max-w-[85%] rounded-xl px-3 py-2 wrap-anywhere ${m.mio ? "ml-auto bg-acento text-black" : "bg-white/5"}`}>
                <p className="whitespace-pre-line">{m.t}</p>
                {m.enlaces && <ul className="mt-2 space-y-1">{m.enlaces.map((e) => <li key={e.u}>{e.u.startsWith("/") ? <Link href={e.u} className="font-semibold text-acento hover:underline">{e.t}</Link> : <a href={e.u} target="_blank" rel="noreferrer" className="font-semibold text-acento hover:underline">{e.t}</a>}</li>)}</ul>}
              </div>
            ))}
            {espera && <p className="text-suave">Pensando…</p>}
            {!msgs.length && <div className="flex flex-wrap gap-2 pt-1">{SUGERIDAS.map((s) => <button key={s} type="button" onClick={() => preguntar(s)} className="rounded-lg border border-borde px-3 py-1.5 text-left hover:border-acento">{s}</button>)}</div>}
            <div ref={fin} />
          </div>
          <form className="flex gap-2 border-t border-borde p-3" onSubmit={(e) => { e.preventDefault(); preguntar(q); }}>
            <input ref={campo} className="input" maxLength={300} placeholder="Escribe tu duda" aria-label="Tu duda" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn-primario" disabled={espera || !q.trim()}>Enviar</button>
          </form>
        </section>
      )}
      <button ref={boton} type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)} className="fixed right-4 bottom-4 z-30 inline-flex items-center gap-2 rounded-full bg-acento py-1 pr-4 pl-1 text-sm font-bold text-black shadow-xl hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:right-5">
        <Image src="/manny-cara.webp" alt="" width={44} height={44} unoptimized className="size-11 rounded-full" />{abierto ? "Cerrar" : nombre}
      </button>
    </>
  );
}
