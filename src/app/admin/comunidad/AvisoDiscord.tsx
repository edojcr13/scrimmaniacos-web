"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { avisoDiscord } from "@/app/acciones";

/** Canal de Discord que recibe los llamados a la administración. El enlace guardado nunca vuelve a mostrarse. */
export default function AvisoDiscord({ activo, rol: inicial }: { activo: boolean; rol: string | null }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [rol, setRol] = useState(inicial ?? "");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ t: string; mal?: boolean } | null>(null);

  async function hacer(que: "guardar" | "probar" | "quitar", texto: string) {
    setOcupado(texto);
    setMsg(null);
    const r = await avisoDiscord(que, url, rol).catch(() => ({ error: "No se pudo completar. Inténtalo de nuevo.", aviso: undefined }));
    setOcupado(null);
    setMsg(r.error ? { t: r.error, mal: true } : { t: r.aviso ?? "Guardado." });
    if (!r.error && que !== "probar") { setUrl(""); if (que === "quitar") setRol(""); router.refresh(); }
  }

  return (
    <form className="card space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); hacer("guardar", "Guardando…"); }}>
      <div>
        <h2 className="font-semibold">Llamados a la administración en Discord</h2>
        <p className="mt-1 text-sm text-suave">Cuando un capitán pulse «Llamar a un administrador» o rechace un resultado, MANNY avisará en el canal que elijas, con el enlace a la llave.</p>
        <p className={`mt-2 text-sm ${activo ? "text-emerald-300" : "text-suave"}`}>{activo ? "Conectado a un canal." : "Todavía no está conectado."}</p>
      </div>
      <details className="text-sm" open={!activo}>
        <summary className="cursor-pointer font-semibold text-acento">Cómo obtener el enlace</summary>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-suave">
          <li>En Discord, usa o crea un canal privado que solo vea tu staff.</li>
          <li>Abre Editar canal, Integraciones, Webhooks y Nuevo webhook.</li>
          <li>Pulsa Copiar URL del webhook y pégala aquí.</li>
        </ol>
        <p className="mt-3 text-suave">Trátalo como una contraseña: quien lo tenga puede escribir en ese canal.</p>
      </details>
      <div>
        <label className="label" htmlFor="webhook">Enlace del webhook</label>
        <input id="webhook" type="password" autoComplete="off" className="input" placeholder={activo ? "Guardado. Pega otro solo si quieres cambiarlo" : "https://discord.com/api/webhooks/…"} value={url} onChange={(e) => setUrl(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="rol">ID del rol que se etiqueta (opcional)</label>
        <input id="rol" inputMode="numeric" className="input" placeholder="Ej. 123456789012345678" value={rol} onChange={(e) => setRol(e.target.value)} />
        <p className="mt-2 text-sm text-suave">Así les suena el celular. Activa el Modo desarrollador en Ajustes, Avanzado de Discord; luego, en los roles de tu servidor, abre el menú del rol y copia su ID. El rol debe permitir que lo mencionen.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primario" disabled={!!ocupado || (!activo && !url.trim())}>{ocupado ?? "Guardar"}</button>
        {activo && <button type="button" className="btn-secundario" disabled={!!ocupado} onClick={() => hacer("probar", "Probando…")}>Enviar prueba</button>}
        {activo && <button type="button" className="btn-peligro" disabled={!!ocupado} onClick={() => { if (window.confirm("¿Dejar de avisar en Discord?")) hacer("quitar", "Quitando…"); }}>Desconectar</button>}
      </div>
      <p role="status" className={`text-sm ${msg?.mal ? "text-red-300" : "text-emerald-300"}`}>{msg?.t}</p>
    </form>
  );
}
