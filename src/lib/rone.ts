import type { Cruce } from "./catalogo";

/**
 * Estadísticas de Mobile Legends desde Rone Arena API (https://arena.rone.dev), gratuita para
 * proyectos de comunidad sin ingresos. Pide mostrar el crédito e ir de a una consulta por vez.
 */
const SERVIDORES = ["https://arena.rone.dev/api", "https://arena.fastapicloud.dev/api"];

export class Espera extends Error {}

async function pedir(ruta: string, segundos: number): Promise<unknown> {
  let limite = false;
  for (const s of SERVIDORES) {
    try {
      const r = await fetch(s + ruta, {
        headers: { accept: "application/json", "user-agent": "ScrimManiacos/1.0 (https://www.scrimmaniacos.com; scrimmaniacos@gmail.com)" },
        next: { revalidate: segundos }, signal: AbortSignal.timeout(12000),
      });
      if (r.ok) {
        const j = (await r.json()) as { code?: number };
        if (j?.code === 0) return j;
      }
      if (r.status === 429) limite = true;
    } catch { /* se prueba con el otro servidor */ }
  }
  throw new Espera(limite ? "El servicio de estadísticas pide esperar unos minutos." : "El servicio de estadísticas no responde ahora.");
}

type Lista = { data: { records: { data: { hero_id: number; hero: { data: { name: string } } } }[] } };

/** Todos los héroes del juego con el número que usa el servicio. */
export async function heroesRone(): Promise<{ id: number; nombre: string }[]> {
  const j = (await pedir("/heroes?size=200&index=1&order=asc", 21600)) as Lista;
  return j.data.records.map(({ data }) => ({ id: data.hero_id, nombre: data.hero.data.name }));
}

type Rival = { heroid: number; increase_win_rate: number };
type Respuesta = { data: { records: { data: { sub_hero?: Rival[]; sub_hero_last?: Rival[] } }[] } };

/**
 * increase_win_rate es cuánto cambia la victoria del héroe consultado frente a cada rival:
 * si sube, él castiga al rival; si baja, el rival lo castiga.
 */
export function leerCruce(j: unknown, nombreDe: (id: number) => string | undefined): Cruce {
  const d = (j as Respuesta).data?.records?.[0]?.data;
  const rivales = [...(d?.sub_hero ?? []), ...(d?.sub_hero_last ?? [])].filter((r) => Math.abs(r.increase_win_rate) >= 0.01);
  const elegir = (signo: 1 | -1) => [...new Set(
    rivales.filter((r) => r.increase_win_rate * signo > 0)
      .sort((a, b) => (b.increase_win_rate - a.increase_win_rate) * signo)
      .flatMap((r) => nombreDe(r.heroid) ?? []),
  )];
  return { por: elegir(-1), contra: elegir(1) };
}

export async function cruceRone(id: number, nombreDe: (id: number) => string | undefined): Promise<Cruce> {
  return leerCruce(await pedir(`/heroes/${id}/counters?days=7&rank=mythic`, 3600), nombreDe);
}
