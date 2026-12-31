"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { cambiarDisenador, cambiarStaff } from "@/app/acciones";
import Avatar from "@/components/Avatar";
import LocalTime from "@/components/LocalTime";
import SubmitButton from "@/components/SubmitButton";
import { clave } from "@/lib/catalogo";
import { csv, descargar, xlsx, type Hoja } from "@/lib/hoja";
import { JUEGOS, LISTA_JUEGOS } from "@/lib/labels";
import type { Juego } from "@/lib/types";

type Ficha = {
  juego: Juego; linea: string | null; id_juego: string | null; clan: string | null; busca: boolean; partidas: number | null; victorias: number | null;
  partidas_temporada: number | null; victorias_temporada: number | null; personajes: string[];
};
export type Registrado = {
  id: string; nombre: string; usuario: string | null; avatar: string | null; pais: string | null; registro: string; ultima: string | null; correo: string | null; entra_con: string[];
  dueno: boolean; staff: boolean; apariencia: boolean; discord: string | null; whatsapp: string | null; whatsapp_registro: string | null; discord_registro: string | null; correo_registro: string | null; novedades: boolean | null; novedades_desde: string | null; equipos: { nombre: string; juego: Juego }[]; fichas: Ficha[];
};

const CUENTA: Record<string, string> = { google: "Google", discord: "Discord", twitch: "Twitch" };
const permiso = (p: Registrado) => (p.dueno ? "Dueño" : [p.staff && "Staff", p.apariencia && "Apariencia"].filter(Boolean).join(", "));
const cuentas = (p: Registrado) => p.entra_con.map((x) => CUENTA[x] ?? x).join(", ");
/** El número del registro solo le llega al dueño; el resto ve el del perfil público. */
const numero = (p: Registrado) => p.whatsapp_registro ?? p.whatsapp;
const discord = (p: Registrado) => p.discord_registro ?? p.discord;
/** El correo que dejó al registrarse, si no es el de su cuenta. */
const otroCorreo = (p: Registrado) => (p.correo_registro?.toLowerCase() === p.correo?.toLowerCase() ? null : p.correo_registro);
const fecha = (s: string | null) => (s ? new Date(s) : null);
const juego = (j: Juego) => JUEGOS[j]?.corto ?? j;
const linea = (f: Ficha) => (f.linea ? (JUEGOS[f.juego]?.roles[f.linea] ?? f.linea) : "");

function hojas(l: Registrado[], esDueno: boolean): Hoja[] {
  return [
    {
      nombre: "Personas",
      columnas: ["Nombre", "Usuario", ...(esDueno ? ["Correo", "Otro correo"] : []), "Entra con", "País", "Discord", "WhatsApp", ...(esDueno ? ["Acepta novedades", "Aceptó el"] : []), "Se registró", "Última entrada", ...LISTA_JUEGOS.map((j) => `Ficha de ${juego(j)}`), "Equipos", "Permisos"],
      filas: l.map((p) => [p.nombre, p.usuario, ...(esDueno ? [p.correo, otroCorreo(p)] : []), cuentas(p), p.pais, discord(p), numero(p), ...(esDueno ? [p.novedades ? "Sí" : "No", fecha(p.novedades_desde)] : []), fecha(p.registro), fecha(p.ultima), ...LISTA_JUEGOS.map((j) => (p.fichas.some((f) => f.juego === j) ? "Sí" : "No")), p.equipos.map((e) => `${e.nombre} (${juego(e.juego)})`).join(", "), permiso(p)]),
    },
    {
      nombre: "Fichas",
      columnas: ["Nombre", "Usuario", "Juego", "Línea", "ID en el juego", "Clan", "Partidas", "% victorias", "Partidas temporada", "% victorias temporada", "Personajes", "Busca equipo"],
      filas: l.flatMap((p) => p.fichas.map((f) => [p.nombre, p.usuario, juego(f.juego), linea(f), f.id_juego, f.clan, f.partidas, f.victorias, f.partidas_temporada, f.victorias_temporada, f.personajes.join(", "), f.busca ? "Sí" : "No"])),
    },
  ];
}

