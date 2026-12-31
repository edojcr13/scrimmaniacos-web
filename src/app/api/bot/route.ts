import { conversar, type Turno } from "@/lib/ia";

/** Límite por visitante para que nadie agote la IA de todos. Se reinicia con cada instancia. */
const uso = new Map<string, number[]>();
let ultima = "ninguna todavía";

const credencial = (req: Request) => process.env.AI_GATEWAY_API_KEY ?? req.headers.get("x-vercel-oidc-token") ?? process.env.VERCEL_OIDC_TOKEN ?? null;

/** Estado para el mantenimiento: si hay credencial y qué respondió la última pregunta. */
export const GET = (req: Request) => Response.json({ credencial: !!credencial(req), ultima }, { headers: { "Cache-Control": "no-store" } });
function conCupo(quien: string) {
  const ahora = Date.now(), dia = (uso.get(quien) ?? []).filter((t) => ahora - t < 86400000);
  if (dia.length >= 60 || dia.filter((t) => ahora - t < 60000).length >= 8) return false;
  if (uso.size > 5000) uso.clear();
  uso.set(quien, [...dia, ahora]);
  return true;
}

/** Responde una duda. La web no guarda la conversación. */
export async function POST(req: Request) {
  const v = (await req.json().catch(() => null)) as { q?: unknown; ruta?: unknown; previos?: unknown } | null;
  const q = typeof v?.q === "string" ? v.q.trim().slice(0, 300) : "";
  if (!q) return Response.json({ t: "Escribe tu pregunta." }, { status: 400 });
  const turnos: Turno[] = (Array.isArray(v?.previos) ? v.previos : []).slice(-6).flatMap((x: { t?: unknown; mio?: unknown } | null) => (x && typeof x.t === "string" && x.t.trim() ? [{ t: x.t.trim().slice(0, 600), mio: x.mio === true }] : []));
  while (turnos.length && !turnos[0].mio) turnos.shift();
  const ruta = typeof v?.ruta === "string" && /^\/[\w\-/]{0,100}$/.test(v.ruta) ? v.ruta : "/";
  const propio = (req.headers.get("sec-fetch-site") ?? "same-origin") === "same-origin";
  const token = propio && conCupo(req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "?") ? credencial(req) : null;
  const { r, via } = await conversar(q, turnos, ruta, token);
  ultima = via;
  return Response.json(r, { headers: { "Cache-Control": "no-store", "X-Asistente": via } });
}
