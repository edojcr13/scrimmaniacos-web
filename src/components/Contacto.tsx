import Link from "next/link";
import type { PlayerContact } from "@/lib/types";

/** El contacto solo se entrega a usuarios con sesión (lo garantiza la base de datos). */
export default function Contacto({ contacto, conSesion, volver }: { contacto?: PlayerContact; conSesion: boolean; volver: string }) {
  if (!conSesion) {
    return <Link href={`/login?next=${encodeURIComponent(volver)}`} className="text-sm text-acento hover:underline">Entra para ver su contacto</Link>;
  }
  if (!contacto?.discord && !contacto?.whatsapp) return <p className="text-sm text-suave">No dejó contacto.</p>;
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {contacto.discord && <span><span className="text-suave">Discord:</span> <span className="break-all select-all">{contacto.discord}</span></span>}
      {contacto.whatsapp && (
        <a href={`https://wa.me/${contacto.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="text-acento hover:underline">Escribir por WhatsApp</a>
      )}
    </p>
  );
}
