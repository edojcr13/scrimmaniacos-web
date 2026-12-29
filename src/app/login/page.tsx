import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import BotonesAcceso from "./BotonesAcceso";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-sm py-12">
      <div className="card p-8 text-center">
        <h1 className="titulo">Entra a Scrim Maniacos</h1>
        <p className="mt-2 text-sm text-suave">
          Usa tu cuenta de Google, Discord o Twitch. Con ella creas tu perfil, armas tu equipo y te inscribes a torneos.
        </p>
        <div className="mt-6">
          <Suspense>
            <BotonesAcceso />
          </Suspense>
        </div>
        <p className="mt-4 text-xs text-suave">Entra siempre con la misma cuenta para no crear dos perfiles.</p>
        <p className="mt-2 text-xs text-suave">Al entrar aceptas nuestra <Link href="/privacidad" className="underline hover:text-texto">política de privacidad</Link>.</p>
      </div>
    </div>
  );
}
