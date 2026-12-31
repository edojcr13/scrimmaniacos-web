/** Código de país para cada opción: [ISO, nombre, prefijo]. */
export const PREFIJOS: [string, string, string][] = [
  ["AR", "Argentina", "+54"], ["BO", "Bolivia", "+591"], ["BR", "Brasil", "+55"], ["CL", "Chile", "+56"], ["CO", "Colombia", "+57"],
  ["CR", "Costa Rica", "+506"], ["CU", "Cuba", "+53"], ["EC", "Ecuador", "+593"], ["SV", "El Salvador", "+503"], ["ES", "España", "+34"],
  ["US", "Estados Unidos, Puerto Rico o Rep. Dominicana", "+1"], ["GT", "Guatemala", "+502"], ["HN", "Honduras", "+504"], ["MX", "México", "+52"],
  ["NI", "Nicaragua", "+505"], ["PA", "Panamá", "+507"], ["PY", "Paraguay", "+595"], ["PE", "Perú", "+51"], ["UY", "Uruguay", "+598"], ["VE", "Venezuela", "+58"],
];
/** «Otro país»: el código va escrito en el propio número. */
export const OTRO = "+";

/** Número internacional (+51999999999), o null si no es válido. Acepta que repitan el código del país. */
export function unirNumero(prefijo: string, numero: string): string | null {
  if (prefijo !== OTRO && !PREFIJOS.some((p) => p[2] === prefijo)) return null;
  const limpio = numero.replace(/[\s().-]/g, "").replace(/^00/, "+");
  if (!/^\+?\d+$/.test(limpio)) return null;
  // «51999888777»: ya trae el código aunque falte el +. En Brasil el 55 también es un código de ciudad de 11 cifras.
  const conCodigo = prefijo !== OTRO && limpio.startsWith(prefijo.slice(1)) && limpio.length >= (prefijo === "+55" ? 12 : 11);
  const entero = limpio.startsWith("+") ? limpio : conCodigo ? `+${limpio}` : prefijo + limpio.replace(/^0+/, "");
  if (prefijo !== OTRO && !entero.startsWith(prefijo)) return null;
  const local = prefijo === OTRO ? entero.slice(1) : entero.slice(prefijo.length);
  return local.length >= (prefijo === OTRO ? 9 : 7) && /^\+\d{8,15}$/.test(entero) ? entero : null;
}

export function partirNumero(whatsapp: string): { prefijo: string; numero: string } {
  const p = PREFIJOS.map((x) => x[2]).sort((a, b) => b.length - a.length).find((x) => whatsapp.startsWith(x));
  return p ? { prefijo: p, numero: whatsapp.slice(p.length) } : { prefijo: OTRO, numero: whatsapp };
}
