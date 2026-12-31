"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { guardarComunidad } from "@/app/acciones";
import { LISTA_REDES, MAX_CANALES, MAX_PROPIAS, REDES, urlDiscord, type Config } from "@/lib/comunidad";

function Bloque({ titulo, ayuda, clave, valor, children }: { titulo: string; ayuda: React.ReactNode; clave: keyof Config; valor: object; children: React.ReactNode }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false), [msg, setMsg] = useState<{ t: string; mal?: boolean } | null>(null);
  async function guardar() {
    setOcupado(true);
    setMsg(null);
    try {
      const r = await guardarComunidad(clave, valor);
      setMsg(r.error ? { t: r.error, mal: true } : { t: r.aviso ?? "Guardado." });
      if (!r.error) router.refresh();
    } catch {
      setMsg({ t: "No se pudo guardar. Inténtalo de nuevo.", mal: true });
    } finally {
      setOcupado(false);
    }
  }
  return (
    <form className="card space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
      <div><h2 className="font-semibold">{titulo}</h2><div className="mt-1 text-sm text-suave">{ayuda}</div></div>
      {children}
      <div className="flex flex-wrap items-center gap-4"><button className="btn-primario" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button><p role="status" className={`text-sm ${msg?.mal ? "text-red-300" : "text-emerald-300"}`}>{msg?.t}</p></div>
    </form>
  );
}

export default function PanelComunidad({ config, esDueno }: { config: Config; esDueno: boolean }) {
  const [discord, setDiscord] = useState(config.discord ? urlDiscord(config.discord.codigo) : "");
  const [redes, setRedes] = useState(config.redes);
  const [canales, setCanales] = useState(config.twitch.canales.length ? config.twitch.canales : [{ canal: "", nota: "" }]);
  const [bot, setBot] = useState(config.bot);
  const canal = (i: number, x: object) => setCanales(canales.map((c, k) => (k === i ? { ...c, ...x } : c)));
  const propia = (i: number, x: object) => setBot({ ...bot, propias: bot.propias.map((c, k) => (k === i ? { ...c, ...x } : c)) });

  return (
    <div className="space-y-6">
      {esDueno && (
        <Bloque clave="discord" titulo="Discord oficial" valor={{ codigo: discord }} ayuda="En tu servidor: Invitar gente, Editar enlace de invitación, elige que no caduque y sin límite de usos. Déjalo vacío para quitarlo de la web.">
          <div><label className="label" htmlFor="discord">Enlace de invitación</label><input id="discord" className="input" placeholder="https://discord.gg/tucodigo" value={discord} onChange={(e) => setDiscord(e.target.value)} /></div>
          <p className="text-sm text-suave">Opcional: activa el widget en Ajustes del servidor, Interacción, para mostrar también cuánta gente hay en los canales de voz.</p>
        </Bloque>
      )}
      {esDueno && (
        <Bloque clave="redes" titulo="Redes sociales" valor={redes} ayuda="Salen en la portada y al pie de todas las páginas. Deja vacía la que no uses.">
          <div className="grid gap-4 sm:grid-cols-2">
            {LISTA_REDES.map((r) => <div key={r}><label className="label" htmlFor={`r-${r}`}>{REDES[r].nombre}</label><input id={`r-${r}`} className="input" placeholder={`https://www.${REDES[r].sitios[0]}/…`} value={redes[r] ?? ""} onChange={(e) => setRedes({ ...redes, [r]: e.target.value })} /></div>)}
          </div>
        </Bloque>
      )}
      <Bloque clave="twitch" titulo="Canales de Twitch" valor={{ canales: canales.filter((c) => c.canal.trim()) }} ayuda="Los casters que transmiten torneos y scrims. La web detecta sola cuándo están en vivo.">
        <ul className="space-y-3">
          {canales.map((c, i) => (
            <li key={i} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div><label className="label" htmlFor={`c${i}`}>Canal</label><input id={`c${i}`} className="input" placeholder="twitch.tv/canal" value={c.canal} onChange={(e) => canal(i, { canal: e.target.value })} /></div>
              <div><label className="label" htmlFor={`n${i}`}>Qué transmite, opcional</label><input id={`n${i}`} className="input" maxLength={60} placeholder="Final de Champions" value={c.nota} onChange={(e) => canal(i, { nota: e.target.value })} /></div>
              <button type="button" className="btn-secundario" onClick={() => setCanales(canales.filter((_, k) => k !== i))}>Quitar</button>
            </li>
          ))}
        </ul>
        {canales.length < MAX_CANALES && <button type="button" className="text-sm font-semibold text-acento hover:underline" onClick={() => setCanales([...canales, { canal: "", nota: "" }])}>Agregar canal</button>}
      </Bloque>
      {esDueno && (
        <Bloque clave="bot" titulo="MANNY, el asistente" valor={bot} ayuda="Responde con IA usando los datos de la web: torneos, scrims, héroes, Pokémon y cómo usar la página. Agrega aquí lo que solo tú sabes, como horarios, premios o reglas: lo tomará como la respuesta oficial.">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5 accent-acento" checked={bot.activo} onChange={(e) => setBot({ ...bot, activo: e.target.checked })} />Mostrarlo en la web</label>
          <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
            <div><label className="label" htmlFor="bn">Nombre</label><input id="bn" className="input" maxLength={24} value={bot.nombre} onChange={(e) => setBot({ ...bot, nombre: e.target.value })} /></div>
            <div><label className="label" htmlFor="bs">Saludo</label><input id="bs" className="input" maxLength={200} value={bot.saludo} onChange={(e) => setBot({ ...bot, saludo: e.target.value })} /></div>
          </div>
          <ul className="space-y-4">
            {bot.propias.map((x, i) => (
              <li key={i} className="space-y-2 rounded-lg border border-borde p-3">
                <input className="input" maxLength={150} aria-label={`Pregunta ${i + 1}`} placeholder="Pregunta: ¿A qué hora son los torneos?" value={x.p} onChange={(e) => propia(i, { p: e.target.value })} />
                <textarea className="input min-h-20" maxLength={600} aria-label={`Respuesta ${i + 1}`} placeholder="Respuesta" value={x.r} onChange={(e) => propia(i, { r: e.target.value })} />
                <button type="button" className="text-xs text-suave hover:text-red-300" onClick={() => setBot({ ...bot, propias: bot.propias.filter((_, k) => k !== i) })}>Quitar</button>
              </li>
            ))}
          </ul>
          {bot.propias.length < MAX_PROPIAS && <button type="button" className="text-sm font-semibold text-acento hover:underline" onClick={() => setBot({ ...bot, propias: [...bot.propias, { p: "", r: "" }] })}>Agregar pregunta y respuesta</button>}
        </Bloque>
      )}
    </div>
  );
}
