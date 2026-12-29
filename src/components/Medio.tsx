"use client";

import { useEffect, useRef } from "react";

type Props = { src: string; poster?: string | null; video: boolean; contain?: boolean; x?: number; y?: number; className?: string };

/** Imagen, GIF o video decorativo que llena su cuadro. Si la persona pidió menos movimiento, queda quieto. */
export default function Medio({ src, poster, video, contain = false, x = 50, y = 50, className = "" }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const clase = `h-full w-full ${contain ? "object-contain" : "object-cover"} ${className}`;
  const style = { objectPosition: `${x}% ${y}%` };

  // El video solo se descarga y corre mientras está a la vista.
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.muted = true;
    const ojo = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) el.play().catch(() => {});
      else el.pause();
    });
    ojo.observe(el);
    return () => ojo.disconnect();
  }, [src]);

  if (video) {
    return <video ref={ref} src={src} poster={poster ?? undefined} muted loop playsInline preload={poster ? "none" : "metadata"} aria-hidden tabIndex={-1} className={clase} style={style} />;
  }
  return (
    <picture className="contents">
      {poster && <source media="(prefers-reduced-motion: reduce)" srcSet={poster} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className={clase} style={style} />
    </picture>
  );
}
