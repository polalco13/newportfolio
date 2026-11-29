// Datos que comparten la web (Astro), el Worker de Cloudflare y el middleware de Vercel: idiomas,
// páginas, documentos y la elección de idioma.

export const LANGS = ['es', 'ca', 'en'] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = 'es';

/** El vestíbulo (/) y las dos subwebs: ALCO (canal L) y Pol ingeniero (canal R). */
export type PageId = 'home' | 'alco' | 'dev';
export type SubwebId = Exclude<PageId, 'home'>;
export const SUBWEBS: SubwebId[] = ['alco', 'dev'];

/** Ruta sin idioma de cada página; el Worker y el middleware las sirven en el idioma del navegador. */
export function pagePath(page: PageId, lang?: Lang): string {
  const tail = page === 'home' ? '' : `/${page}`;
  return lang ? `/${lang}${tail}` : tail || '/';
}
/** Desde el 29/11/2026 solo se publica el vestíbulo: sus dos puertas descargan los PDF. Las subwebs siguen
 *  en el código, sin ruta; para volver a publicarlas, añadirlas aquí y quitar sus redirecciones. */
export const PUBLISHED: PageId[] = ['home'];
export const NEGOTIATED: string[] = PUBLISHED.map((p) => pagePath(p));

/** Las rutas de las subwebs (y /cv, la landing antigua del CV) llevan directas a su PDF. Temporales (302),
 *  para poder devolverlas sin que los navegadores recuerden la redirección. */
const TO_PDF: [string, DocId][] = [['alco', 'alco'], ['dev', 'cv'], ['cv', 'cv']];
export const REDIRECTS: Record<string, string> = Object.fromEntries(
  TO_PDF.flatMap(([from, doc]) => ['', ...LANGS.map((l) => `/${l}`)].map((pre) => [`${pre}/${from}`, `/${doc}.pdf`])),
);

export type DocId = 'alco' | 'cv';

export interface Doc {
  /** URL corta y fija que se comparte; la sirve y la cuenta el Worker. */
  path: string;
  /** Archivo real dentro de public/. */
  asset: string;
  /** Nombre con el que se guarda al descargarlo. */
  filename: string;
  pages: number;
  /** Canal del osciloscopio: L es ALCO y R es Pol. */
  channel: 'L' | 'R';
}

export const DOCS: Record<DocId, Doc> = {
  alco: {
    path: '/alco.pdf',
    asset: '/files/ALCO-Portfolio-DJ-2026.pdf',
    filename: 'ALCO-Portfolio-DJ-2026.pdf',
    pages: 4,
    channel: 'L',
  },
  cv: {
    path: '/cv.pdf',
    asset: '/files/Pol-Alcoverro-CV.pdf',
    filename: 'Pol-Alcoverro-CV.pdf',
    pages: 1,
    channel: 'R',
  },
};

/** Primer idioma soportado de Accept-Language. Sin cabecera, castellano; con otro idioma, inglés. */
export function pickLang(header: string | null): Lang {
  if (!header) return DEFAULT_LANG;
  const ranked = header
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.trim().toLowerCase().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      const weight = q ? Number(q.slice(2)) : 1;
      return { base: tag.split('-')[0], weight: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter((entry) => entry.base && entry.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  const match = ranked.find((entry) => (LANGS as readonly string[]).includes(entry.base));
  return match ? (match.base as Lang) : 'en';
}
