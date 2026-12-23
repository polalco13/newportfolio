// El sol, el cielo y la mano de pintura de cada elección, y cómo se pasa de una a otra.
import { Color, Vector3 } from 'three';
import { U } from './materiales';
import type { Paleta } from './paletas';

const SOLES = [1, 0.92, 1.02]; // muro izquierdo, muro derecho y suelo
const MANO = 2.3; // segundos que tarda en llegar la pintura nueva a todas partes
const TINTES = ['sol', 'cielo', 'cenit'] as const;

const color = (hex: string, fuerza = 1) => {
  const { r, g, b } = new Color(hex);
  return new Vector3(r, g, b).multiplyScalar(fuerza);
};
const leer = (p: Paleta) => ({ sol: color(p.sol, p.fuerza), cielo: color(p.cielo), cenit: color(p.cenit), ritmo: p.ritmo });

export const laca = (p: Paleta): [Vector3, Vector3] => [color(p.pieza[0]), color(p.pieza[1])];

export function crearLuz(primera: Paleta) {
  const ahora = leer(primera);
  let meta = leer(primera);
  let mano = 1;
  function pintar(p: Paleta, ya: boolean) {
    U.uPalB.value.forEach((v, i) => U.uPalA.value[i]!.copy(v));
    p.muros.forEach((m, i) => U.uPalB.value[i]!.copy(color(m)));
    meta = leer(p);
    mano = ya ? 1 : 0;
    if (!ya) return;
    for (const k of TINTES) ahora[k].copy(meta[k]);
    ahora.ritmo = meta.ritmo;
  }
  pintar(primera, true);
  return {
    pintar,
    get ritmo() {
      return ahora.ritmo;
    },
    /** Devuelve si la pintura todavía avanza. */
    paso(dt: number, t: number) {
      mano = Math.min(1, mano + dt / MANO);
      const m = Math.max(0, (mano - 0.13) / 0.87); // el color espera a que la primera letra toque la pintura
      U.uFrente.value = mano >= 1 ? 99 : -1.6 + 15 * m ** 1.7;
      const a = 1 - Math.exp(-4.5 * dt);
      for (const k of TINTES) ahora[k].lerp(meta[k], a);
      ahora.ritmo += (meta.ritmo - ahora.ritmo) * a;
      const nube = 1 + 0.035 * Math.sin(t * 0.37) + 0.02 * Math.sin(t * 0.83 + 1); // la vida, en la luz
      U.uSol.value.forEach((v, i) => v.copy(ahora.sol).multiplyScalar(SOLES[i]! * nube));
      U.uCielo.value.copy(ahora.cielo);
      U.uCenit.value.copy(ahora.cenit);
      return mano < 1;
    },
  };
}
