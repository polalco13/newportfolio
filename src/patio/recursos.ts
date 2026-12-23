// Lo que hay que descargar para el patio, según el formato. Va aparte de la escena para pedirlo a la vez que el código.
import cieloD from '../assets/patio3d/cielo-d.webp?url';
import cieloM from '../assets/patio3d/cielo-m.webp?url';
import estucoD from '../assets/patio3d/estuco-d.webp?url';
import estucoM from '../assets/patio3d/estuco-m.webp?url';
import mallaD from '../assets/patio3d/malla-d.bin?url';
import mallaM from '../assets/patio3d/malla-m.bin?url';
import reboteD from '../assets/patio3d/rebote-d.webp?url';
import reboteM from '../assets/patio3d/rebote-m.webp?url';

/** El dispositivo no puede con el patio: no tiene sentido volver a intentarlo. */
export class SinFuerza extends Error {}

export type Modo = 'd' | 'm';
/** La misma frontera que usa la imagen fija (max-aspect-ratio: 8/10). */
export const modoDe = (w: number, h: number): Modo => (w / h <= 0.8 ? 'm' : 'd');

const URLS = {
  d: { malla: mallaD, rebote: reboteD, cielo: cieloD, estuco: estucoD },
  m: { malla: mallaM, rebote: reboteM, cielo: cieloM, estuco: estucoM },
};
async function imagen(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
async function binario(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.arrayBuffer();
}

export async function pedirRecursos(modo: Modo) {
  const u = URLS[modo];
  const [malla, rebote, cielo, estuco] = await Promise.all([binario(u.malla), imagen(u.rebote), imagen(u.cielo), imagen(u.estuco), document.fonts.load('900 100px Archivo', 'A')]);
  return { modo, malla, rebote, cielo, estuco };
}
export type Recursos = Awaited<ReturnType<typeof pedirRecursos>>;
