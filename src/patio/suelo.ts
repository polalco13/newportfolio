// Qué se escribe en el suelo: lo que diga el visitante, resumido en dos o tres líneas cortas
// (primero la fecha, luego el sitio). Nunca se corta una palabra.
const FUERA = new Set(
  'EL LA LOS LAS LO DE DEL ELS LES L D EN A AL ALS DESDE DES HASTA FINS PARA PER CON AMB POR Y I E O UN UNA UNOS UNAS THE IN ON AT FROM OF AND FOR SOBRE CAP COM ETS SOM SERIA SERÍA ES ÉS'.split(' '),
);
const SITIO = new Set(['EN', 'A', 'AL', 'IN', 'AT']);
const MES = /^(ENE|GEN|JAN|FEB|MAR[ZÇC]|ABR|APR|MAY|MAI|JUN|JUL|AGO|AUG|SEP|SET|OCT|NOV|DIC|DES|DEC)/;
const NO_MES = /^(MARTORELL|MARCA|DESDE|JUNEDA)$/;
const LARGO = 12;
const LINEAS = 3;

const esFecha = (p: string) => /^\d/.test(p) || (p !== 'DES' && MES.test(p) && p.length < 11 && !NO_MES.test(p));

/** d'abril → abril y l'any → any; L'Escala y D'Urgell se quedan como están. */
const sinApostrofo = (p: string) => ((/^d'/.test(p) && MES.test(p.slice(2).toUpperCase())) || /^l'\p{Ll}/u.test(p) ? p.slice(2) : p);

function partir(palabras: string[]) {
  const l: string[] = [];
  for (const p of palabras) {
    const u = l.at(-1);
    if (u && `${u} ${p}`.length <= LARGO && !(FUERA.has(p) && u.length > 7)) l[l.length - 1] = `${u} ${p}`;
    else l.push(p);
  }
  return l;
}

export function lineas(texto: string, vacio: string[]): string[] {
  const o = texto.replace(/[’`´]/g, "'").replace(/[^\p{L}\p{N}/:']+/gu, ' ').trim().split(' ').filter(Boolean).map(sinApostrofo);
  const w = o.map((p) => p.toUpperCase());
  // El artículo de un nombre propio se queda (La Seu, El Vendrell); el de «el 14» o «la platja», no.
  const propio = o.map((p, i) => i > 0 && /^(La|El|Els|Les|Los|Las|Sa|Es)$/.test(p) && /^\p{Lu}/u.test(o[i + 1] ?? ''));
  const fecha: string[] = [];
  const sitio: string[] = [];
  const resto: string[] = [];
  let en = false;
  let nexo: string[] = [];
  w.forEach((p, i) => {
    if (esFecha(p)) {
      en = false;
      nexo = [];
      fecha.push(p);
    } else if (propio[i] && en) sitio.push(p);
    else if (FUERA.has(p)) {
      if (SITIO.has(p) && !(en && sitio.length)) {
        en = true;
        nexo = [];
      } else if (en && sitio.length) nexo.push(p);
    } else if (en) {
      sitio.push(...nexo, p);
      nexo = [];
    } else resto.push(p);
  });
  const f = partir(fecha).slice(0, 2);
  const out = [...f, ...partir(sitio)].slice(0, LINEAS);
  for (const l of partir(resto)) if (out.length < 2) out.splice(f.length, 0, l);
  while (out.length && FUERA.has(out.at(-1)!)) out.pop();
  return out.length ? out : w.length ? [w.join(' ').slice(0, LARGO)] : vacio;
}