export default function ListaUsuarios({ lista, esDueno }: { lista: Registrado[]; esDueno: boolean }) {
  const [q, setQ] = useState(""), [filtro, setFiltro] = useState("");
  const vistos = useMemo(() => {
    const k = clave(q);
    return lista.filter((p) => (!k || [p.nombre, p.usuario, p.correo, p.correo_registro, discord(p), numero(p), p.pais, ...p.fichas.flatMap((f) => [f.id_juego, f.clan])].some((x) => x && clave(x).includes(k)))
      && (!filtro || (filtro === "novedades" ? !!p.novedades : filtro === "sin" ? !p.fichas.length : filtro === "staff" ? !!permiso(p) : p.fichas.some((f) => f.juego === filtro))));
  }, [lista, q, filtro]);
  const nombre = () => { const d = new Date(); return `scrim-maniacos-registrados-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  const boton = (p: Registrado, que: "staff" | "apariencia") => {
    const tiene = p[que], accion = que === "staff" ? "administración" : "apariencia";
    return (
      <form action={que === "staff" ? cambiarStaff : cambiarDisenador}>
        <input type="hidden" name="desde" value="usuarios" /><input type="hidden" name="user_id" value={p.id} /><input type="hidden" name={que === "staff" ? "staff" : "permiso"} value={tiene ? "no" : "si"} />
        <SubmitButton className={`${tiene ? "btn-peligro" : "btn-secundario"} px-3 py-1.5 text-xs`} confirmar={tiene ? `¿Quitar el permiso de ${accion} a ${p.nombre}?` : `¿Dar permiso de ${accion} a ${p.nombre}?`}>
          {que === "staff" ? (tiene ? "Quitar staff" : "Hacer staff") : tiene ? "Quitar apariencia" : "Dar apariencia"}
        </SubmitButton>
      </form>
    );
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1 sm:max-w-xs"><label className="label" htmlFor="q">Buscar</label><input id="q" type="search" className="input" placeholder={esDueno ? "Nombre, usuario, correo o ID" : "Nombre, usuario o ID"} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div><label className="label" htmlFor="filtro">Mostrar</label><select id="filtro" className="input" value={filtro} onChange={(e) => setFiltro(e.target.value)}><option value="">Todos</option>{esDueno && <option value="novedades">Aceptan novedades</option>}{LISTA_JUEGOS.map((j) => <option key={j} value={j}>Con ficha de {juego(j)}</option>)}<option value="sin">Sin ninguna ficha</option><option value="staff">Con permisos</option></select></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primario" disabled={!vistos.length} onClick={() => descargar(xlsx(hojas(vistos, esDueno)), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", `${nombre()}.xlsx`)}>Descargar Excel</button>
          <button type="button" className="btn-secundario" disabled={!vistos.length} onClick={() => descargar(csv(hojas(vistos, esDueno)[0]), "text/csv;charset=utf-8", `${nombre()}.csv`)}>Descargar CSV</button>
        </div>
      </div>
      <p role="status" className="mb-4 text-sm text-suave">{vistos.length === lista.length ? (lista.length === 1 ? "1 persona" : `${lista.length} personas`) : `${vistos.length} de ${lista.length} personas. La descarga lleva solo estas.`}</p>
      <ul className="card divide-y divide-borde">
        {vistos.map((p) => (
          <li key={p.id} className="grid gap-x-6 gap-y-3 p-4 text-sm lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.2fr)_8.5rem]">
            <div className="flex min-w-0 gap-3">
              <Avatar src={p.avatar} nombre={p.nombre} size={40} />
              <div className="min-w-0">
                <Link href={`/jugadores/${p.id}`} className="text-base font-semibold wrap-anywhere hover:text-acento">{p.nombre}</Link>
                <p className="text-suave wrap-anywhere">{[p.usuario && `@${p.usuario}`, p.pais].filter(Boolean).join(", ") || "Sin usuario ni país"}</p>
                {p.correo && <p className="text-suave wrap-anywhere">{p.correo}</p>}
                {otroCorreo(p) && <p className="text-suave wrap-anywhere">{otroCorreo(p)}</p>}
                {permiso(p) && <p className="font-semibold text-acento">{permiso(p)}</p>}
              </div>
            </div>
            <div className="min-w-0 text-suave">
              <p>Se registró: <LocalTime iso={p.registro} conHora={false} /></p>
              {p.ultima && <p>Última entrada: <LocalTime iso={p.ultima} conHora={false} /></p>}
              <p>Entra con {cuentas(p) || "su cuenta"}</p>
              {discord(p) && <p className="wrap-anywhere">Discord: {discord(p)}</p>}
              {numero(p) && <p>WhatsApp: <a href={`https://wa.me/${numero(p)!.slice(1)}`} target="_blank" rel="noreferrer" className="text-acento hover:underline">{numero(p)}</a></p>}
              {esDueno && <p>{p.novedades ? "Acepta novedades" : "No aceptó novedades"}</p>}
            </div>
            <div className="min-w-0">
              {p.fichas.length ? <ul className="space-y-1">{p.fichas.map((f) => <li key={f.juego} className="wrap-anywhere"><strong>{juego(f.juego)}</strong><span className="text-suave">{[linea(f), f.id_juego && `ID ${f.id_juego}`, f.partidas !== null && `${f.partidas} partidas`, f.victorias !== null && `${f.victorias} % de victorias`].filter(Boolean).map((x) => `, ${x}`).join("")}</span></li>)}</ul> : <p className="text-suave">Sin fichas todavía</p>}
              {p.equipos.length > 0 && <p className="mt-1 text-suave wrap-anywhere">Equipos: {p.equipos.map((e) => e.nombre).join(", ")}</p>}
            </div>
            {esDueno && !p.dueno && <div className="flex flex-wrap items-start gap-2 lg:flex-col">{boton(p, "staff")}{boton(p, "apariencia")}</div>}
          </li>
        ))}
        {!vistos.length && <li className="p-6 text-center text-suave">Nadie coincide con esa búsqueda.</li>}
      </ul>
    </div>
  );
}
