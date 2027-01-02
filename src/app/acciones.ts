"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { BUCKET_AVATAR, BUCKET_ESCUDO } from "@/lib/avatar";
import { BUCKET_PERSONAJES, clave, limpiarHeroe, limpiarPokemon, nombresDeFabrica, type Cruces } from "@/lib/catalogo";
import { Espera, cruceRone, heroesRone } from "@/lib/rone";
import { getCruces, getFilasPersonajes } from "@/lib/supabase/personajes";
import { CLASES_DATO, limpiarEdicion, type Clase } from "@/lib/champions/ediciones";
import { limpiarEquipo, type Equipo } from "@/lib/champions/equipo";
import { ORIGINAL, getBase } from "@/lib/champions/servidor";
import { LISTA_REDES, LISTA_REDES_EQUIPO, REDES, REDES_EQUIPO, limpiarConfig, redDeEquipo, type Config } from "@/lib/comunidad";
import { consultarDiscord } from "@/lib/supabase/comunidad";
import { BUCKET, CUADROS } from "@/lib/cuadros";
import { BUCKET_CAPTURAS, BUCKET_TORNEOS } from "@/lib/torneos";
import { JUEGOS, MAX_HEROES, esJuego } from "@/lib/labels";
import { OTRO, unirNumero } from "@/lib/telefono";
import type { Candidato, Juego } from "@/lib/types";

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------

function texto(fd: FormData, campo: string) {
  const v = fd.get(campo);
  return typeof v === "string" ? v.trim() : "";
}

function opcional(fd: FormData, campo: string) {
  return texto(fd, campo) || null;
}

function entero(fd: FormData, campo: string) {
  const n = Number.parseInt(texto(fd, campo), 10);
  return Number.isFinite(n) ? n : NaN;
}

/** Convierte errores de Postgres/Supabase en un mensaje legible. */
function mensaje(error: { message: string; code?: string }) {
  if (error.code === "23505") return "Ese nombre ya está en uso.";
  if (error.code === "23514") return "Algún dato no tiene el formato correcto.";
  if (error.code === "42501" || error.message.includes("row-level security")) return "No tienes permiso para hacer eso.";
  return error.message;
}

function volver(ruta: string, tipo: "error" | "ok", msg: string): never {
  const sep = ruta.includes("?") ? "&" : "?";
  redirect(`${ruta}${sep}${tipo}=${encodeURIComponent(msg)}`);
}

/** Lista de una sección del juego que envía el formulario, o la portada. */
function rutaJuego(fd: FormData, seccion: string) {
  const juego = texto(fd, "game");
  return esJuego(juego) ? `/${juego}/${seccion}` : "/";
}

