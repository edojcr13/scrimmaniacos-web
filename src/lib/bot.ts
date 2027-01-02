import { datosMoba, clave } from "@/lib/catalogo";
import { defensas, enfrentar, naturalezasUtiles, objetosUtiles, roles, sinergias } from "@/lib/champions/ficha";
import { getBase } from "@/lib/champions/servidor";
import { LISTA_REDES, REDES, urlDiscord } from "@/lib/comunidad";
import { JUEGOS, LISTA_JUEGOS } from "@/lib/labels";
import { TIPOS, eficacia, type Tipo } from "@/lib/practica/pokemon";
import { getConfig, getEnVivo } from "@/lib/supabase/comunidad";
import { getCruces, getFilasPersonajes } from "@/lib/supabase/personajes";
import { createClient } from "@/lib/supabase/server";
import type { Juego } from "@/lib/types";

/** Asistente sin inteligencia artificial: busca el tema de la pregunta y responde con datos de la web. */
export type Enlace = { t: string; u: string };
export type Respuesta = { t: string; enlaces?: Enlace[] };

const VACIAS = new Set("a al algo ante aqui como con cual cuales cuando de del desde donde e el ella en es esa ese eso esta este esto hay la las le lo los me mi mis muy no o para pero por porque puede puedo que quien quiero se ser si sin sobre son soy su sus te tengo tiene tu un una unos y ya yo hola buenas favor gracias".split(" "));
const raiz = (p: string) => p.replace(/(es|s)$/, "");
const palabras = (s: string) => clave(s).replace(/[^a-z0-9ñ' .-]/g, " ").split(/[\s.]+/).filter(Boolean);
const utiles = (s: string) => [...new Set(palabras(s).filter((p) => !VACIAS.has(p) && p.length > 1).map(raiz))];
const y = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} y ${a.at(-1)}`);

export function juegoDe(q: string, ruta: string): Juego | null {
  const t = ` ${palabras(q).join(" ")} `;
  if (/ (pokemon|pokemones|champions|poke) /.test(t)) return "champions";
  if (/ (hok|honor|kings) /.test(t)) return "hok";
  if (/ (mlbb|mobile|legends|ml) /.test(t)) return "mlbb";
  return LISTA_JUEGOS.find((j) => ruta === `/${j}` || ruta.startsWith(`/${j}/`)) ?? null;
}
const abrir = (sec: string, texto: string, j: Juego | null): Enlace[] => (j ? [j] : LISTA_JUEGOS).map((x) => ({ t: `${texto} de ${JUEGOS[x].corto}`, u: `/${x}/${sec}` }));

type Tema = { k: string; r: (j: Juego | null) => Respuesta | Promise<Respuesta> };
const TEMAS: Tema[] = [
  { k: "torneo torneos inscribir inscribirme inscripcion inscripciones copa competir bracket", r: async (j) => {
    const supabase = await createClient();
    let c = supabase.from("tournaments").select("id, name, game").eq("status", "inscripciones");
    if (j) c = c.eq("game", j);
    const { data } = await c.order("created_at", { ascending: false }).limit(5), l = (data ?? []) as { id: string; name: string; game: Juego }[];
    const como = "Entra con tu cuenta, abre el torneo y pulsa Inscribirme. Si es por equipos, inscribe el capitán o el subcapitán; con menos de 5 jugadores quedan preinscritos.";
    return l.length ? { t: `Hay ${l.length === 1 ? "un torneo" : `${l.length} torneos`} con inscripciones abiertas. ${como}`, enlaces: l.map((x) => ({ t: `${x.name} (${JUEGOS[x.game].corto})`, u: `/torneos/${x.id}` })) } : { t: `Ahora no hay inscripciones abiertas${j ? ` de ${JUEGOS[j].corto}` : ""}. Cuando abran: ${como.charAt(0).toLowerCase() + como.slice(1)}`, enlaces: abrir("torneos", "Torneos", j) };
  } },
  { k: "resultado resultados reportar reporto marcador confirmar disputa gane perdi rival mintio", r: () => ({ t: "Abre tu llave, elige quién ganó cada ronda y sube la captura. Al completarse, tu rival confirma; si no responde a tiempo queda confirmado solo, y si no está de acuerdo lo revisa un administrador. En la misma llave tienes el chat con tu rival y el botón para llamar a un administrador.", enlaces: [{ t: "Mis llaves", u: "/mis-llaves" }] }) },
  { k: "scrim scrims amistoso amistosa practicar rival partida aceptar publicar bo1 bo3 bo5", r: (j) => ({ t: "En Scrims ves quién busca rival y pulsas Aceptar, o publicas la tuya con fecha y número de partidas. En HoK y MLBB necesitas un equipo; en Champions basta con tu cuenta.", enlaces: abrir("scrims", "Scrims", j) }) },
  { k: "registrar registrarme registro cuenta entrar login sesion iniciar contraseña google twitch gmail crear", r: () => ({ t: "Pulsa Entrar y elige Google, Discord o Twitch. No creas ninguna contraseña nueva. La primera vez te pedimos un contacto privado: WhatsApp, Discord o correo. Necesitas tu cuenta para ver las secciones de cada juego. Usa siempre la misma cuenta para no terminar con dos perfiles.", enlaces: [{ t: "Entrar", u: "/login" }] }) },
  { k: "perfil nick apodo foto avatar pais editar cambiar nombre whatsapp", r: () => ({ t: "En Mi perfil cambias tu nick, tu foto, tu país y tu contacto.", enlaces: [{ t: "Mi perfil", u: "/perfil" }] }) },
  { k: "ficha estadistica estadisticas publicar busco equipo jugadores main reclutar buscando", r: (j) => ({ t: "Publica tu ficha con tus partidas, victorias y personajes, y marca «Estoy buscando equipo» para que te encuentren. En Jugadores puedes filtrar a quienes buscan equipo.", enlaces: abrir("jugadores", "Jugadores", j) }) },
  { k: "equipo crear unirme unir clan capitan codigo invitar integrantes titular suplente escuadra quinteta", r: (j) => ({ t: "En Equipos creas el tuyo, subes su imagen y quedas como capitán. Buscas a tu subcapitán y hasta 6 jugadores por nombre, nick o correo, y cada uno confirma desde su perfil. Todos deben estar registrados, y solo puedes estar en un equipo por juego.", enlaces: abrir("equipos", "Equipos", j) }) },
  { k: "ranking punto puntos posicion titulo tabla ganar", r: (j) => ({ t: "Cada serie ganada en un torneo oficial suma 3 puntos y cada título suma 10. Avanzar sin jugar no suma. Hay ranking por torneo, por juego y uno de toda la comunidad.", enlaces: abrir("ranking", "Ranking", j) }) },
  { k: "draft pick ban bans baneo simulador practica entrenar tier tiers meta mejor mejores fuerte fuertes", r: async (j) => {
    if (j === "hok" || j === "mlbb") {
      const l = datosMoba(j, await getFilasPersonajes(j)).heroes.filter((h) => h.tier === "S").sort((a, b) => (b.wr ?? 0) - (a.wr ?? 0)).slice(0, 8);
      if (l.length) return { t: `Los más fuertes de ${JUEGOS[j].corto} ahora (tier S): ${y(l.map((h) => h.n + (h.wr ? ` ${h.wr} %` : "")))}. En Práctica simulas el draft con sugerencias según lo que elige el rival.`, enlaces: abrir("practica", "Práctica", j) };
    }
    return { t: j === "champions" ? "En Práctica pones tus seis Pokémon y los del rival, y te dice a quién llevar." : "En Práctica simulas picks y bans y ves sugerencias según lo que elige el rival, con el tier de cada héroe.", enlaces: abrir("practica", "Práctica", j) };
  } },
  { k: "analizar analista analisis puntaje puntajes estrategia mejorar equipo bueno iniciar empezar primero", r: () => ({ t: "En el Constructor, arma tu equipo y pulsa «Analizar equipo». Te explica de qué trata, a quién sacar primero y qué cambios lo mejoran. Los puntajes dicen qué tan bien armado está, no quién gana.", enlaces: [{ t: "Abrir el Constructor", u: "/champions/constructor" }] }) },
  { k: "calculadora calcular daño dano golpe golpes quita derrotar cuanto pega potencial inmediato", r: () => ({ t: "En la Calculadora eliges quién ataca y quién recibe, y ves cuánta vida quita cada ataque y en cuántos golpes lo derrota. También te dice qué objetos, climas o aliados suben ese daño. Entra con tu cuenta para usarla.", enlaces: [{ t: "Abrir la Calculadora", u: "/champions/calculadora" }] }) },
  { k: "constructor armar team builder construir objeto naturaleza habilidad movimiento movimientos configuracion mega megaevolucion seis", r: () => ({ t: "En el Constructor eliges tus seis Pokémon. El botón «Sugerir configuración» te llena objeto, movimientos, naturaleza y puntos, y la página avisa de lo que choca y de lo que combina.", enlaces: [{ t: "Abrir el Constructor", u: "/champions/constructor" }, { t: "Fichas de Pokémon", u: "/champions/fichas" }] }) },
  { k: "redes sociales instagram insta ig tiktok facebook fb youtube seguir seguirlos", r: async () => { const { redes } = await getConfig(), m = LISTA_REDES.filter((r) => redes[r]); return m.length ? { t: "Síguenos en nuestras redes oficiales:", enlaces: m.map((r) => ({ t: REDES[r].nombre, u: redes[r]! })) } : { t: "Todavía no hay redes cargadas en la web." }; } },
  { k: "discord dc voz hablar comunicar comunicacion comunidad servidor grupo chat ayuda soporte", r: async () => { const { discord } = await getConfig(); return discord ? { t: "El Discord oficial es el lugar para hablar, coordinar partidas y pedir ayuda al staff.", enlaces: [{ t: "Entrar al Discord", u: urlDiscord(discord.codigo) }] } : { t: "Pronto pondremos aquí el enlace de nuestro Discord oficial." }; } },
  { k: "vivo transmision transmisiones stream streaming directo caster casters ver twitch transmiten transmite transmitir transmitiendo", r: async () => { const c = await getEnVivo(), v = c.filter((x) => x.vivo); return { t: v.length ? `Ahora mismo transmite ${y(v.map((x) => x.nota || x.canal))}.` : "Ahora nadie está transmitiendo. Cuando un caster empiece, verás un punto rojo en el menú.", enlaces: c.length ? [{ t: "Ir a En vivo", u: "/en-vivo" }] : undefined }; } },
  { k: "privacidad datos borrar eliminar correo", r: () => ({ t: "En la política de privacidad explicamos qué datos guardamos, quién los ve y cómo borrar tu cuenta.", enlaces: [{ t: "Política de privacidad", u: "/privacidad" }] }) },
];

/** Nombres que también son palabras comunes: solo cuentan si la pregunta habla de personajes. */
const COMUNES = new Set(["estes", "ata", "luna", "joy", "chicha", "alice", "angela", "cici", "nana", "irithel", "harley", "bruno", "arthur", "athena"]);
const PISTAS = /\b(counter|counters|contra|gana|ganarle|heroe|tier|debil|debilidad|vencer|jugar|pickear|banear|sirve)\b/;

/** Personajes nombrados en un texto, sin contar un nombre dentro de otro más largo. */
export function mencionados<T extends { n: string }>(texto: string, l: T[]): T[] {
  let t = ` ${clave(texto).replace(/[^a-z0-9ñ'’.& -]/g, " ").replace(/\s+/g, " ").trim()} `;
  const pista = PISTAS.test(t) || palabras(texto).length <= 3;
  return [...l].sort((a, b) => b.n.length - a.n.length).filter((x) => {
    const k = clave(x.n);
    if (!t.includes(` ${k} `) || (!pista && (COMUNES.has(k) || k.length <= 3))) return false;
    t = t.replaceAll(` ${k} `, " · ");
    return true;
  });
}

async function personaje(q: string, j: Juego | null): Promise<Respuesta | null> {
  const lisa = ` ${clave(q).replace(/[^a-z0-9ñ'’.& -]/g, " ").replace(/\s+/g, " ").trim()} `, corta = palabras(q).length <= 2, pista = PISTAS.test(lisa);
  const cabe = (n: string) => { const k = clave(n); return lisa.includes(` ${k} `) && (corta || pista || !(COMUNES.has(k) || k.length <= 3)); };
  const mejor = <T extends { n: string }>(l: T[]) => l.filter((x) => cabe(x.n)).sort((a, b) => b.n.length - a.n.length)[0];

  if (j !== "hok" && j !== "mlbb") {
    const b = await getBase(), g = mejor(b.megas), p = g ? b.pokemon.find((x) => x.id === g.de) : mejor(b.pokemon);
    if (p) {
      const e = g ?? p, d = defensas(e.t), r = roles(e, p.m, b).slice(0, 3).map((x) => x.titulo.toLowerCase()), { amenazas } = enfrentar(e, p.m, b);
      const ficha = [{ t: `Ficha de ${p.n}`, u: `/champions/fichas/${p.id}` }];
      if (/ (objetos?|items?|equipar|equipo le) /.test(lisa)) { const o = objetosUtiles(p, b).slice(0, 3); if (o.length) return { t: `Objetos que le sirven a ${p.n}:\n${o.map((x) => `${x.titulo}: ${x.porque}`).join("\n")}`, enlaces: ficha }; }
      if (/ naturalezas? /.test(lisa)) { const o = naturalezasUtiles(e, b); if (o.length) return { t: `Naturalezas que le sirven a ${e.n}:\n${o.map((x) => `${x.titulo}: ${x.porque}`).join("\n")}`, enlaces: ficha }; }
      if (/ (combina|combinar|sinergia|sinergias|companero|acompanar|juntar) /.test(lisa)) { const o = sinergias(p, b).slice(0, 3); if (o.length) return { t: o.map((x) => x.porque).join("\n"), enlaces: ficha }; }
      return {
        t: `${e.n} es de tipo ${y(e.t)}. ${d["4"].length ? `Recibe el cuádruple de ${y(d["4"])}. ` : ""}${d["2"].length ? `Recibe el doble de ${y(d["2"])}. ` : ""}${r.length ? `Funciones: ${r.join(", ")}. ` : ""}${amenazas.length ? `Lo complican ${y(amenazas.slice(0, 3).map((x) => x.n))}.` : ""}`.trim(),
        enlaces: [{ t: `Ficha de ${p.n}`, u: `/champions/fichas/${p.id}` }],
      };
    }
  }
  for (const x of (["hok", "mlbb"] as const).filter((x) => !j || j === x)) {
    const [filas, cruces] = await Promise.all([getFilasPersonajes(x), getCruces(x)]);
    const h = mejor(datosMoba(x, filas, cruces.datos).heroes);
    if (!h) continue;
    const lineas = h.l.map((l) => JUEGOS[x].roles[l] ?? l);
    return {
      t: `${h.n} (${JUEGOS[x].corto}) juega en ${y(lineas)}${/^[SABCD]$/.test(h.tier) ? ` y está en tier ${h.tier}` : ""}${h.wr ? `, con ${h.wr} % de victorias` : ""}. ${h.por.length ? `Lo castigan ${y(h.por.slice(0, 5))}. ` : ""}${h.contra.length ? `Castiga a ${y(h.contra.slice(0, 5))}.` : ""}${!h.por.length && !h.contra.length ? "Todavía no tenemos sus counters." : ""}`.trim(),
      enlaces: [{ t: `Práctica de ${JUEGOS[x].corto}`, u: `/${x}/practica` }],
    };
  }
  return null;
}

function tipo(q: string): Respuesta | null {
  const p = new Set(palabras(q)), t = TIPOS.find((x) => p.has(clave(x)));
  if (!t || !["tipo", "tipos", "debil", "debiles", "debilidad", "contra", "fuerte", "eficaz", "resiste", "vence", "gana", "dano"].some((x) => p.has(x))) return null;
  const pega = TIPOS.filter((x) => eficacia(t, [x]) > 1), d = defensas([t] as Tipo[]);
  return { t: `Los ataques de tipo ${t} golpean fuerte a ${pega.length ? y(pega) : "ninguno"}. Un Pokémon de tipo ${t} es débil a ${y(d["2"])}${d["0.5"].length ? ` y resiste ${y(d["0.5"])}` : ""}${d["0"].length ? `. No le afecta ${y(d["0"])}` : ""}.`, enlaces: [{ t: "Ver fichas de Pokémon", u: "/champions/fichas" }] };
}

export async function responder(q: string, ruta: string): Promise<Respuesta> {
  const { bot, discord } = await getConfig(), u = utiles(q), j = juegoDe(q, ruta);
  if (!u.length) return { t: /hola|buenas|hey/.test(clave(q)) ? bot.saludo : /gracias/.test(clave(q)) ? "¡De nada! Suerte en la arena." : "Escríbeme tu duda con un poco más de detalle." };

  // Primero, lo que escribió la administración.
  const propia = bot.propias.map((x) => { const k = utiles(x.p), n = k.filter((p) => u.includes(p)).length; return { x, n, v: k.length ? n / k.length : 0 }; }).filter((x) => x.v >= 0.6).sort((a, b) => b.v - a.v || b.n - a.n)[0];
  if (propia) return { t: propia.x.r };

  const temas = TEMAS.map((t) => ({ t, n: utiles(t.k).filter((p) => u.includes(p)).length })).sort((a, b) => b.n - a.n);
  const quien = (await personaje(q, j)) ?? tipo(q);
  if (quien) return quien;
  if (temas[0].n) return temas[0].t.r(j);
  return { t: "No tengo una respuesta segura para eso. Prueba con otras palabras" + (discord ? " o pregunta en nuestro Discord: ahí te ayuda el staff." : "."), enlaces: discord ? [{ t: "Preguntar en Discord", u: urlDiscord(discord.codigo) }] : undefined };
}
