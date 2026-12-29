"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { crucesPendientes, traerCruces } from "@/app/acciones";
import LocalTime from "@/components/LocalTime";

const LOTE = 2;
const pausa = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** Trae de las estadísticas del juego quién castiga a quién, por partes y sin prisa. */
export default function TraerCruces({ ultima, faltan }: { ultima: string | null; faltan: number }) {
  const router = useRouter();
  const [estado, setEstado] = useState("");
  const [error, setError] = useState("");
  const [corriendo, setCorriendo] = useState(false);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  async function empezar() {
    setCorriendo(true);
    setError("");
    setEstado("Consultando…");
    try {
      const { pendientes, error: fallo } = await crucesPendientes();
      if (fallo) throw new Error(fallo);
      const total = pendientes.length;
      let hechos = 0, intentos = 0;
      while (hechos < total && vivo.current) {
        setEstado(`Trayendo ${hechos} de ${total}…`);
        const r = await traerCruces(pendientes.slice(hechos, hechos + LOTE));
        hechos += r.hechos;
        if (r.hechos) intentos = 0;
        if (r.error) {
          if (!r.esperar || ++intentos > 3) throw new Error(`${r.error} Quedaron listos ${hechos} de ${total}; vuelve a pulsar más tarde y sigue donde quedó.`);
          setEstado(`Llevamos ${hechos} de ${total}. El servicio pide una pausa; seguimos en un minuto.`);
          await pausa(60000);
        }
      }
      setEstado(total ? `Listo: se actualizaron ${total} héroes.` : "Ya estaba al día. Los datos cambian una vez al día.");
    } catch (err) {
      setEstado("");
      setError(err instanceof Error ? err.message : "No se pudo actualizar. Intenta de nuevo.");
    }
    setCorriendo(false);
    router.refresh();
  }

  return (
    <section className="card flex flex-wrap items-center gap-4 p-5">
      <div className="min-w-0 flex-1 basis-80">
        <h2 className="font-semibold">Quién castiga a quién</h2>
        <p className="mt-1 text-sm text-suave">
          Trae los cruces de las partidas de Mítico de los últimos 7 días. Los héroes que ya editaste a mano no se tocan.
          {ultima ? <> Última vez: <LocalTime iso={ultima} />{faltan > 0 && `, faltan ${faltan} héroes`}.</> : " Todavía no se han traído."}
        </p>
        <p className="mt-1 text-xs text-suave">Datos de <a href="https://arena.rone.dev" target="_blank" rel="noreferrer" className="underline">Rone Arena API</a>. Datos del juego © Moonton.</p>
        {estado && <p role="status" className="mt-2 text-sm text-emerald-300">{estado}{corriendo && " No cierres esta página."}</p>}
        {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
      </div>
      <button type="button" onClick={empezar} disabled={corriendo} className="btn-primario">{corriendo ? "Trabajando…" : ultima ? "Actualizar cruces" : "Traer cruces"}</button>
    </section>
  );
}
