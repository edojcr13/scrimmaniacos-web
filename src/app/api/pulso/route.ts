import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Lee la base una vez al día (ver vercel.json) para que el plan gratuito no la pause, y dice si responde. */
export async function GET() {
  const supabase = await createClient();
  const lecturas = await Promise.all([
    supabase.from("tournaments").select("id").limit(1),
    supabase.from("characters").select("name").limit(1),
    supabase.from("champions_edits").select("id").limit(1),
  ]);
  // Cierra los resultados que el rival no respondió a tiempo, aunque nadie haya abierto el torneo.
  await supabase.rpc("confirm_due");
  const ok = lecturas.every((r) => !r.error);
  return Response.json({ ok, hora: new Date().toISOString() }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
