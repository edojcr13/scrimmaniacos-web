"use client";

import { useState } from "react";

export type Pregunta = { texto: string; /** Personaje del que trata la pregunta. */ sujeto?: string; opciones: string[]; correctas: string[]; explicacion: string };

/** Preguntas al azar con marcador. */
export default function Quiz({ titulo, intro, generar, icono }: { titulo: string; intro: string; generar: () => Pregunta; icono?: (n: string, size: number) => React.ReactNode }) {
  const [p, setP] = useState<Pregunta | null>(null);
  const [r, setR] = useState<string | null>(null);
  const [marca, setMarca] = useState({ ok: 0, n: 0 });

  const responder = (o: string) => {
    if (!p || r) return;
    setR(o);
    setMarca((m) => ({ ok: m.ok + (p.correctas.includes(o) ? 1 : 0), n: m.n + 1 }));
  };
  const siguiente = () => { setP(generar()); setR(null); };

  return (
    <section className="card p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="titulo">{titulo}</h2>
        {marca.n > 0 && <span className="text-sm text-suave">{marca.ok} de {marca.n} aciertos</span>}
      </div>
      {!p ? (
        <>
          <p className="mt-2 mb-4 text-sm text-suave">{intro}</p>
          <button className="btn-primario" onClick={siguiente}>Empezar</button>
        </>
      ) : (
        <>
          <p className="my-4 flex items-center gap-4 text-lg font-semibold">{p.sujeto && icono?.(p.sujeto, 64)}{p.texto}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {p.opciones.map((o) => (
              <button
                key={o} disabled={!!r} onClick={() => responder(o)}
                className={`flex min-h-14 flex-col items-center justify-center gap-2 rounded-lg p-3 border font-semibold ${!r ? "border-borde bg-white/5 hover:border-acento" : p.correctas.includes(o) ? "border-emerald-400 bg-emerald-400 text-black" : o === r ? "border-red-400 text-red-300" : "border-borde opacity-50"}`}
              >
                {icono?.(o, 56)}{o}
              </button>
            ))}
          </div>
          <div role="status" className="mt-4 min-h-6 text-sm">{r && <><strong>{p.correctas.includes(r) ? "Correcto." : "No era esa."}</strong> {p.explicacion}</>}</div>
          {r && <button className="btn-primario mt-3" onClick={siguiente}>Siguiente</button>}
        </>
      )}
    </section>
  );
}
