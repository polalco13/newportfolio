// La mano del visitante: girar las letras, hundirlas en la pintura, tocar los muros y remover el suelo.
import type { Encuadre } from './encuadre';
import type { Escultura } from './escultura';
import type { Gotas } from './gotas';
import type { Ondas } from './ondas';

export interface Mandos {
  alternar(): void;
  siguiente(): void;
  escribir(): void;
  /** Está la lista abierta o el teclado del móvil: el toque los cierra y no hace nada más. */
  ocupada(): boolean;
}
interface Contexto {
  lienzo: HTMLCanvasElement;
  signal: AbortSignal;
  encuadre: Encuadre;
  escultura: Escultura;
  ondas: Ondas;
  gotas: Gotas;
  nivel: number;
  mandos: Mandos;
  pausado(): boolean;
  /** Algo ha cambiado: pinta aunque el reloj esté parado. */
  avisar(): void;
}
const TOQUE = 6; // px a partir de los que un toque ya es arrastrar
const FIRME = { fuerza: 210, freno: 25 };
const SUELTO = { fuerza: 46, freno: 6.4 };
const RECORRIDO = 16; // grados de inclinación que llevan la cámara hasta el tope

export function crearGesto({ lienzo, signal, encuadre, escultura, ondas, gotas, nivel, mandos, pausado, avisar }: Contexto) {
  const { giro } = escultura;
  const raton = { x: 0, y: 0, sx: 0, sy: 0 };
  let agarre: { id: number; x: number; y: number; base: number; max: number; pieza: boolean; tiron: number } | null = null;
  let toque = ''; // con qué se ha tocado sin arrastrar: mouse, touch o pen
  let tocado = false;
  let ultima = 0;

  const radio = () => escultura.alto * 1.1;
  const zona = (e: MouseEvent) => encuadre.zona(e.clientX, e.clientY, radio());
  const pintura = (e: MouseEvent) => encuadre.enPintura(e.clientX, e.clientY, radio(), nivel);

  function soltar() {
    agarre = null;
    lienzo.classList.remove('agarrado');
    Object.assign(giro, SUELTO);
    giro.meta = 0;
    if (pausado()) giro.parar();
  }

  addEventListener('pointermove', (e) => {
    raton.x = (e.clientX / innerWidth) * 2 - 1;
    raton.y = 1 - (e.clientY / innerHeight) * 2;
  }, { passive: true, signal });
  // Sin dedo no hay paralaje: la cámara vuelve a su sitio.
  const levantar = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') raton.x = raton.y = 0;
  };
  addEventListener('pointerup', levantar, { signal });
  addEventListener('pointercancel', levantar, { signal });

  lienzo.addEventListener('pointerdown', (e) => {
    if (agarre) return soltar(); // un segundo dedo es para ampliar la página
    if (mandos.ocupada() || e.button) return;
    lienzo.setPointerCapture(e.pointerId);
    tocado = true;
    agarre = { id: e.pointerId, x: e.clientX, y: e.clientY, base: giro.v, max: 0, pieza: zona(e) === 'pieza', tiron: 0 };
    lienzo.classList.add('agarrado');
  }, { signal });

  lienzo.addEventListener('pointermove', (e) => {
    if (!agarre) {
      if (e.pointerType !== 'mouse') return;
      lienzo.style.cursor = zona(e) === 'pieza' ? '' : 'pointer';
      const q = e.timeStamp - ultima > 30 && pintura(e);
      if (q) {
        ultima = e.timeStamp;
        ondas.golpe(q.x, q.z, 0.12, -0.0022);
      }
      return;
    }
    if (e.pointerId !== agarre.id) return;
    const dx = e.clientX - agarre.x;
    const dy = e.clientY - agarre.y;
    agarre.max = Math.max(agarre.max, Math.hypot(dx, dy));
    if (agarre.max < TOQUE) return;
    if (agarre.pieza) {
      Object.assign(giro, FIRME);
      giro.meta = agarre.base + (dx / Math.min(innerWidth, 900)) * 3.4;
      agarre.tiron = Math.min(0, (-Math.max(0, dy - 10) / innerHeight) * escultura.hondo * 2.7); // tirar hacia abajo las hunde
    } else {
      const q = pintura(e);
      if (q) ondas.golpe(q.x, q.z, 0.16, -0.006);
    }
    avisar();
  }, { signal });

  const fin = (e: PointerEvent) => {
    if (!agarre || e.pointerId !== agarre.id) return;
    toque = agarre.max < TOQUE && e.type === 'pointerup' ? e.pointerType : '';
    const hundida = agarre.tiron < -(escultura.hondo - escultura.alto) * 0.7; // un tirón corto y rápido también vale
    soltar();
    if (hundida && e.type === 'pointerup') mandos.alternar();
    avisar();
  };
  lienzo.addEventListener('pointerup', fin, { signal });
  lienzo.addEventListener('pointercancel', fin, { signal });

  // Inclinar el móvil mueve la cámara. El centro es como se esté sujetando, y se va adaptando.
  const inclina = { x: 0, y: 0 };
  let centro: [number, number] | null = null;
  function inclinar({ beta, gamma }: DeviceOrientationEvent) {
    if (beta == null || gamma == null) return;
    const giro = screen.orientation?.angle ?? 0;
    const [lado, alto] = giro === 90 ? [beta, -gamma] : giro === 270 ? [-beta, gamma] : [gamma, beta];
    if (!centro || Math.abs(lado - centro[0]) > 50 || Math.abs(alto - centro[1]) > 50) centro = [lado, alto]; // de pie, los ángulos dan la vuelta de golpe
    centro[0] += (lado - centro[0]) * 0.004;
    centro[1] += (alto - centro[1]) * 0.004;
    const corto = (v: number) => Math.min(1, Math.max(-1, v / RECORRIDO));
    inclina.x = corto(lado - centro[0]);
    inclina.y = corto(alto - centro[1]);
  }

  // El toque se atiende en click: el foco cambia después de pointerup.
  lienzo.addEventListener('click', (e) => {
    if (!toque) return;
    const con = toque;
    toque = '';
    const z = zona(e);
    const q = pintura(e);
    if (q && !pausado()) {
      ondas.golpe(q.x, q.z, 0.22, -0.03);
      gotas.salpicar(q.x, q.z, 4, 0.7);
    }
    if (z === 'pieza') giro.vel += pausado() ? 0 : 6 * (e.clientX > innerWidth / 2 ? -1 : 1);
    else if (z === 'quien') mandos.alternar();
    else if (z === 'que') mandos.siguiente();
    else if (con === 'mouse') mandos.escribir(); // con el dedo sacaría el teclado: ahí solo lo abre el hueco de la frase
  }, { signal });

  // Con la página ampliada o más alta que la pantalla, el dedo tiene que poder moverla.
  const tacto = () => {
    const larga = document.documentElement.scrollHeight > innerHeight + 2;
    lienzo.style.touchAction = (visualViewport?.scale ?? 1) > 1.01 ? 'auto' : larga ? 'pan-y pinch-zoom' : 'pinch-zoom';
  };
  tacto();
  addEventListener('resize', tacto, { signal });
  visualViewport?.addEventListener('resize', tacto, { signal });

  return {
    raton,
    soltar,
    /** Empieza a escuchar la inclinación del móvil. */
    inclinar() {
      removeEventListener('deviceorientation', inclinar);
      addEventListener('deviceorientation', inclinar, { signal });
    },
    /** Si ya ha puesto la mano en el patio. */
    get tocado() {
      return tocado;
    },
    /** Metros que la mano hunde las letras (negativo), o 0. */
    get tiron() {
      return agarre?.tiron ?? 0;
    },
    /** Suaviza el ratón; devuelve si hay algo en marcha. */
    paso(dt: number) {
      const a = 1 - Math.exp(-3 * dt);
      const x = raton.x || inclina.x;
      const y = raton.y || inclina.y;
      raton.sx += (x - raton.sx) * a;
      raton.sy += (y - raton.sy) * a;
      return !!agarre || Math.abs(x - raton.sx) + Math.abs(y - raton.sy) > (centro ? 0.06 : 0.01); // el pulso no cuenta
    },
  };
}
