import { LISTA_REDES_EQUIPO, REDES_EQUIPO } from "@/lib/comunidad";

/** Redes del equipo. Ninguna es obligatoria. */
export default function CamposRedes({ valores = {} }: { valores?: Record<string, string> }) {
  return (
    <fieldset>
      <legend className="font-semibold">Redes del equipo (opcional)</legend>
      <p className="mt-1 mb-4 text-sm text-suave">Pega el enlace o escribe el usuario. Deja en blanco las que no tengan.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {LISTA_REDES_EQUIPO.map((r) => (
          <div key={r}>
            <label className="label" htmlFor={`red_${r}`}>{REDES_EQUIPO[r].nombre}</label>
            <input id={`red_${r}`} name={`red_${r}`} className="input" defaultValue={valores[r] ?? ""} maxLength={200} placeholder={r === "discord" ? "discord.gg/…" : "@usuario"} />
          </div>
        ))}
      </div>
    </fieldset>
  );
}
