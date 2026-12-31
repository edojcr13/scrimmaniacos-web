import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/perfil";
  const destino = next.startsWith("/") && !next.startsWith("//") ? next : "/perfil";

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const { data: registro, error: fallo } = await supabase.from("member_private").select("user_id").eq("user_id", data.user.id).maybeSingle();
      return NextResponse.redirect(`${origin}${registro || fallo ? destino : `/registro?next=${encodeURIComponent(destino)}`}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent("No se pudo iniciar sesión. Intenta de nuevo.")}`);
}
