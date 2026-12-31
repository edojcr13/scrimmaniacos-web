# Mantenimiento periódico

Qué revisar y cómo actualizar los datos que caducan. Lo usa la tarea programada semanal y sirve también para hacerlo a mano.

## Que siga despierta

- `vercel.json` llama a `/api/pulso` una vez al día. Lee la base para que Supabase no la pause en el plan gratuito.
- `https://www.scrimmaniacos.com/api/pulso` responde `{"ok":true}` si la base contesta y 503 si no.

## Datos que caducan

| Juego | Archivo | Qué cambia |
|---|---|---|
| HoK | `src/lib/practica/hok.ts` | Tiers, victorias, counters, héroes nuevos, `notas` (fechas y temporada) y `fuentes` |
| MLBB | `src/lib/practica/mlbb.ts` | Tiers y victorias (Mythic en adelante, 7 días), `notas` y `fuentes` |
| Champions | `src/lib/champions/datos.json` y `lista.json` | Reglamento, Pokémon permitidos, estadísticas y movimientos |

Los cruces de MLBB y las imágenes se cargan desde el panel con una cuenta de la administración, no desde aquí. Lo que la administración corrigió a mano está en las tablas `characters` y `champions_edits` y tiene prioridad: no se toca.

### HoK y MLBB

Cada tier es `[[líneas], "S|A|B|C", "Héroe 52.1, Héroe"]`. Un héroe aparece una sola vez en `tiers`. Un héroe nuevo también va en `clases`, y según corresponda en `magicos`, `sinTipo`, `frente` y `control`. Los nombres deben quedar idénticos a los que ya existen, porque de ellos dependen las imágenes y las fichas de los jugadores.

### Champions

Fuente: [smogon/pokemon-showdown](https://github.com/smogon/pokemon-showdown) (MIT). `<esbuild>` es la carpeta del paquete, por ejemplo `/opt/npm-tools/node_modules/esbuild`.

```
git clone --depth 1 https://github.com/smogon/pokemon-showdown <carpeta>
node scripts/champions/compilar.cjs <carpeta> <esbuild>
node scripts/champions/generar.cjs <carpeta> <reglamento> <fecha del último commit>
```

Si el generador avisa de movimientos, habilidades u objetos sin descripción, se escriben en los `.es.txt` con el mismo estilo y se repite. `git diff --stat` muestra si algo cambió.

## Antes de publicar

1. Rama `claude/meta-AAAA-MM-DD` y PR con las fuentes y un resumen de los cambios.
2. Esperar el estado de Vercel en el commit (`gh api repos/edojcr13/scrimmaniacos-web/commits/<sha>/status`): ahí se compila y se comprueban los tipos.
3. Tras publicar, comprobar que abren `/`, `/en-vivo` y `/api/pulso`, y que `/hok/practica` lleva a `/login?next=%2Fhok%2Fpractica`. Las secciones de cada juego piden cuenta: es lo esperado, no un fallo. Sin cuenta no se ven sus páginas, así que los datos se comprueban antes de publicar.
