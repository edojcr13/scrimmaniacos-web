/**
 * Compila lo que hace falta de Pokémon Showdown sin instalar sus dependencias.
 *   node scripts/champions/compilar.cjs <carpeta de pokemon-showdown> [ruta de esbuild]
 */
const fs = require("fs"), path = require("path");
const PS = path.resolve(process.argv[2]), es = require(process.argv[3] ?? "esbuild");
const ts = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? ts(path.join(d, f.name)) : /\.ts$/.test(f.name) && !/\.d\.ts$/.test(f.name) ? [path.join(d, f.name)] : []));
es.buildSync({ entryPoints: ["sim", "lib", "data", "config"].flatMap((d) => ts(path.join(PS, d))), outdir: path.join(PS, "dist"), outbase: PS, format: "cjs", platform: "node", target: "node20", logLevel: "error" });
// La única dependencia externa del simulador que se carga al leer datos.
const s = path.join(PS, "node_modules/ts-chacha20");
if (!fs.existsSync(s)) { fs.mkdirSync(s, { recursive: true }); fs.writeFileSync(s + "/index.js", "exports.Chacha20 = class {};"); }
