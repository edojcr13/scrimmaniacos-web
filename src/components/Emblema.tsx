import type { Juego } from "@/lib/types";

/** Dibujos propios y abstractos: no usan arte ni logos oficiales de los juegos. */
export default function Emblema({ juego, className }: { juego: Juego; className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} fill="none" stroke="currentColor" strokeWidth="10" aria-hidden>
      {juego === "champions" && (
        <>
          <path d="M40 60 L180 200 L40 340" strokeWidth="26" />
          <path d="M360 60 L220 200 L360 340" strokeWidth="26" />
          <path d="M0 110 L90 200 L0 290M400 110 L310 200 L400 290" />
        </>
      )}
      {juego === "hok" && (
        <>
          <path d="M40 300 L40 120 L130 210 L200 60 L270 210 L360 120 L360 300 Z" strokeWidth="26" strokeLinejoin="miter" />
          <path d="M40 350 H360" strokeWidth="18" />
          <path d="M200 160 L235 235 L200 270 L165 235 Z" fill="currentColor" stroke="none" />
        </>
      )}
      {juego === "mlbb" && (
        <>
          <path d="M200 35 L350 90 V210 C350 295 285 345 200 375 C115 345 50 295 50 210 V90 Z" strokeWidth="26" />
          <path d="M228 105 L130 222 H188 L168 312 L270 182 H212 Z" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  );
}
