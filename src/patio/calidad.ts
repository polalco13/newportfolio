// Cuánto se pinta en cada dispositivo. Se mide antes de enseñar el patio y se vigila mientras se mueve.
import type { WebGLRenderer } from 'three';

export interface Nivel {
  /** Píxeles por punto, respecto al máximo del dispositivo. */
  nitidez: number;
  /** Celdas por lado del mapa de olas. */
  ondas: number;
  /** Tamaño del reflejo de las letras, respecto a la pantalla. */
  espejo: number;
  /** Gotas a la vez. */
  gotas: number;
}

export const NIVELES: Nivel[] = [
  { nitidez: 1, ondas: 256, espejo: 0.5, gotas: 110 },
  { nitidez: 0.82, ondas: 256, espejo: 0.5, gotas: 110 },
  { nitidez: 0.68, ondas: 128, espejo: 0.4, gotas: 60 },
  { nitidez: 0.55, ondas: 128, espejo: 0.33, gotas: 30 },
];
const PIXELES = 6e6; // más allá de esto (un monitor 4K o 5K) ya no se nota
const PRESUPUESTO = 12; // ms por fotograma en pleno cambio: deja aire hasta los 16,7 de los 60 fps
/** Si ni con lo mínimo se llega a unos 20 fps, mejor la imagen fija. */
export const INSUFICIENTE = 48;

/** Píxeles por punto con los que se pinta en este nivel. */
export function nitidez(nivel: Nivel, tope: number, w: number, h: number) {
  const max = Math.min(devicePixelRatio, tope, Math.sqrt(PIXELES / (w * h)));
  return Math.max(0.75, max * nivel.nitidez);
}

const cuadro = () => new Promise((r) => requestAnimationFrame(r));

/** Prueba niveles de mejor a peor con la escena todavía oculta y devuelve el primero que entra en el presupuesto. */
export async function elegirNivel(renderer: WebGLRenderer, aplicar: (n: number) => void, pintar: () => void): Promise<{ nivel: number; ms: number }> {
  const gl = renderer.getContext();
  const px = new Uint8Array(4);
  const peor = NIVELES.length - 1;
  for (let n = 0; ; ) {
    aplicar(n);
    let ms = Infinity;
    for (let i = 0; i < 5; i++) {
      await cuadro();
      const veces = i < 2 ? 1 : 2; // dos seguidas: con una sola, la gráfica ni se despierta y parece más lenta de lo que es
      const t = performance.now();
      for (let k = 0; k < veces; k++) pintar();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // espera a que la gráfica acabe de verdad
      const uno = (performance.now() - t) / veces;
      const sobra = uno > PRESUPUESTO * 3; // tan lejos que no hace falta afinar
      if (i > 1 || (i && sobra)) ms = Math.min(ms, uno); // la primera vez aún prepara memoria
      if (i && sobra) break;
    }
    if (ms <= PRESUPUESTO || n === peor || ms > INSUFICIENTE * 5) return { nivel: n, ms };
    n = Math.min(peor, n + (ms > PRESUPUESTO * 4 ? 3 : ms > PRESUPUESTO * 2 ? 2 : 1));
  }
}

/** Vigila los fotogramas con movimiento: si llegan tarde dos segundos seguidos, baja un nivel; si bajar no ayuda, lo deshace y no insiste. */
export function crearVigia(nivel: number, aplicar: (n: number) => void) {
  let suma = 0;
  let vistos = 0;
  let seguidas = 0; // tandas de fotogramas tarde; una sola puede ser el teclado abriéndose
  let antes = 0; // la media con el nivel anterior, mientras se prueba uno más bajo
  let fin = false;
  return {
    get nivel() {
      return nivel;
    },
    /** retraso: lo que ha tardado el fotograma entre lo que tenía que tardar (1 = puntual). */
    anotar(retraso: number) {
      if (fin || retraso > 8) return; // una pausa larga no es lentitud
      suma += retraso;
      if (++vistos < 60) return;
      const media = suma / vistos;
      suma = vistos = 0;
      if (antes && media > antes * 0.93) {
        // Con poca batería el navegador se queda en 30 por segundo: ahí bajar la calidad no sirve de nada.
        aplicar(--nivel);
        fin = true;
        return;
      }
      antes = 0;
      seguidas = media > 1.25 ? seguidas + 1 : 0;
      if (seguidas < 2 || nivel === NIVELES.length - 1) return;
      antes = media;
      aplicar(++nivel);
    },
  };
}
