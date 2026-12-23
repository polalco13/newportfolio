// La frase de la portada, en los tres idiomas, y el correo que sale de ella.
// «muro» es la palabra que se lee en el patio: tiene que decir lo mismo que la frase.
import type { Lang } from '../../shared/site';

export type Oficio = 'dj' | 'ing';
export type Que = 'boda' | 'club' | 'festa' | 'marca' | 'datos' | 'web' | 'integra' | 'equipo';

export interface Opcion {
  id: Que;
  /** Lo que une el oficio con la opción: en catalán cambia (per a, per, per al). */
  nexo: string;
  texto: string;
  /** Cómo sale en la lista, si suelta no se entiende igual que dentro de la frase. */
  lista?: string;
  muro: string;
}

export interface Estado {
  quien: Oficio;
  que: Que;
  detalle: string;
}

export interface Frase {
  rol: string;
  busco: string;
  quien: Record<Oficio, { texto: string; asunto: string; muro: string }>;
  que: Record<Oficio, Opcion[]>;
  /** Ejemplo que se ve en el hueco mientras está vacío. */
  ejemplo: Record<Oficio, string>;
  /** Lo que dice el correo si el hueco se queda vacío. */
  pendiente: string;
  saludo: string;
  /** Lo que se lee en el suelo del patio mientras no se escribe nada. */
  suelo: [string, string];
  /** «Cambiar a un ingeniero»: el nombre accesible del botón del oficio. */
  cambiar: string;
  cuando: string;
  lista: string;
  enviar: string;
  /** El botón de copiar, partido: en el móvil solo cabe la primera parte. */
  copiar: [string, string];
  sinCorreo: string;
  copiado: string;
  noCopiado: string;
  para: string;
  asunto: string;
  /** El botón que para el patio, y el que lo vuelve a poner en marcha. */
  pausar: string;
  reanudar: string;
  /** La etiqueta que cuelga de las letras mientras enseñan el gesto. */
  pista: string;
  /** El botón que pide permiso para mover la vista inclinando el móvil (solo en iPhone). */
  mover: string;
}

export const FRASE: Record<Lang, Frase> = {
  es: {
    rol: 'Ingeniero de software y DJ como ALCO',
    busco: 'Busco',
    quien: {
      dj: { texto: 'un DJ', asunto: 'DJ', muro: 'DJ' },
      ing: { texto: 'un ingeniero', asunto: 'Ingeniero', muro: 'DEV' },
    },
    que: {
      dj: [
        { id: 'boda', nexo: 'para', texto: 'una boda', muro: 'BODA' },
        { id: 'club', nexo: 'para', texto: 'un club', muro: 'CLUB' },
        { id: 'festa', nexo: 'para', texto: 'una fiesta mayor', muro: 'FIESTA' },
        { id: 'marca', nexo: 'para', texto: 'un evento de marca', muro: 'MARCA' },
      ],
      ing: [
        { id: 'datos', nexo: 'para', texto: 'un producto de datos', muro: 'DATOS' },
        { id: 'web', nexo: 'para', texto: 'una web o una app', muro: 'WEB' },
        { id: 'integra', nexo: 'para', texto: 'conectar sistemas', muro: 'API' },
        { id: 'equipo', nexo: 'para', texto: 'mi equipo', muro: 'EQUIPO' },
      ],
    },
    ejemplo: { dj: 'el 14 de junio en Girona', ing: 'desde enero, en remoto' },
    pendiente: 'Fecha y lugar: por concretar.',
    saludo: 'Hola, Pol:',
    suelo: ['¿CUÁNDO', 'Y DÓNDE?'],
    cambiar: 'Cambiar a',
    cuando: 'Cuándo y dónde',
    lista: 'Para qué',
    enviar: 'Escribir a Pol',
    copiar: ['Copiar mensaje', ' y dirección'],
    sinCorreo: 'Si no se abre tu correo, copia el mensaje.',
    copiado: 'Copiado. Pégalo en un correo a',
    noCopiado: 'Escríbeme a',
    para: 'Para',
    asunto: 'Asunto',
    pausar: 'Pausar la animación',
    reanudar: 'Reanudar la animación',
    pista: 'Húndelas en la pintura',
    mover: 'Mover la vista con el móvil',
  },
  ca: {
    rol: 'Enginyer de programari i DJ com a ALCO',
    busco: 'Busco',
    quien: {
      dj: { texto: 'un DJ', asunto: 'DJ', muro: 'DJ' },
      ing: { texto: 'un enginyer', asunto: 'Enginyer', muro: 'DEV' },
    },
    que: {
      dj: [
        { id: 'boda', nexo: 'per a', texto: 'unes noces', muro: 'NOCES' },
        { id: 'club', nexo: 'per a', texto: 'un club', muro: 'CLUB' },
        { id: 'festa', nexo: 'per a', texto: 'una festa major', muro: 'FESTA' },
        { id: 'marca', nexo: 'per a', texto: 'un acte de marca', muro: 'MARCA' },
      ],
      ing: [
        { id: 'datos', nexo: 'per a', texto: 'un producte de dades', muro: 'DADES' },
        { id: 'web', nexo: 'per a', texto: 'una web o una app', muro: 'WEB' },
        { id: 'integra', nexo: 'per', texto: 'connectar sistemes', muro: 'API' },
        { id: 'equipo', nexo: 'per al', texto: 'meu equip', lista: 'el meu equip', muro: 'EQUIP' },
      ],
    },
    ejemplo: { dj: 'el 14 de juny a Girona', ing: 'des del gener, en remot' },
    pendiente: 'Data i lloc: per concretar.',
    saludo: 'Hola, Pol:',
    suelo: ['QUAN', 'I ON?'],
    cambiar: 'Canviar a',
    cuando: 'Quan i on',
    lista: 'Per a què',
    enviar: 'Escriu a Pol',
    copiar: ['Copia el missatge', ' i l’adreça'],
    sinCorreo: 'Si no s’obre el teu correu, copia el missatge.',
    copiado: 'Copiat. Enganxa’l en un correu a',
    noCopiado: 'Escriu-me a',
    para: 'Per a',
    asunto: 'Assumpte',
    pausar: 'Atura l’animació',
    reanudar: 'Reprèn l’animació',
    pista: 'Enfonsa-les a la pintura',
    mover: 'Mou la vista amb el mòbil',
  },
  en: {
    rol: 'Software engineer, and DJ as ALCO',
    busco: 'I need',
    quien: {
      dj: { texto: 'a DJ', asunto: 'DJ', muro: 'DJ' },
      ing: { texto: 'an engineer', asunto: 'Engineer', muro: 'DEV' },
    },
    que: {
      dj: [
        { id: 'boda', nexo: 'for', texto: 'a wedding', muro: 'WEDDING' },
        { id: 'club', nexo: 'for', texto: 'a club', muro: 'CLUB' },
        { id: 'festa', nexo: 'for', texto: 'a town party', muro: 'PARTY' },
        { id: 'marca', nexo: 'for', texto: 'a brand event', muro: 'BRAND' },
      ],
      ing: [
        { id: 'datos', nexo: 'for', texto: 'a data product', muro: 'DATA' },
        { id: 'web', nexo: 'for', texto: 'a website or an app', muro: 'WEB' },
        { id: 'integra', nexo: 'to', texto: 'connect systems', muro: 'API' },
        { id: 'equipo', nexo: 'for', texto: 'my team', muro: 'TEAM' },
      ],
    },
    ejemplo: { dj: 'on 14 June in Girona', ing: 'from January, remote' },
    pendiente: 'Date and place: to be confirmed.',
    saludo: 'Hi Pol,',
    suelo: ['WHEN', '& WHERE?'],
    cambiar: 'Change to',
    cuando: 'When and where',
    lista: 'What for',
    enviar: 'Write to Pol',
    copiar: ['Copy message', ' and address'],
    sinCorreo: 'If your email app does not open, copy the message.',
    copiado: 'Copied. Paste it into an email to',
    noCopiado: 'Write to me at',
    para: 'To',
    asunto: 'Subject',
    pausar: 'Pause the animation',
    reanudar: 'Resume the animation',
    pista: 'Dip them in the paint',
    mover: 'Look around by tilting your phone',
  },
};