async function requerirSesion(ruta: string) {
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(ruta)}`);
  return viewer;
}

// ---------------------------------------------------------------------
// Sesión y perfil
// ---------------------------------------------------------------------

export async function cerrarSesion() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}

export async function actualizarPerfil(fd: FormData) {
  const { user } = await requerirSesion("/perfil");
  const supabase = await createClient();

  const { error } = await supabase
    .from("profiles")
    .update({
      username: opcional(fd, "username"),
      display_name: texto(fd, "display_name") || "Jugador",
      country: opcional(fd, "country"),
      bio: opcional(fd, "bio"),
    })
    .eq("id", user.id);

  if (error) {
    volver("/perfil", "error", error.code === "23514" ? "El usuario debe tener de 3 a 20 letras, números o _." : mensaje(error));
  }

  const discord = opcional(fd, "discord");
  const whatsapp = texto(fd, "whatsapp").replace(/[\s()-]/g, "") || null;
  if (whatsapp && !/^\+\d{8,15}$/.test(whatsapp)) {
    volver("/perfil", "error", "Escribe el WhatsApp con código de país, por ejemplo +51 999 999 999.");
  }
  const { error: fallo } = await supabase.from("player_contacts").upsert({ user_id: user.id, discord, whatsapp });
  if (fallo) volver("/perfil", "error", mensaje(fallo));

  revalidatePath("/", "layout");
  volver("/perfil", "ok", "Perfil actualizado.");
}

/** Contacto privado que se pide al registrarse. */
export async function guardarRegistro(fd: FormData) {
  const next = texto(fd, "next");
  const destino = /^\/(?![/\\])/.test(next) ? next : "/";
  const aqui = `/registro?next=${encodeURIComponent(destino)}`;
  const { user } = await requerirSesion(aqui);
  const numero = texto(fd, "numero"), discord = opcional(fd, "discord"), correo = opcional(fd, "correo");
  const whatsapp = numero ? unirNumero(texto(fd, "prefijo") || (/^(\+|00)/.test(numero) ? OTRO : ""), numero) : null;
  if (numero && !whatsapp) volver(aqui, "error", "Revisa el número: elige tu país y escribe tu WhatsApp completo.");
  if (!whatsapp && !discord && !correo) volver(aqui, "error", "Llena al menos uno: WhatsApp, Discord o correo.");
  if (discord && (discord.length < 2 || discord.length > 60)) volver(aqui, "error", "Revisa tu usuario de Discord.");
  if (correo && (correo.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo))) volver(aqui, "error", "Revisa el correo, por ejemplo nombre@gmail.com.");
  const supabase = await createClient();
  const { error } = await supabase.from("member_private").upsert({ user_id: user.id, whatsapp, discord, correo, novedades: fd.get("novedades") === "si" });
  if (error) volver(aqui, "error", mensaje(error));
  revalidatePath("/", "layout");
  volver(destino, "ok", "Datos guardados.");
}

/** Crea o actualiza la ficha del jugador en un juego. */
export async function guardarFicha(fd: FormData) {
  const juego = texto(fd, "game");
  if (!esJuego(juego)) volver("/perfil", "error", "Elige un juego.");
  const ruta = `/${juego}/ficha`;
  const { user } = await requerirSesion(ruta);
  const supabase = await createClient();

  const numero = (campo: string) => {
    const n = Number(texto(fd, campo).replace(",", "."));
    return texto(fd, campo) && Number.isFinite(n) ? n : null;
  };
  const bloque = (a: "temporada" | "general") => {
    const vistos = new Set<string>();
    const heroes = Array.from({ length: MAX_HEROES }, (_, i) => i + 1).flatMap((n) => {
      const hero = texto(fd, `${a}_heroe_${n}`);
      const clave = hero.toLowerCase();
      if (!hero || vistos.has(clave)) return [];
      vistos.add(clave);
      return [{ hero, matches: numero(`${a}_heroe_partidas_${n}`), win_rate: numero(`${a}_heroe_wr_${n}`), position: n }];
    });
    return { matches: numero(`${a}_matches`), win_rate: numero(`${a}_win_rate`), heroes };
  };
  const rol = texto(fd, "role");

  const { error } = await supabase.rpc("save_player_sheet", {
    p_game: juego,
    p_role: Object.hasOwn(JUEGOS[juego].roles, rol) ? rol : null,
    p_game_id: opcional(fd, "game_id"),
    p_clan: opcional(fd, "clan"),
    p_looking: fd.get("looking_for_team") === "on",
    p_general: bloque("general"),
    p_temporada: bloque("temporada"),
  });
  if (error) volver(ruta, "error", mensaje(error));
  revalidatePath("/", "layout");
  volver(`/jugadores/${user.id}`, "ok", `Tu ficha de ${JUEGOS[juego].corto} está publicada.`);
}

export async function eliminarFicha(fd: FormData) {
  const juego = texto(fd, "game");
  if (!esJuego(juego)) volver("/perfil", "error", "Elige un juego.");
  const { user } = await requerirSesion("/perfil");
  const supabase = await createClient();
  const { error } = await supabase.from("player_games").delete().eq("user_id", user.id).eq("game", juego);
  if (error) volver(`/${juego}/ficha`, "error", mensaje(error));
  revalidatePath("/", "layout");
  volver("/perfil", "ok", `Se quitó tu ficha de ${JUEGOS[juego].corto}.`);
}

// ---------------------------------------------------------------------
// Equipos
// ---------------------------------------------------------------------

/** Busca a alguien registrado por su nombre, su nick o su correo completo. */
export async function buscarJugadores(juego: string, q: string): Promise<Candidato[]> {
  if (!esJuego(juego) || typeof q !== "string" || q.trim().length < 2) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("search_players", { p_game: juego, p_q: q.slice(0, 120) });
  return (data ?? []) as Candidato[];
}

type NuevoEquipo = { game: string; name: string; tag: string; description: string; logo: string; redes: Record<string, string>; sub: string | null; jugadores: string[] };

/** Valida las redes que escribió el equipo; devuelve el error de la primera que no sirva. */
function leerRedes(x: Record<string, string>): { redes: Record<string, string> } | { error: string } {
  const redes: Record<string, string> = {};
  for (const r of LISTA_REDES_EQUIPO) {
    const v = typeof x?.[r] === "string" ? x[r].trim() : "";
    if (!v) continue;
    const u = redDeEquipo(r, v);
    if (!u) return { error: `Revisa el enlace de ${REDES_EQUIPO[r].nombre}.` };
    redes[r] = u;
  }
  return { redes };
}

export async function crearEquipo(d: NuevoEquipo): Promise<{ id?: string; error?: string }> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Tu sesión se cerró. Vuelve a entrar." };
  if (!esJuego(d.game)) return { error: "Elige un juego." };
  const r = leerRedes(d.redes);
  if ("error" in r) return r;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_team", {
    p_name: d.name, p_tag: d.tag, p_game: d.game, p_description: d.description, p_logo: d.logo, p_redes: r.redes, p_sub: d.sub, p_players: d.jugadores,
  });
  if (error) return { error: mensaje(error) };
  await borrarEscudos(viewer.user.id);
  revalidatePath("/", "layout");
  return { id: data as string };
}

/** Borra los escudos que el capitán subió y ya no usa ninguno de sus equipos. */
async function borrarEscudos(userId: string) {
  const supabase = await createClient();
  const archivos = supabase.storage.from(BUCKET_ESCUDO);
  const [{ data }, { data: equipos, error }] = await Promise.all([archivos.list(userId), supabase.from("teams").select("logo_url").eq("captain_id", userId)]);
  if (error) return;
  const usados = new Set(((equipos ?? []) as { logo_url: string | null }[]).map((e) => e.logo_url));
  const sobran = ((data ?? []) as { name: string }[]).map((a) => `${userId}/${a.name}`).filter((a) => !usados.has(a));
  if (sobran.length) await archivos.remove(sobran);
}

export async function guardarEscudo(equipo: string, ruta: string): Promise<{ error?: string }> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Tu sesión se cerró. Vuelve a entrar." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("teams").update({ logo_url: ruta }).eq("id", equipo).select("id");
  if (error) return { error: mensaje(error) };
  if (!data?.length) return { error: "Solo el capitán puede cambiar la imagen." };
  await borrarEscudos(viewer.user.id);
  revalidatePath("/", "layout");
  return {};
}

/** El staff retira una imagen inapropiada. */
export async function quitarEscudoDe(fd: FormData) {
  const id = texto(fd, "team_id");
  await requerirSesion(`/equipos/${id}`);
  const supabase = await createClient();
  const { data: equipo } = await supabase.from("teams").select("logo_url").eq("id", id).maybeSingle();
  const { error } = await supabase.rpc("clear_team_logo", { p_team: id });
  if (error) volver(`/equipos/${id}`, "error", mensaje(error));
  if (equipo?.logo_url) await supabase.storage.from(BUCKET_ESCUDO).remove([equipo.logo_url]);
  revalidatePath("/", "layout");
  volver(`/equipos/${id}`, "ok", "Se quitó la imagen.");
}

export async function invitarJugador(equipo: string, jugador: string, puesto: "subcapitan" | "titular"): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("invite_player", { p_team: equipo, p_user: jugador, p_role: puesto });
  if (error) return { error: mensaje(error) };
  revalidatePath("/", "layout");
  return {};
}

/** La cancela quien dirige el equipo o la rechaza el jugador. */
export async function quitarInvitacion(fd: FormData) {
  const id = texto(fd, "team_id"), jugador = texto(fd, "user_id");
  const { user } = await requerirSesion(`/equipos/${id}`);
  const ruta = jugador === user.id ? "/perfil" : `/equipos/${id}`;
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_invite", { p_team: id, p_user: jugador });
  if (error) volver(ruta, "error", mensaje(error));
  revalidatePath("/", "layout");
  volver(ruta, "ok", jugador === user.id ? "Rechazaste la invitación." : "Se retiró la invitación.");
}

export async function confirmarEquipo(fd: FormData) {
  const id = texto(fd, "team_id");
  await requerirSesion(`/equipos/${id}`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invite", { p_team: id });
  if (error) volver(`/equipos/${id}`, "error", mensaje(error));
  revalidatePath("/", "layout");
  volver(`/equipos/${id}`, "ok", "¡Listo! Ya eres parte del equipo.");
}

export async function unirseEquipo(fd: FormData) {
  await requerirSesion("/equipos/unirse");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_team", { p_code: texto(fd, "code") });
  if (error) volver("/equipos/unirse", "error", mensaje(error));
  revalidatePath("/", "layout");
  volver(`/equipos/${data}`, "ok", "¡Te uniste al equipo!");
}

export async function editarEquipo(fd: FormData) {
  const id = texto(fd, "team_id");
  await requerirSesion(`/equipos/${id}`);
  const supabase = await createClient();
  const r = leerRedes(Object.fromEntries(LISTA_REDES_EQUIPO.map((x) => [x, texto(fd, `red_${x}`)])));
  if ("error" in r) volver(`/equipos/${id}`, "error", r.error);
  const { error } = await supabase
    .from("teams")
    .update({
      name: texto(fd, "name"),
      tag: texto(fd, "tag").toUpperCase(),
      description: opcional(fd, "description"),
      redes: r.redes,
    })
    .eq("id", id);
  if (error) volver(`/equipos/${id}`, "error", mensaje(error));
  revalidatePath(`/equipos/${id}`);
  volver(`/equipos/${id}`, "ok", "Equipo actualizado.");
}

export async function cambiarRolMiembro(fd: FormData) {
  const id = texto(fd, "team_id");
  await requerirSesion(`/equipos/${id}`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_team_role", { p_team: id, p_user: texto(fd, "user_id"), p_role: texto(fd, "role") });
  if (error) volver(`/equipos/${id}`, "error", mensaje(error));
  revalidatePath(`/equipos/${id}`);
}

export async function quitarMiembro(fd: FormData) {
  const id = texto(fd, "team_id");
  const { user } = await requerirSesion(`/equipos/${id}`);
  const supabase = await createClient();
  const objetivo = texto(fd, "user_id");
  const { data, error } = await supabase
    .from("team_members")
    .delete()
    .eq("team_id", id)
    .eq("user_id", objetivo)
    .select("user_id");
  if (error) volver(`/equipos/${id}`, "error", mensaje(error));
  if (!data?.length) volver(`/equipos/${id}`, "error", "No se pudo quitar a ese integrante.");
  revalidatePath("/", "layout");
  volver(`/equipos/${id}`, "ok", objetivo === user.id ? "Saliste del equipo." : "Integrante removido.");
}

export async function eliminarEquipo(fd: FormData) {
  const id = texto(fd, "team_id");
  const { user } = await requerirSesion(`/equipos/${id}`);
  const supabase = await createClient();
  const { error } = await supabase.from("teams").delete().eq("id", id);
  if (error) volver(`/equipos/${id}`, "error", mensaje(error));
  await borrarEscudos(user.id);
  revalidatePath("/", "layout");
  volver(rutaJuego(fd, "equipos"), "ok", "Equipo eliminado.");
}

// ---------------------------------------------------------------------
// Torneos
// ---------------------------------------------------------------------

export type DatosTorneo = {
  id?: string; name: string; game: string; mode: string; format: string; best_of: number; max_participants: number; starts_at: string;
  swiss_rounds: number | null; groups: number | null; qualify: number | null; captains_manage: boolean; require_proof: boolean; confirm_minutes: number;
  description: string; rules: string; banner_path: string | null; banner_poster: string | null; borrador: boolean;
};

/** Crea o edita un torneo. Con el sorteo hecho, la modalidad y los cupos quedan fijos. */
export async function guardarTorneo(d: DatosTorneo): Promise<{ id?: string; error?: string }> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Tu sesión se cerró. Vuelve a entrar." };
  if (!viewer.profile.is_admin) return { error: "Solo la administración puede crear o editar torneos." };
  const supabase = await createClient();
  const textos = {
    name: d.name.trim(), description: d.description.trim() || null, rules: d.rules.trim() || null, starts_at: d.starts_at || null,
    banner_path: d.banner_path, banner_poster: d.banner_poster, captains_manage: d.captains_manage, require_proof: d.require_proof, confirm_minutes: d.confirm_minutes,
  };
  if (textos.name.length < 3) return { error: "Escribe el nombre del torneo." };
  const formato = {
    format: d.format, best_of: d.best_of, max_participants: d.max_participants,
    swiss_rounds: d.format === "suizo" ? d.swiss_rounds : null, groups: d.format === "grupos" ? d.groups : null, qualify: d.format === "grupos" ? d.qualify : null,
  };

  let id = d.id, antes: string[] = [];
  if (id) {
    const { data: actual } = await supabase.from("tournaments").select("status, banner_path, banner_poster").eq("id", id).maybeSingle();
    if (!actual) return { error: "Torneo no encontrado." };
    antes = [actual.banner_path, actual.banner_poster].filter(Boolean);
    const abierto = actual.status === "inscripciones" || actual.status === "borrador";
    const { error } = await supabase.from("tournaments").update({ ...textos, ...(abierto && formato) }).eq("id", id);
    if (error) return { error: mensaje(error) };
  } else {
    if (!esJuego(d.game)) return { error: "Elige un juego." };
    const { data, error } = await supabase
      .from("tournaments")
      .insert({ ...textos, ...formato, game: d.game, mode: d.mode === "individual" ? "individual" : "equipos", status: d.borrador ? "borrador" : "inscripciones" })
      .select("id")
      .single();
    if (error) return { error: mensaje(error) };
    id = data.id as string;
  }
  const sobran = antes.filter((a) => a !== d.banner_path && a !== d.banner_poster);
  if (sobran.length) await supabase.storage.from(BUCKET_TORNEOS).remove(sobran);
  revalidatePath("/", "layout");
  return { id };
}

export async function inscribirse(fd: FormData) {
  const id = texto(fd, "tournament_id");
  await requerirSesion(`/torneos/${id}`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_tournament", {
    p_tournament: id,
    p_team: opcional(fd, "team_id"),
  });
  if (error) volver(`/torneos/${id}`, "error", mensaje(error));
  const { data: r } = await supabase.from("registrations").select("confirmed_at").eq("id", data as string).maybeSingle();
  revalidatePath("/", "layout");
  volver(`/torneos/${id}`, "ok", r?.confirmed_at ? "¡Inscripción formalizada!" : "Preinscripción registrada. Abajo ves qué falta para formalizarla.");
}

export async function retirarInscripcion(fd: FormData) {
  const id = texto(fd, "tournament_id");
  await requerirSesion(`/torneos/${id}`);
  const supabase = await createClient();
  const { data, error } = await supabase.from("registrations").delete().eq("id", texto(fd, "registration_id")).select("id");
  if (error) volver(`/torneos/${id}`, "error", mensaje(error));
  if (!data?.length) volver(`/torneos/${id}`, "error", "No se pudo retirar la inscripción.");
  revalidatePath(`/torneos/${id}`);
  volver(`/torneos/${id}`, "ok", "Inscripción retirada.");
}

/** Sorteo, ronda siguiente, llaves finales o deshacer el sorteo. */
export async function moverTorneo(fd: FormData) {
  const id = texto(fd, "tournament_id"), que = texto(fd, "que");
  await requerirSesion(`/torneos/${id}`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(que === "sortear" ? "generate_bracket" : que === "deshacer" ? "reset_draw" : "next_stage", { p_tournament: id });
  if (error) volver(`/torneos/${id}`, "error", mensaje(error));
  revalidatePath("/", "layout");
  volver(`/torneos/${id}`, "ok", que === "sortear" ? "Sorteo publicado. Todos ya pueden ver los cruces." : que === "deshacer" ? "Se deshizo el sorteo y se reabrieron las inscripciones." : String(data));
}

export async function cambiarEstadoTorneo(fd: FormData) {
  const id = texto(fd, "tournament_id");
  await requerirSesion(`/torneos/${id}`);
  const supabase = await createClient();
  const { error } = await supabase.from("tournaments").update({ status: texto(fd, "status") }).eq("id", id);
  if (error) volver(`/torneos/${id}`, "error", mensaje(error));
  revalidatePath(`/torneos/${id}`);
  volver(`/torneos/${id}`, "ok", "Estado actualizado.");
}

export async function eliminarTorneo(fd: FormData) {
  const id = texto(fd, "tournament_id");
  await requerirSesion(`/torneos/${id}`);
  const supabase = await createClient();
  const [{ data: t }, { data: capturas }] = await Promise.all([
    supabase.from("tournaments").select("banner_path, banner_poster").eq("id", id).maybeSingle(),
    supabase.from("match_games").select("image, match:matches!inner(tournament_id)").eq("match.tournament_id", id).not("image", "is", null).limit(1000),
  ]);
  const { error } = await supabase.from("tournaments").delete().eq("id", id);
  if (error) volver(`/torneos/${id}`, "error", mensaje(error));
  const banner = [t?.banner_path, t?.banner_poster].filter(Boolean) as string[], fotos = ((capturas ?? []) as { image: string }[]).map((c) => c.image);
  if (banner.length) await supabase.storage.from(BUCKET_TORNEOS).remove(banner);
  if (fotos.length) await supabase.storage.from(BUCKET_CAPTURAS).remove(fotos);
  revalidatePath("/", "layout");
  volver(rutaJuego(fd, "torneos"), "ok", "Torneo eliminado.");
}

// --- Una llave: la gestionan los capitanes o la administración ---

export async function reportarRonda(llave: string, gana: "a" | "b", imagen: string | null): Promise<{ error?: string; estado?: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_game", { p_match: llave, p_winner: gana, p_image: imagen });
  if (error) return { error: mensaje(error) };
  revalidatePath("/", "layout");
  return { estado: data as string };
}

const ACCION_LLAVE: Record<string, { rpc: string; ok: string; extra?: Record<string, unknown> }> = {
  quitar: { rpc: "undo_game", ok: "Se quitó la última ronda." },
  confirmar: { rpc: "respond_result", ok: "Resultado confirmado.", extra: { p_accept: true } },
  disputar: { rpc: "respond_result", ok: "Resultado en disputa. Ya avisamos a la administración.", extra: { p_accept: false } },
  atender: { rpc: "resolve_help", ok: "Llamado cerrado." },
  reabrir: { rpc: "reopen_match", ok: "Llave reabierta. Fija el marcador correcto." },
};

export async function accionLlave(fd: FormData) {
  const id = texto(fd, "match_id"), ruta = `/llaves/${id}`, a = ACCION_LLAVE[texto(fd, "que")];
  await requerirSesion(ruta);
  if (!a) volver(ruta, "error", "No se pudo hacer eso.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(a.rpc, { p_match: id, ...a.extra });
  if (error) volver(ruta, "error", mensaje(error));
  if (a.rpc === "undo_game" && typeof data === "string") await supabase.storage.from(BUCKET_CAPTURAS).remove([data]);
  revalidatePath("/", "layout");
  volver(ruta, "ok", a.ok);
}

/** Marcador directo de la administración. */
export async function fijarResultado(fd: FormData) {
  const id = texto(fd, "match_id"), ruta = `/llaves/${id}`;
  await requerirSesion(ruta);
  const supabase = await createClient();
  const { error } = await supabase.rpc("report_result", { p_match: id, p_score_a: entero(fd, "score_a"), p_score_b: entero(fd, "score_b") });
  if (error) volver(ruta, "error", mensaje(error));
  revalidatePath("/", "layout");
  volver(ruta, "ok", "Resultado fijado.");
}

/** Conecta, prueba o quita el canal de Discord que recibe los llamados. Solo el dueño. */
export async function avisoDiscord(que: "guardar" | "probar" | "quitar", url: string, rol: string): Promise<{ error?: string; aviso?: string }> {
  const supabase = await createClient();
  if (que === "probar") {
    const { data: id, error } = await supabase.rpc("test_discord_aviso");
    if (error) return { error: mensaje(error) };
    // Discord responde aparte: se espera unos segundos su confirmación.
    for (let i = 0; i < 8; i++) {
      await new Promise((ok) => setTimeout(ok, 1000));
      const { data: estado } = await supabase.rpc("discord_aviso_estado", { p_id: id });
      if (estado === null || estado === undefined) continue;
      if (estado >= 200 && estado < 300) return { aviso: "Discord recibió la prueba. Revisa el canal." };
      if (estado === 401 || estado === 404) return { error: "Ese webhook ya no existe en Discord. Crea otro y pega su enlace." };
      return { error: "Discord no aceptó el mensaje. Revisa el enlace y el ID del rol." };
    }
    return { aviso: "Prueba enviada. Discord está tardando en responder; revisa el canal." };
  }
  const { error } = que === "quitar" ? await supabase.rpc("clear_discord_aviso") : await supabase.rpc("set_discord_aviso", { p_url: url.trim(), p_rol: rol });
  if (error) return { error: error.code === "23514" ? "Revisa los datos: el enlace empieza con https://discord.com/api/webhooks/ y el ID del rol son solo números." : mensaje(error) };
  revalidatePath("/admin/comunidad");
  return { aviso: que === "quitar" ? "Se desconectó el canal." : "Guardado. Pulsa Enviar prueba para comprobarlo." };
}

export async function enviarMensaje(llave: string, cuerpo: string, ayuda = false): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_message", { p_match: llave, p_body: cuerpo, p_help: ayuda });
  if (error) return { error: mensaje(error) };
  if (ayuda) revalidatePath("/", "layout");
  return {};
}

export async function programarPartida(fd: FormData) {
  const ruta = `/llaves/${texto(fd, "match_id")}`;
  await requerirSesion(ruta);
  const supabase = await createClient();
  const { data, error } = await supabase.from("matches").update({ scheduled_at: opcional(fd, "scheduled_at") }).eq("id", texto(fd, "match_id")).select("id");
  if (error || !data?.length) volver(ruta, "error", error ? mensaje(error) : "Solo la administración puede programar la hora.");
  revalidatePath("/", "layout");
  volver(ruta, "ok", "Hora guardada.");
}

// ---------------------------------------------------------------------
// Scrims
// ---------------------------------------------------------------------

export async function publicarScrim(fd: FormData) {
  const ruta = rutaJuego(fd, "scrims");
  const { user } = await requerirSesion(ruta);
  const supabase = await createClient();
  const juego = texto(fd, "game");
  if (!esJuego(juego)) volver(ruta, "error", "Elige un juego.");
  if (!texto(fd, "scheduled_at")) volver(ruta, "error", "Indica fecha y hora.");

  const { error } = await supabase.from("scrims").insert({
    game: juego,
    host_user_id: user.id,
    host_team_id: JUEGOS[juego].porEquipos ? opcional(fd, "team_id") : null,
    scheduled_at: texto(fd, "scheduled_at"),
    best_of: entero(fd, "best_of") || 3,
    notes: opcional(fd, "notes"),
  });
  if (error) {
    volver(ruta, "error", error.code === "23514" ? "Debes publicar a nombre de un equipo del que seas capitán o subcapitán." : mensaje(error));
  }
  revalidatePath("/", "layout");
  volver(ruta, "ok", "Scrim publicada. Te avisaremos aquí cuando alguien la acepte.");
}

export async function aceptarScrim(fd: FormData) {
  const ruta = rutaJuego(fd, "scrims");
  await requerirSesion(ruta);
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_scrim", { p_scrim: texto(fd, "scrim_id"), p_team: opcional(fd, "team_id") });
  if (error) volver(ruta, "error", mensaje(error));
  revalidatePath("/", "layout");
  volver(ruta, "ok", "Scrim aceptada. Coordinen la sala con el rival.");
}

export async function reportarScrim(fd: FormData) {
  const ruta = rutaJuego(fd, "scrims");
  await requerirSesion(ruta);
  const supabase = await createClient();
  const { error } = await supabase.rpc("report_scrim", {
    p_scrim: texto(fd, "scrim_id"),
    p_host: entero(fd, "score_host"),
    p_rival: entero(fd, "score_rival"),
  });
  if (error) volver(ruta, "error", mensaje(error));
  revalidatePath("/", "layout");
  volver(ruta, "ok", "Resultado de la scrim publicado.");
}

export async function cancelarScrim(fd: FormData) {
  const ruta = rutaJuego(fd, "scrims");
  await requerirSesion(ruta);
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_scrim", { p_scrim: texto(fd, "scrim_id") });
  if (error) volver(ruta, "error", mensaje(error));
  revalidatePath("/", "layout");
  volver(ruta, "ok", "Scrim cancelada.");
}

// ---------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------

export async function cambiarStaff(fd: FormData) {
  const ruta = texto(fd, "desde") === "usuarios" ? "/admin/usuarios" : "/admin/staff";
  await requerirSesion(ruta);
  const supabase = await createClient();
  const dar = texto(fd, "staff") === "si";
  const { error } = await supabase.rpc("set_staff", { p_user: texto(fd, "user_id"), p_staff: dar });
  if (error) volver(ruta, "error", mensaje(error));
  revalidatePath("/", "layout");
  volver(ruta, "ok", dar ? "Listo, ya puede administrar." : "Se quitó el permiso.");
}

// ---------------------------------------------------------------------
// Apariencia
// ---------------------------------------------------------------------

export async function cambiarDisenador(fd: FormData) {
  const ruta = texto(fd, "desde") === "usuarios" ? "/admin/usuarios" : "/admin/apariencia";
  await requerirSesion(ruta);
  const supabase = await createClient();
  const dar = texto(fd, "permiso") === "si";
  const { error } = await supabase.rpc("set_designer", { p_user: texto(fd, "user_id"), p_designer: dar });
  if (error) volver(ruta, "error", mensaje(error));
  revalidatePath("/", "layout");
  volver(ruta, "ok", dar ? "Listo, ya puede cambiar las imágenes." : "Se quitó el permiso.");
}

type DatosCuadro = { slot: string; path: string; poster: string | null; contain: boolean; x: number; y: number };

/** Archivos que ocupa hoy un cuadro, para borrarlos cuando dejan de usarse. */
async function archivosDe(slot: string): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("site_media").select("path, poster").eq("slot", slot).maybeSingle();
  return data ? [data.path, data.poster].filter(Boolean) : [];
}

export async function guardarCuadro(d: DatosCuadro): Promise<{ error?: string }> {
  if (!CUADROS.some((c) => c.slot === d.slot)) return { error: "Ese cuadro no existe." };
  const supabase = await createClient();
  const antes = await archivosDe(d.slot);
  const { error } = await supabase.rpc("set_site_media", {
    p_slot: d.slot, p_path: d.path, p_poster: d.poster, p_contain: d.contain, p_x: Math.round(d.x), p_y: Math.round(d.y),
  });
  if (error) return { error: mensaje(error) };
  const sobran = antes.filter((a) => a !== d.path && a !== d.poster);
  if (sobran.length) await supabase.storage.from(BUCKET).remove(sobran);
  revalidatePath("/", "layout");
  return {};
}

export async function quitarCuadro(slot: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const antes = await archivosDe(slot);
  const { error } = await supabase.rpc("clear_site_media", { p_slot: slot });
  if (error) return { error: mensaje(error) };
  if (antes.length) await supabase.storage.from(BUCKET).remove(antes);
  revalidatePath("/", "layout");
  return {};
}

// ---------------------------------------------------------------------
// Foto de perfil
// ---------------------------------------------------------------------

/** Pone la foto ya subida (o la quita con null) y borra las anteriores. */
export async function guardarFoto(ruta: string | null): Promise<{ error?: string }> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Tu sesión se cerró. Vuelve a entrar." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_avatar", { p_path: ruta });
  if (error) return { error: mensaje(error) };
  await borrarFotos(viewer.user.id, ruta);
  revalidatePath("/", "layout");
  return {};
}

async function borrarFotos(userId: string, conservar: string | null) {
  const supabase = await createClient();
  const archivos = supabase.storage.from(BUCKET_AVATAR);
  const { data } = await archivos.list(userId);
  const sobran = ((data ?? []) as { name: string }[]).map((a) => `${userId}/${a.name}`).filter((a) => a !== conservar);
  if (sobran.length) await archivos.remove(sobran);
}

/** El staff retira una foto inapropiada. */
export async function quitarFotoDe(fd: FormData) {
  const id = texto(fd, "user_id");
  await requerirSesion(`/jugadores/${id}`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("clear_avatar", { p_user: id });
  if (error) volver(`/jugadores/${id}`, "error", mensaje(error));
  await borrarFotos(id, null);
  revalidatePath("/", "layout");
  volver(`/jugadores/${id}`, "ok", "Se quitó la foto.");
}

// ---------------------------------------------------------------------
// Personajes
// ---------------------------------------------------------------------

const NOMBRE_VALIDO = /^[\p{L}\p{N}][\p{L}\p{N} .'’&():♀♂-]{1,39}$/u;

async function imagenesDe(juego: Juego, nombres: string[]): Promise<Map<string, string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("characters").select("name, image").eq("game", juego).in("name", nombres);
  return new Map(((data ?? []) as { name: string; image: string | null }[]).flatMap((f) => (f.image ? [[f.name, f.image] as const] : [])));
}

async function borrarImagenes(rutas: string[]) {
  if (!rutas.length) return;
  const supabase = await createClient();
  await supabase.storage.from(BUCKET_PERSONAJES).remove(rutas);
}

/** Guarda los datos de un personaje; con null vuelve a los de fábrica. */
export async function guardarDatosPersonaje(juego: string, nombre: string, datos: object | null, nuevo: boolean): Promise<{ error?: string }> {
  if (!esJuego(juego)) return { error: "Ese juego no existe." };
  const n = nombre.trim();
  if (!NOMBRE_VALIDO.test(n)) return { error: "El nombre debe tener de 2 a 40 letras o números." };
  const supabase = await createClient();
  if (nuevo) {
    const { data } = await supabase.from("characters").select("name").eq("game", juego);
    const hay = [...nombresDeFabrica(juego), ...((data ?? []) as { name: string }[]).map((f) => f.name)];
    const igual = hay.find((x) => clave(x) === clave(n));
    if (igual) return { error: `${igual} ya está en la lista. Búscalo y edítalo.` };
  }
  const v = datos as Record<string, unknown> | null;
  const { error } = await supabase.rpc("set_character_data", {
    p_game: juego, p_name: n, p_data: v && (juego === "champions" ? limpiarPokemon(v) : limpiarHeroe(juego, v)),
  });
  if (error) return { error: mensaje(error) };
  revalidatePath("/", "layout");
  return {};
}

/** Pone o quita (ruta null) las imágenes ya subidas y borra las que dejan de usarse. */
export async function guardarImagenes(juego: string, lista: { nombre: string; ruta: string | null }[]): Promise<{ error?: string }> {
  if (!esJuego(juego)) return { error: "Ese juego no existe." };
  if (lista.length > 400) return { error: "Son demasiadas imágenes a la vez." };
  const antes = await imagenesDe(juego, lista.map((x) => x.nombre));
  const supabase = await createClient();
  const puestas: string[] = [];
  let fallo: string | undefined;
  // De diez en diez para que una tanda grande no tarde demasiado.
  for (let i = 0; i < lista.length && !fallo; i += 10) {
    await Promise.all(lista.slice(i, i + 10).map(async ({ nombre, ruta }) => {
      const { error } = await supabase.rpc("set_character_image", { p_game: juego, p_name: nombre, p_image: ruta });
      if (error) fallo = mensaje(error);
      else puestas.push(nombre);
    }));
  }
  await borrarImagenes(puestas.flatMap((n) => antes.get(n) ?? []));
  revalidatePath("/", "layout");
  return fallo ? { error: fallo } : {};
}

export async function borrarPersonaje(juego: string, nombre: string): Promise<{ error?: string }> {
  if (!esJuego(juego)) return { error: "Ese juego no existe." };
  const antes = await imagenesDe(juego, [nombre]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_character", { p_game: juego, p_name: nombre });
  if (error) return { error: mensaje(error) };
  await borrarImagenes([...antes.values()]);
  revalidatePath("/", "layout");
  return {};
}

// ---------------------------------------------------------------------
// Cruces de Mobile Legends
// ---------------------------------------------------------------------

type HeroeRone = { id: number; nombre: string };
const simple = (s: string) => clave(s).replace(/[^a-z0-9]/g, "");

/** Relaciona el número de cada héroe en el servicio con su nombre en la web. */
async function nombresRone(): Promise<HeroeRone[]> {
  const [lista, filas] = await Promise.all([heroesRone(), getFilasPersonajes("mlbb")]);
  const nuestros = new Map([...nombresDeFabrica("mlbb"), ...filas.map((f) => f.name)].map((n) => [simple(n), n]));
  return lista.flatMap(({ id, nombre }) => { const n = nuestros.get(simple(nombre)); return n ? [{ id, nombre: n }] : []; });
}

async function puedeEditarPersonajes() {
  const viewer = await getViewer();
  return !!viewer && (viewer.profile.is_admin || viewer.profile.is_designer);
}

/** Héroes cuyos cruces faltan o tienen más de 20 horas. */
export async function crucesPendientes(): Promise<{ pendientes: HeroeRone[]; error?: string }> {
  if (!(await puedeEditarPersonajes())) return { pendientes: [], error: "No tienes permiso para editar personajes." };
  try {
    const [lista, actuales] = await Promise.all([nombresRone(), getCruces("mlbb")]);
    const viejo = Date.now() - 20 * 3600 * 1000;
    return { pendientes: lista.filter((h) => { const t = actuales.datos[h.nombre]?.t; return !t || Date.parse(t) < viejo; }) };
  } catch (e) {
    return { pendientes: [], error: e instanceof Espera ? e.message : "No se pudo leer la lista de héroes." };
  }
}

export async function traerCruces(lote: HeroeRone[]): Promise<{ hechos: number; error?: string; esperar?: boolean }> {
  if (!(await puedeEditarPersonajes())) return { hechos: 0, error: "No tienes permiso para editar personajes." };
  const datos: Cruces = {};
  let fallo: string | undefined;
  try {
    const lista = new Map((await nombresRone()).map((h) => [h.id, h.nombre]));
    for (const { id } of lote.slice(0, 8)) {
      const nombre = lista.get(id);
      if (nombre) datos[nombre] = { ...(await cruceRone(id, (x) => lista.get(x))), t: new Date().toISOString() };
    }
  } catch (e) {
    fallo = e instanceof Espera ? e.message : "Llegó una respuesta que no se pudo leer.";
  }
  const hechos = Object.keys(datos).length;
  if (hechos) {
    const supabase = await createClient();
    const { error } = await supabase.rpc("merge_matchups", { p_game: "mlbb", p_data: datos });
    if (error) return { hechos: 0, error: mensaje(error) };
  }
  if (fallo) return { hechos, error: fallo, esperar: true };
  revalidatePath("/mlbb/practica");
  return { hechos };
}

// ---------------------------------------------------------------------
// Datos de Pokémon Champions
// ---------------------------------------------------------------------

/** Guarda una corrección sobre los datos del juego; con null vuelve a los originales. */
export async function guardarDatoChampions(clase: Clase, id: string, datos: object | null): Promise<{ error?: string }> {
  if (!Object.hasOwn(CLASES_DATO, clase)) return { error: "Ese dato no existe." };
  const nombre = clase === "pokemon" ? [...ORIGINAL.pokemon, ...ORIGINAL.megas].find((p) => p.id === id)?.n
    : ({ movimiento: ORIGINAL.movimientos, habilidad: ORIGINAL.habilidades, objeto: ORIGINAL.objetos } as Record<string, Record<string, { n: string }>>)[clase][id]?.n;
  if (!nombre) return { error: "Ese dato no existe." };
  const limpio = datos && limpiarEdicion(clase, datos as Record<string, unknown>, ORIGINAL);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_champions_edit", { p_kind: clase, p_id: id, p_name: nombre, p_data: limpio && Object.keys(limpio).length ? limpio : null });
  if (error) return { error: mensaje(error) };
  revalidatePath("/champions", "layout");
  return {};
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Crea o actualiza un equipo del constructor y devuelve su id. */
export async function guardarEquipoChampions(e: Equipo): Promise<{ id?: string; error?: string }> {
  if (!(await getViewer())) return { error: "Entra con tu cuenta para guardar equipos." };
  const data = limpiarEquipo(e?.data, await getBase());
  const name = typeof e?.name === "string" ? e.name.trim().slice(0, 40) : "";
  if (!name) return { error: "Ponle un nombre al equipo." };
  if (!data.length) return { error: "Agrega al menos un Pokémon." };
  const fila = { name, format: e.format === "individual" ? "individual" : "dobles", shared: e.shared === true, data };
  const supabase = await createClient();
  const consulta = typeof e.id === "string" && UUID.test(e.id) ? supabase.from("champions_teams").update(fila).eq("id", e.id) : supabase.from("champions_teams").insert(fila);
  const { data: hecha, error } = await consulta.select("id").maybeSingle();
  if (error) return { error: mensaje(error) };
  if (!hecha) return { error: "Ese equipo ya no existe. Usa «Guardar como nuevo»." };
  return { id: hecha.id as string };
}

export async function borrarEquipoChampions(id: string): Promise<{ error?: string }> {
  if (!UUID.test(id)) return { error: "Ese equipo ya no existe." };
  const supabase = await createClient();
  const { error } = await supabase.from("champions_teams").delete().eq("id", id);
  return error ? { error: mensaje(error) } : {};
}

// ---------------------------------------------------------------------
// Comunidad: Discord, Twitch y asistente
// ---------------------------------------------------------------------

export async function guardarComunidad(que: keyof Config, valor: object): Promise<{ error?: string; aviso?: string }> {
  if (!["discord", "twitch", "bot", "redes"].includes(que)) return { error: "Eso no se puede guardar." };
  const v = valor as Record<string, unknown>, limpio = limpiarConfig(que, v);
  let aviso: string | undefined;
  if (que === "discord" && typeof v.codigo === "string" && v.codigo.trim()) {
    if (!limpio) return { error: "Ese enlace no parece una invitación de Discord." };
    const s = await consultarDiscord((limpio as { codigo: string }).codigo);
    if (s === "invalida") return { error: "Discord dice que esa invitación no existe o ya venció." };
    aviso = !s ? "Guardado, pero no pudimos comprobar la invitación con Discord." : s.vence ? `Guardado: ${s.nombre}. Ojo: esta invitación vence el ${new Date(s.vence).toLocaleDateString("es", { day: "numeric", month: "long" })}. Crea una que no caduque.` : `Guardado: ${s.nombre}, ${s.miembros} miembros.`;
  }
  if (que === "redes") {
    const mala = LISTA_REDES.find((r) => typeof v[r] === "string" && (v[r] as string).trim() && !(limpio as Config["redes"])[r]);
    if (mala) return { error: `El enlace de ${REDES[mala].nombre} no lleva a ${REDES[mala].nombre}. Copia la dirección completa de la página.` };
  }
  if (que === "twitch" && Array.isArray(v.canales) && v.canales.length !== (limpio as Config["twitch"]).canales.length) return { error: "Algún canal está repetido o no es válido. Escribe solo el nombre o el enlace de Twitch." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_site_config", { p_key: que, p_value: limpio ?? {} });
  if (error) return { error: mensaje(error) };
  revalidatePath("/", "layout");
  return { aviso };
}
