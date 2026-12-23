// Los dos formatos del patio (apaisado y vertical): cámara, medidas de las letras y lo que da sombra desde fuera.
import type { Poligono } from './materiales';

export interface Vista {
  /** Cámara: posición (m), giro, caída y campo de visión, y la proporción para la que está compuesta. */
  ojo: [number, number, number];
  yaw: number;
  pit: number;
  fov: number;
  asp: number;
  /** Altura de las letras en el muro (m) y cuánto aumenta cada sombra, en los muros y en el suelo. */
  H: number;
  m: number;
  mSuelo: number;
  /** Centro de la escultura, y centro de cada sombra en su plano: muro izquierdo, muro derecho y suelo. */
  centro: [number, number, number];
  a: [number, number];
  b: [number, number];
  c: [number, number];
  /** Largo ideal de cada palabra, en alturas de letra. */
  ib: number;
  ia: number;
  min?: number;
  /** En vertical las palabras se pegan a la esquina y se encogen hasta caber: [margen, largo máximo] y toldo. */
  cabe?: { a: [number, number]; b: [number, number]; c: number; d: number };
  estira: number;
  /** Chaflán de las letras (m): un par de píxeles en cada formato. */
  bisel: number;
  /** Capas de cada letra, y tamaño, muestras y nivel de lectura del mapa de sombra. */
  capas: number;
  mapa: number;
  taps: number;
  lod: number;
  /** Cuánto se mueve la cámara sola y con el ratón. */
  deriva: number;
  paralaje: number;
  /** La llegada: la cámara baja hasta la pintura mientras las letras se hunden (m: de lado, de alto y hacia delante). */
  llegada: [number, number, number];
  /** El peluche: dónde saca la cabeza (0-1 del ancho, y del alto libre para el patio) y cuánto ocupa de ese alto. */
  peluche: [number, number, number];
  /** Metros que cubre la pintura con olas, y hasta dónde llega el muro derecho. */
  lado: number;
  vano: number;
  /** Hojas en primer plano: derecha, arriba, delante, giro, largo y fase. */
  hojas: [number, number, number, number, number, number][];
  palmas: { PALMAS_A: string; PALMAS_B: string; PALMAS_C: string };
  obra: { a: Poligono[]; b: Poligono[]; c: Poligono[] };
  /** La imagen fija: tamaño en px y cuánto se abre respecto a fov. Es el encuadre final de una pantalla de ese tamaño. */
  imagen: { w: number; h: number; abre: number };
}

/** Escalones contra el sol, en metros sobre el muro. */
const almenas = (u0: number, v0: number, n: number, du: number, dv: number, cierre: Poligono): Poligono => {
  const p: Poligono = [];
  for (let i = 0; i < n; i++) p.push([u0 + i * du, v0 + i * dv], [u0 + (i + 1) * du, v0 + i * dv]);
  return [...p, ...cierre];
};

export const VISTAS: Record<'d' | 'm', Vista> = {
  d: {
    ojo: [8.43, 2.59, 8.09], yaw: 0.69, pit: 0.32, fov: 47.2, asp: 1.6,
    H: 1.36, m: 1.53, mSuelo: 1.38,
    centro: [4.4, 1.3, 3.36], a: [3.5, 1.98], b: [4.6, 1.98], c: [4.2, 3.22],
    ib: 3.1, ia: 1.9, estira: 1,
    bisel: 0.011, capas: 56, mapa: 1024, taps: 7, lod: 1.4,
    deriva: 0.1, paralaje: 0.42, llegada: [-0.9, -1.5, 1.5], peluche: [0.8, 1.02, 0.5], lado: 10.5, vano: 6.95,
    hojas: [[2.3, 1.1, 2.6, 3.5, 1, 0], [2.12, 1.22, 2.4, 4.02, 1, 2.2]],
    palmas: {
      PALMAS_A: '1.',
      PALMAS_B: 'hoja(p.xy, vec2(8.7, 3.7), 3.36, 2.3, 0.)*hoja(p.xy, vec2(8.0, .35), 2.86, 2.3, 2.)',
      PALMAS_C: 'hoja(p.xz, vec2(-.5, 4.5), -.12, 2.7, 1.)*hoja(p.xz, vec2(7.1, .5), 2.75, 2.2, 3.)',
    },
    obra: {
      a: [almenas(1.05, 3.16, 12, 0.5, -0.03, [[12, 1.6], [12, 12], [1.05, 12]])],
      b: [],
      c: [[[-0.4, 4.58], [12, 4.58], [12, 12], [-0.4, 12]], [[6.24, 0.7], [6.8, 0.7], [6.8, 0], [12, 0], [12, 12], [6.24, 12]]],
    },
    imagen: { w: 1440, h: 900, abre: 1 },
  },
  m: {
    ojo: [6.8, 2.95, 6.6], yaw: 0.74, pit: 0.36, fov: 59.5, asp: 0.462,
    H: 1.42, m: 1.75, mSuelo: 1.72,
    centro: [2.72, 1.72, 2], a: [1.12, 2.42], b: [1.72, 2.42], c: [2.2, 1.55],
    ib: 2, ia: 1.15, min: 0.72, cabe: { a: [0.3, 1.62], b: [0.3, 2.72], c: 2.75, d: 2 }, estira: 1.3,
    bisel: 0.016, capas: 44, mapa: 768, taps: 5, lod: 1.8,
    deriva: 0.05, paralaje: 0.3, llegada: [-0.5, -1.55, 1.1], peluche: [0.76, 0.86, 0.31], lado: 7.5, vano: 99,
    hojas: [],
    palmas: {
      PALMAS_A: '1.',
      PALMAS_B: 'hoja(p.xy, vec2(3.9, .75), 2.9, 1.7, 2.)',
      PALMAS_C: 'hoja(p.xz, vec2(4.5, .5), 3.0, 1.35, 3.)',
    },
    obra: {
      a: [almenas(0, 3.6, 9, 0.4, -0.05, [[12, 3], [12, 12], [0, 12]])],
      b: [almenas(0, 3.5, 9, 0.55, 0.045, [[12, 3.9], [12, 12], [0, 12]])],
      c: [[[-0.4, 2.62], [12, 2.62], [12, 12], [-0.4, 12]], [[3.9, 0], [12, 0], [12, 12], [3.9, 12]]],
    },
    imagen: { w: 390, h: 844, abre: 1.04 },
  },
};
