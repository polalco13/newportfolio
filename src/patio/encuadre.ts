// La cámara. Arranca con el encuadre exacto de la imagen fija y se acomoda al sitio que deja la interfaz.
import { MathUtils, PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import type { Vista } from './vistas';

/** Bordes de lo que se ve, a un metro de la cámara: izquierda, derecha, arriba y abajo. */
type Marco = [number, number, number, number];
/** Px libres para el patio: dónde acaba la cabecera y dónde empieza la frase. */
export interface Hueco { techo: number; suelo: number }
export type Zona = 'pieza' | 'quien' | 'que' | 'detalle';

const CERCA = 0.2;
const LEJOS = 60;
const tan = (grados: number) => Math.tan(MathUtils.degToRad(grados / 2));

export class Encuadre {
  readonly camara = new PerspectiveCamera();
  readonly der: Vector3;
  readonly arriba: Vector3;
  readonly frente: Vector3;
  private readonly ojo: Vector3;
  private readonly mira: Vector3;
  private readonly centro: Vector3;
  private readonly limites: [Vector3, Vector3, Vector3];
  private readonly rayo = new Raycaster();
  private w = 1;
  private h = 1;
  private marco: Marco = [-1, 1, 1, -1];
  private meta: Marco = [-1, 1, 1, -1];

  constructor(private readonly V: Vista) {
    const { yaw, pit, a, b, c, H, m, mSuelo, ib, ia, cabe } = V;
    this.ojo = new Vector3(...V.ojo);
    this.centro = new Vector3(...V.centro);
    this.frente = new Vector3(-Math.sin(yaw) * Math.cos(pit), -Math.sin(pit), -Math.cos(yaw) * Math.cos(pit));
    this.der = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    this.arriba = new Vector3().crossVectors(this.der, this.frente);
    this.mira = this.ojo.clone().addScaledVector(this.frente, this.ojo.distanceTo(this.centro));
    // Lo que siempre tiene que caber: el final de cada palabra en los muros y la esquina cercana del suelo.
    const alto = a[1] + H / 2;
    const suelo = cabe ? [cabe.c / 2, cabe.d / 2] : [(ib * H * mSuelo) / m / 2, (ia * H * mSuelo) / m / 2];
    this.limites = [
      new Vector3(0, alto, cabe ? cabe.a[0] + cabe.a[1] : a[0] + (ia * H) / 2),
      new Vector3(cabe ? cabe.b[0] + cabe.b[1] : b[0] + (ib * H) / 2, alto, 0),
      new Vector3(c[0] + suelo[0]!, 0, c[1] + suelo[1]!),
    ];
  }

  /** El encuadre de la imagen fija, recortada igual que la recorta object-fit: cover. */
  comoImagen(w: number, h: number, [px, py]: [number, number]) {
    const { w: W, h: H, abre } = this.V.imagen;
    const s = Math.max(w / W, h / H);
    const T = tan(this.V.fov) * abre;
    const x0 = (W - w / s) * px;
    const y0 = (H - h / s) * py;
    const X = (x: number) => ((2 * x) / W - 1) * T * (W / H);
    const Y = (y: number) => (1 - (2 * y) / H) * T;
    this.marco = [X(x0), X(x0 + w / s), Y(y0), Y(y0 + h / s)];
  }

  /** Busca el encuadre en el que las tres sombras caben entre la cabecera y la frase, sea cual sea la pantalla. */
  ajustar(w: number, h: number, { techo, suelo }: Hueco, ya = false) {
    this.w = w;
    this.h = h;
    const ensayo = new PerspectiveCamera(50, w / h, CERCA, LEJOS);
    ensayo.position.copy(this.ojo);
    ensayo.lookAt(this.mira);
    ensayo.updateMatrixWorld();
    const base = tan(this.V.fov);
    const p = new Vector3();
    let k = Math.max(base, (base * this.V.asp) / (w / h));
    let baja = 0;
    for (let i = 0; i < 12; i++, k *= 1.04) {
      ensayo.fov = MathUtils.radToDeg(2 * Math.atan(k));
      ensayo.updateProjectionMatrix();
      const [a, b, c] = this.limites.map((q) => {
        p.copy(q).project(ensayo);
        return [(p.x * 0.5 + 0.5) * w, (0.5 - p.y * 0.5) * h];
      }) as [[number, number], [number, number], [number, number]];
      baja = Math.max(0, c[1] - suelo);
      if (Math.min(a[1], b[1]) - baja >= techo && a[0] > 12 && b[0] < w - 12) break;
    }
    this.meta = [(-k * w) / h, (k * w) / h, k * (1 - (2 * baja) / h), k * (1 - (2 * (baja + h)) / h)];
    if (ya) this.marco = [...this.meta];
  }

  /** Acerca el encuadre a su sitio y coloca la cámara (lado, alto y avance, en metros). Devuelve si todavía se mueve. */
  paso(dt: number, lado: number, alto: number, avance = 0) {
    const a = 1 - Math.exp(-3.2 * dt);
    let lejos = 0;
    this.meta.forEach((m, i) => {
      const d = m - this.marco[i]!;
      lejos = Math.max(lejos, Math.abs(d));
      this.marco[i]! += d * a;
    });
    const c = this.camara;
    c.position.copy(this.ojo).addScaledVector(this.der, lado).addScaledVector(this.frente, avance);
    c.position.y += alto;
    c.lookAt(this.mira);
    c.updateMatrixWorld();
    const [l, r, t, b] = this.marco.map((v) => v * CERCA) as Marco;
    c.projectionMatrix.makePerspective(l, r, t, b, CERCA, LEJOS);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    return lejos > 1e-3;
  }

  /** Qué hay bajo un punto de la pantalla: las letras o la palabra de cada plano. */
  zona(x: number, y: number, radio: number): Zona {
    this.rayo.setFromCamera(new Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.camara);
    if (this.rayo.ray.distanceToPoint(this.centro) < radio) return 'pieza';
    const { origin: o, direction: d } = this.rayo.ray;
    const t = (['x', 'z', 'y'] as const).map((k) => (d[k] < 0 ? -o[k] / d[k] : Infinity));
    return (['quien', 'que', 'detalle'] as const)[t.indexOf(Math.min(...t))]!;
  }
  /** Dónde cae en la pantalla (px) un punto del patio. */
  enPantalla(x: number, y: number, z: number) {
    const p = new Vector3(x, y, z).project(this.camara);
    return { x: (p.x * 0.5 + 0.5) * this.w, y: (0.5 - p.y * 0.5) * this.h };
  }
  /** El punto a una altura dada bajo un punto de la pantalla (px), y cuántos px mide allí un metro de alto. */
  enPlano(x: number, y: number, alto: number) {
    this.rayo.setFromCamera(new Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.camara);
    const { origin: o, direction: d } = this.rayo.ray;
    const t = (o.y - alto) / Math.max(-d.y, 0.05);
    const p = { x: o.x + d.x * t, z: o.z + d.z * t };
    return { ...p, metro: this.enPantalla(p.x, alto, p.z).y - this.enPantalla(p.x, alto + 1, p.z).y };
  }
  /** El punto de la pintura bajo un punto de la pantalla, si lo hay. */
  enPintura(x: number, y: number, radio: number, nivel: number) {
    if (this.zona(x, y, radio) !== 'detalle') return null;
    const { origin: o, direction: d } = this.rayo.ray;
    const t = (o.y - nivel) / -d.y;
    return { x: o.x + d.x * t, z: o.z + d.z * t };
  }
}
