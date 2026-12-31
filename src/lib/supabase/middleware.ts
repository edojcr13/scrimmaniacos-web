import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { LISTA_JUEGOS } from "@/lib/labels";
import { SUPABASE_KEY, SUPABASE_URL } from "./env";

/** Recuerda que esa cuenta ya completó su registro, para no consultarlo en cada página. */
const COOKIE = "sm_registro";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data: { user } } = await supabase.auth.getUser();

  // Las secciones de cada juego son para cuentas registradas.
  const { pathname, search } = request.nextUrl;
  if (request.method !== "GET" || !LISTA_JUEGOS.some((j) => pathname === `/${j}` || pathname.startsWith(`/${j}/`))) return response;

  const mandarA = (ruta: string) => {
    const r = NextResponse.redirect(new URL(`${ruta}?next=${encodeURIComponent(pathname + search)}`, request.url));
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };
  if (!user) return mandarA("/login");
  if (request.cookies.get(COOKIE)?.value === user.id) return response;

  const { data, error } = await supabase.from("member_private").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error) return response; // Un fallo de la base no debe dejar a nadie fuera.
  if (!data) return mandarA("/registro");
  response.cookies.set(COOKIE, user.id, { path: "/", maxAge: 60 * 60 * 24 * 30, httpOnly: true, sameSite: "lax", secure: true });
  return response;
}
