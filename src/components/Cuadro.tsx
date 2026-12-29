import { esVideo, urlMedio, type Medio as Fila } from "@/lib/cuadros";
import Medio from "./Medio";

/** Muestra lo guardado para un cuadro, o el diseño original si no hay nada. */
export default function Cuadro({ medio, className, children }: { medio?: Fila; className?: string; children: React.ReactNode }) {
  if (!medio) return children;
  return (
    <Medio
      src={urlMedio(medio.path)}
      poster={medio.poster && urlMedio(medio.poster)}
      video={esVideo(medio.path)}
      contain={medio.contain}
      x={medio.pos_x}
      y={medio.pos_y}
      className={className}
    />
  );
}
