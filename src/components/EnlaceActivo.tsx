"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Enlace que se marca como actual según la ruta (o a la fuerza, con `activo`). */
export default function EnlaceActivo({
  href, exacto, activo, children, className = "",
}: {
  href: string; exacto?: boolean; activo?: boolean; children: React.ReactNode; className?: string;
}) {
  const ruta = usePathname();
  const actual = activo ?? (exacto ? ruta === href : ruta === href || ruta.startsWith(`${href}/`));
  return (
    <Link href={href} aria-current={actual ? "page" : undefined} className={className}>
      {children}
    </Link>
  );
}