export const INICIO: Estado = { quien: 'dj', que: 'boda', detalle: '' };

/** Enlaces directos: polalco.com/?para=boda abre la frase ya elegida. Valen los tres idiomas, sin tildes. */
export const ATAJOS: Record<string, Que> = {
  boda: 'boda', noces: 'boda', casament: 'boda', wedding: 'boda', dj: 'boda',
  club: 'club', sala: 'club', discoteca: 'club',
  fiesta: 'festa', festa: 'festa', party: 'festa',
  marca: 'marca', evento: 'marca', acte: 'marca', brand: 'marca', event: 'marca',
  datos: 'datos', dades: 'datos', data: 'datos', ingeniero: 'datos', enginyer: 'datos', engineer: 'datos', dev: 'datos',
  web: 'web', app: 'web',
  sistemas: 'integra', sistemes: 'integra', systems: 'integra', api: 'integra', integra: 'integra',
  equipo: 'equipo', equip: 'equipo', team: 'equipo',
};
/** La elección de un enlace directo (location.search), si la trae y existe. */
export function atajo(busqueda: string): Que | undefined {
  const para = new URLSearchParams(busqueda).get('para')?.trim().toLowerCase() ?? '';
  return Object.hasOwn(ATAJOS, para) ? ATAJOS[para] : undefined;
}

export const opcion = (t: Frase, e: Estado): Opcion => t.que[e.quien].find((o) => o.id === e.que) ?? t.que[e.quien][0]!;

/** El correo que resulta de la frase. Sin punto final repetido y sin hueco si no se ha escrito nada. */
export function mensaje(t: Frase, e: Estado): { asunto: string; texto: string } {
  const detalle = e.detalle.trim().replace(/[.\s]+$/, '');
  const o = opcion(t, e);
  const quien = t.quien[e.quien];
  return {
    asunto: `${quien.asunto} ${o.nexo} ${o.texto}${detalle && `, ${detalle}`}`,
    texto: `${t.saludo}\n\n${t.busco} ${quien.texto} ${o.nexo} ${o.texto}${detalle && ` ${detalle}`}.${detalle ? '' : `\n${t.pendiente}`}\n\n`,
  };
}

export function enlaceCorreo(t: Frase, e: Estado, correo: string): string {
  const m = mensaje(t, e);
  return `mailto:${correo}?subject=${encodeURIComponent(m.asunto)}&body=${encodeURIComponent(m.texto.replace(/\n/g, '\r\n'))}`;
}
