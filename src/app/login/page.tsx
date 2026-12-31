import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { JUEGOS, LISTA_JUEGOS } from "@/lib/labels";
import BotonesAcceso from "./BotonesAcceso";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const juego = LISTA_JUEGOS.find((j) => typeof next === "string" && next.split(/[/?]/)[1] === j);
  return (
    <div className="mx-auto max-w-sm py-12">
      <div className="card p-8 text-center">
        <h1 className="titulo">{juego ? `Entra para ver ${JUEGOS[juego].nombre}` : "Entra a Scrim Maniacos"}</h1>
        <p className="mt-2 text-sm text-suave">
          {juego
            ? "Regístrate gratis o inicia sesión con Google, Discord o Twitch. Es el mismo botón para las dos cosas."
            : "Usa tu cuenta de Google, Discord o Twitch. Con ella creas tu perfil, armas tu equipo y te inscribes a torneos."}
        </p>
        <div className="mt-6">
          <Suspense>
            <BotonesAcceso />
          </Suspense>
        </div>
        <p className="mt-4 text-xs text-suave">La primera vez te pediremos un contacto: WhatsApp, Discord o correo. Entra siempre con la misma cuenta para no crear dos perfiles.</p>
        <p className="mt-2 text-xs text-suave">Al entrar aceptas nuestra <Link href="/privacidad" className="underline hover:text-texto">política de privacidad</Link>.</p>
      </div>
    </div>
  );
}
