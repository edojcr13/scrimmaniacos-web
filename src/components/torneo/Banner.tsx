import Medio from "@/components/Medio";
import { esVideo } from "@/lib/cuadros";
import { urlTorneo } from "@/lib/torneos";
import type { Tournament } from "@/lib/types";

/** Banner promocional. Si el torneo no tiene, no aparece. */
export default function Banner({ t, className = "" }: { t: Pick<Tournament, "banner_path" | "banner_poster">; className?: string }) {
  if (!t.banner_path) return null;
  return (
    <div className={`aspect-[8/3] overflow-hidden bg-black ${className}`}>
      <Medio src={urlTorneo(t.banner_path)} poster={t.banner_poster && urlTorneo(t.banner_poster)} video={esVideo(t.banner_path)} />
    </div>
  );
}
