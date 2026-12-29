/** Espacio reservado para la imagen oficial. Siempre cuadrado; queda vacío hasta que la administración la suba. */
export default function MarcoImagen({ src, n, className = "" }: { src?: string; n: string; className?: string }) {
  return (
    <div role="img" aria-label={src ? n : `${n}, sin imagen todavía`} className={`aspect-square shrink-0 overflow-hidden rounded-xl border border-borde bg-fondo ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" loading="lazy" className="size-full object-contain" />}
    </div>
  );
}
