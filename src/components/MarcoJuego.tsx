import { JUEGOS, SECCIONES, type Seccion } from "@/lib/labels";
import type { Juego } from "@/lib/types";
import EnlaceActivo from "./EnlaceActivo";

const pestana =
  "shrink-0 border-b-4 border-transparent py-3 text-sm font-semibold text-suave hover:text-texto aria-[current=page]:border-acento aria-[current=page]:text-texto";

/** Tiñe la página con el color del juego y muestra su menú de secciones. */
export default function MarcoJuego({ juego, activo, children }: { juego: Juego; activo?: Seccion; children: React.ReactNode }) {
  return (
    <div data-juego={juego}>
      <nav aria-label={JUEGOS[juego].nombre} className="-mt-8 mb-8 flex gap-6 overflow-x-auto border-b border-borde">
        <EnlaceActivo href={`/${juego}`} exacto className={`${pestana} text-acento`}>{JUEGOS[juego].corto}</EnlaceActivo>
        {SECCIONES.filter((s) => !("solo" in s) || s.solo === juego).map((s) => (
          <EnlaceActivo key={s.ruta} href={`/${juego}/${s.ruta}`} activo={activo ? activo === s.ruta : undefined} className={pestana}>
            {s.texto}
          </EnlaceActivo>
        ))}
      </nav>
      {children}
    </div>
  );
}
