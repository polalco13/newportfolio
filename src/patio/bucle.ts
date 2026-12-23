// El reloj del patio: 60 por segundo mientras pasa algo, 30 en reposo, y nada en pausa o con la pestaña oculta.

const ACTIVO = 10; // ms mínimos entre fotogramas: 60 en pantallas de 60 y de 120 Hz, 90 en las de 90
const REPOSO = 28;

export interface Bucle {
  readonly pausado: boolean;
  pausar(si: boolean): void;
  /** Un fotograma suelto si el reloj está parado. */
  pedir(): void;
  destruir(): void;
}

/** paso(dt, t) pinta y dice si sigue pasando algo; tarde(retraso) recibe lo puntual que ha sido cada fotograma con movimiento. */
export function crearBucle(paso: (dt: number, t: number) => boolean, tarde: (retraso: number) => void, t0 = 0): Bucle {
  let t = t0;
  let antes = 0;
  let id = 0;
  let activo = true;
  let pausado = false;

  function cuadro(ahora: number) {
    id = requestAnimationFrame(cuadro);
    const pasado = antes ? ahora - antes : 1000 / 60;
    if (pasado < (activo ? ACTIVO : REPOSO)) return;
    if (antes && activo) tarde(pasado / (1000 / 60));
    antes = ahora;
    const dt = Math.min(pasado, 50) / 1000;
    t += dt;
    activo = paso(dt, t);
  }
  function revisar() {
    const andar = !pausado && !document.hidden;
    if (andar && !id) {
      antes = 0;
      id = requestAnimationFrame(cuadro);
    } else if (!andar && id) {
      cancelAnimationFrame(id);
      id = 0;
    }
  }
  document.addEventListener('visibilitychange', revisar);
  revisar();
  return {
    get pausado() {
      return pausado;
    },
    pausar(si) {
      pausado = si;
      revisar();
    },
    pedir() {
      if (!id) paso(1 / 60, (t += 1 / 60));
    },
    destruir() {
      cancelAnimationFrame(id);
      pausado = true;
      document.removeEventListener('visibilitychange', revisar);
    },
  };
}

/** Muelle amortiguado (crítico por defecto) para cualquier número. */
export class Muelle {
  meta: number;
  vel = 0;
  constructor(
    public v = 0,
    public fuerza = 120,
    public freno = 2 * Math.sqrt(fuerza),
  ) {
    this.meta = v;
  }
  paso(dt: number) {
    const n = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.vel += ((this.meta - this.v) * this.fuerza - this.vel * this.freno) * h;
      this.v += this.vel * h;
    }
  }
  parar() {
    this.v = this.meta;
    this.vel = 0;
  }
}
