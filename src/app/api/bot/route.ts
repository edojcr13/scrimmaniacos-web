import { responder } from "@/lib/bot";

/** Responde una duda. La pregunta no se guarda. */
export async function POST(req: Request) {
  const v = (await req.json().catch(() => null)) as { q?: unknown; ruta?: unknown } | null;
  const q = typeof v?.q === "string" ? v.q.trim().slice(0, 200) : "";
  if (!q) return Response.json({ t: "Escribe tu pregunta." }, { status: 400 });
  return Response.json(await responder(q, typeof v?.ruta === "string" ? v.ruta.slice(0, 100) : "/"));
}
