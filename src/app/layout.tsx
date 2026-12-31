import type { Metadata } from "next";
import { Inter, Orbitron, Rajdhani } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import Asistente from "@/components/Asistente";
import { EnlaceDiscord } from "@/components/Discord";
import { EnlacesRedes } from "@/components/Redes";
import Nav from "@/components/Nav";
import Flash from "@/components/Flash";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const orbitron = Orbitron({ variable: "--font-orbitron", subsets: ["latin"], weight: ["700", "900"] });
const rajdhani = Rajdhani({ variable: "--font-rajdhani", subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = {
  title: { default: "Scrim Maniacos", template: "%s · Scrim Maniacos" },
  description: "Torneos, scrims, equipos y ranking de Pokémon Champions, Honor of Kings y Mobile Legends para Latinoamérica.",
  metadataBase: new URL("https://www.scrimmaniacos.com"),
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body className={`${inter.variable} ${orbitron.variable} ${rajdhani.variable} min-h-screen font-sans antialiased`}>
        <Nav />
        <Suspense>
          <Flash />
        </Suspense>
        <main className="mx-auto w-full max-w-6xl px-4 py-8">{children}</main>
        <footer className="border-t border-borde px-4 pt-6 pb-24 text-center text-xs text-suave">
          <p className="mb-2 text-sm text-texto">© {new Date().getFullYear()} Scrim Maniacos, <span className="text-acento">batalla por la gloria</span></p>
          Scrim Maniacos es un sitio de fans de Latinoamérica, sin afiliación con los creadores de Pokémon Champions,
          Honor of Kings ni Mobile Legends: Bang Bang.
          <p className="mt-2"><EnlaceDiscord /><EnlacesRedes /><Link href="/privacidad" className="underline hover:text-texto">Política de privacidad</Link></p>
        </footer>
        <Suspense><Asistente /></Suspense>
      </body>
    </html>
  );
}
