/** Crea archivos de Excel (.xlsx) y CSV en el navegador, sin dependencias. */
export type Celda = string | number | Date | null | undefined;
export type Hoja = { nombre: string; columnas: string[]; filas: Celda[][] };

const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const letra = (i: number): string => (i < 26 ? "" : letra(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
/** Día de Excel en la hora local de quien exporta. */
const dia = (d: Date) => (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) - Date.UTC(1899, 11, 30)) / 86400000;

function contenido(h: Hoja) {
  const celda = (v: Celda, r: number, c: number, estilo = 0) => {
    const ref = letra(c) + r;
    if (v === null || v === undefined || v === "") return "";
    if (v instanceof Date) return `<c r="${ref}" s="2"><v>${dia(v)}</v></c>`;
    if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${estilo ? ` s="${estilo}"` : ""}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  };
  const ancho = h.columnas.map((t, c) => Math.min(45, Math.max(t.length, ...h.filas.map((f) => (f[c] instanceof Date ? 16 : String(f[c] ?? "").length))) + 3));
  const filas = [h.columnas, ...h.filas].map((f, i) => `<row r="${i + 1}">${f.map((v, c) => celda(v, i + 1, c, i ? 0 : 1)).join("")}</row>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${ancho.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${filas}</sheetData><autoFilter ref="A1:${letra(h.columnas.length - 1)}${h.filas.length + 1}"/></worksheet>`;
}

const TABLA = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = TABLA[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** Un zip sin comprimir: basta para que Excel lo abra. */
function zip(archivos: [string, string][]): Uint8Array<ArrayBuffer> {
  const t = new TextEncoder(), partes: Uint8Array[] = [], indice: Uint8Array[] = [];
  let pos = 0;
  const cab = (firma: number, campos: [number, 2 | 4][]) => { const b = new DataView(new ArrayBuffer(4 + campos.reduce((n, [, w]) => n + w, 0))); b.setUint32(0, firma, true); let p = 4; for (const [v, w] of campos) { if (w === 2) b.setUint16(p, v, true); else b.setUint32(p, v, true); p += w; } return new Uint8Array(b.buffer); };
  for (const [nombre, texto] of archivos) {
    const n = t.encode(nombre), d = t.encode(texto), comun: [number, 2 | 4][] = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [crc(d), 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    const c = cab(0x04034b50, comun);
    indice.push(cab(0x02014b50, [[20, 2], ...comun, [0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]]), n);
    partes.push(c, n, d);
    pos += c.length + n.length + d.length;
  }
  const largo = indice.reduce((a, b) => a + b.length, 0);
  const todo = [...partes, ...indice, cab(0x06054b50, [[0, 2], [0, 2], [archivos.length, 2], [archivos.length, 2], [largo, 4], [pos, 4], [0, 2]])];
  const r = new Uint8Array(todo.reduce((a, b) => a + b.length, 0));
  let p = 0;
  for (const b of todo) { r.set(b, p); p += b.length; }
  return r;
}

export function xlsx(hojas: Hoja[]) {
  const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", P = "http://schemas.openxmlformats.org/package/2006", C = "application/vnd.openxmlformats-officedocument.spreadsheetml", I = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip([
    ["[Content_Types].xml", `${I}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${C}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${C}.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${C}.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `${I}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${I}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${hojas.map((h, i) => `<sheet name="${xml(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${I}<Relationships xmlns="${P}/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${hojas.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${I}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy hh:mm"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...hojas.map((h, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, contenido(h)]),
  ]);
}

export function csv(h: Hoja) {
  const c = (v: Celda) => {
    let s = v instanceof Date ? `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")} ${String(v.getHours()).padStart(2, "0")}:${String(v.getMinutes()).padStart(2, "0")}` : String(v ?? "");
    // Un texto escrito por un jugador no debe ejecutarse como fórmula al abrir el archivo.
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s) && !/^\+\d+$/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\ufeff" + [h.columnas, ...h.filas].map((f) => f.map(c).join(",")).join("\r\n");
}

export function descargar(datos: BlobPart, tipo: string, nombre: string) {
  const url = URL.createObjectURL(new Blob([datos], { type: tipo })), a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
