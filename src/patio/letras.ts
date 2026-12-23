// De dos palabras a piezas macizas: cada pieza es una letra vista de frente y otra vista de lado.
// Se guarda por capas horizontales; en cada capa, el corte es el producto de los tramos de tinta de las dos letras.

/** Un tramo de tinta: dónde empieza y dónde acaba, abajo y arriba de la capa. */
type Tramo = [number, number, number, number];
/** Un tramo y la inclinación de sus dos bordes, abajo y arriba: con ella la luz corre lisa de una capa a otra. */
interface Corte { t: Tramo; p: Tramo }
/** Una caja de la pieza: su tramo a lo ancho (x) y su tramo a lo hondo (z), con sus inclinaciones. */
export interface Caja { x: Tramo; z: Tramo; px: Tramo; pz: Tramo }
interface Glifo { w: number; img: HTMLCanvasElement; izq: Int16Array; der: Int16Array; capas: Corte[][] }
interface Letra { c: number; w: number; capas: Corte[][] }
export interface Palabra { w: number; img: HTMLCanvasElement; letras: Letra[] }
export interface Pieza { x: number; z: number; capas: Caja[][] }

const ANCHOS = ['extra-condensed', 'condensed', 'semi-condensed', 'normal', 'semi-expanded', 'expanded'] as const;
type Ancho = (typeof ANCHOS)[number];
const HM = 384; // px por altura de mayúscula
const HOLGURA = Math.round(HM * 0.34); // sitio para tildes
const TOLDO = [2048, 1024] as const;

const lienzo = (w = 0, h = 0) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const cuerpo = (ancho: Ancho, px: number) => `900 ${ancho} ${px}px Archivo`;

/** Altura (0-1) a la que empieza la capa k: más finas arriba y abajo, que es donde las letras se curvan. */
export const corte = (k: number, capas: number) => {
  const u = k / capas;
  return u + 0.6 * (0.5 - 0.5 * Math.cos(Math.PI * u) - u);
};

export function crearLetras(CAPAS: number) {
  const molde = lienzo();
  const cm = molde.getContext('2d', { willReadFrequently: true })!;
  const glifos = new Map<string, Glifo>();
  let mayus = 0;
  function medirMayus() {
    if (!mayus) {
      cm.font = cuerpo('normal', 200);
      mayus = cm.measureText('H').actualBoundingBoxAscent / 200;
    }
    return mayus;
  }

  function glifo(letra: string, ancho: Ancho): Glifo {
    const clave = ancho + letra;
    const hecho = glifos.get(clave);
    if (hecho) return hecho;
    const px = HM / medirMayus();
    const W = Math.ceil(px * 1.5);
    const H = HM + HOLGURA * 2;
    molde.width = W;
    molde.height = H;
    cm.font = cuerpo(ancho, px);
    cm.fillStyle = '#fff';
    const cola = letra === 'Q' ? cm.measureText(letra).actualBoundingBoxDescent : 0;
    cm.setTransform(1, 0, 0, HM / (HM + cola), 0, HOLGURA);
    cm.fillText(letra, Math.round(W * 0.12), HM);
    cm.resetTransform();
    const d = cm.getImageData(0, 0, W, H).data;
    const al = (x: number, y: number) => d[(y * W + x) * 4 + 3]!;

    let a = W;
    let b = 0;
    const izq = new Int16Array(HM).fill(-1);
    const der = new Int16Array(HM).fill(-1);
    for (let y = 0; y < H; y++) {
      const f = y - HOLGURA;
      for (let x = 0; x < W; x++) {
        if (al(x, y) <= 127) continue;
        if (x < a) a = x;
        if (x + 1 > b) b = x + 1;
        if (f < 0 || f >= HM) continue;
        if (izq[f]! < 0) izq[f] = x;
        der[f] = x + 1;
      }
    }
    const w = Math.max(0, b - a);
    const img = lienzo(w, H);
    if (w) img.getContext('2d')!.drawImage(molde, -a, 0);

    /** Tramos de tinta de una fila de píxeles (0 = la que pisa la línea base). El borde, donde la tinta cruza la mitad entre dos píxeles. */
    const filas = new Map<number, [number, number][]>();
    const fila = (r: number) => {
      const n = Math.min(HM - 1, Math.max(0, r));
      const hecha = filas.get(n);
      if (hecha) return hecha;
      const f = HM - 1 - n + HOLGURA;
      const l: [number, number][] = [];
      let x0 = -1;
      let u = 0;
      for (let x = a; x <= b; x++) {
        const v = x < b ? al(x, f) : 0;
        if (u > 127 !== v > 127) {
          const borde = x - 0.5 + (127.5 - u) / (v - u) - a;
          if (v > u) x0 = borde;
          else l.push([x0, borde]);
        }
        u = v;
      }
      const buenos = l.filter(([p, q]) => q - p > 3);
      filas.set(n, buenos);
      return buenos;
    };
    const cerca = (i: number, j: number) => Math.abs(i - j) < HM * 0.05;
    const casan = (r: [number, number][], m: [number, number][]) => r.length === m.length && r.every(([i, j], n) => i < m[n]![1] && j > m[n]![0] && cerca(i, m[n]![0]) && cerca(j, m[n]![1]));
    /** Tramos a una altura cualquiera, entre las dos filas que la rodean. Si no se parecen, hay un escalón y manda la fila de su lado. */
    const tramos = (y: number, lado: 0 | 1) => {
      const r = Math.floor(y - 0.5);
      const [p, q] = [fila(r), fila(r + 1)];
      const f = y - 0.5 - r;
      return casan(p, q) ? p.map(([i, j], n) => [i + (q[n]![0] - i) * f, j + (q[n]![1] - j) * f] as [number, number]) : lado ? q : p;
    };
    const capas: Corte[][] = [];
    const grueso = (k: number) => (corte(k + 1, CAPAS) - corte(k, CAPAS)) * HM;
    for (let k = 0; k < CAPAS; k++) {
      const y0 = corte(k, CAPAS) * HM;
      const y1 = corte(k + 1, CAPAS) * HM;
      const m = fila(Math.floor((y0 + y1) / 2));
      // El borde entre dos capas es el mismo número en las dos: así no asoma ningún diente.
      const p = tramos(y0, 1);
      const q = tramos(y1, 0);
      const casa = (r: [number, number][]) => casan(r, m);
      const cp = casa(p);
      const cq = casa(q); // si la forma cambia dentro de la capa, manda la fila del medio
      capas.push(
        m.map(([i, j], n) => {
          const [pi, pj] = cp ? p[n]! : cq ? [2 * i - q[n]![0], 2 * j - q[n]![1]] : [i, j];
          const [qi, qj] = cq ? q[n]! : cp ? [2 * i - p[n]![0], 2 * j - p[n]![1]] : [i, j];
          const [a, b] = [(qi - pi) / (y1 - y0), (qj - pj) / (y1 - y0)];
          return { t: [pi, pj, qi, qj], p: [a, b, a, b] } as Corte;
        }),
      );
    }
    // Donde dos capas comparten borde y no hay esquina, comparten también la inclinación.
    for (let k = 0; k + 1 < CAPAS; k++) {
      for (const abajo of capas[k]!) {
        for (const lado of [0, 1] as const) {
          const encima = capas[k + 1]!.find(({ t }) => t[lado] === abajo.t[lado + 2]);
          if (!encima) continue;
          const [a, b] = [abajo.p[lado]!, encima.p[lado + 2]!];
          if (Math.abs(Math.atan(a) - Math.atan(b)) > 0.6) continue;
          const [ga, gb] = [grueso(k), grueso(k + 1)];
          abajo.p[lado + 2] = encima.p[lado] = (a * gb + b * ga) / (ga + gb);
        }
      }
    }
    if (w) {
      for (let y = 0; y < HM; y++) {
        if (izq[y]! < 0) continue;
        izq[y]! -= a;
        der[y]! -= a;
      }
    }
    const g = { w, img, izq, der, capas };
    glifos.set(clave, g);
    return g;
  }

  /** Coloca las letras tan juntas como dejan sus contornos, no sus cajas. */
  function componer(texto: string, ancho: Ancho, aire: number) {
    const borde = new Float32Array(HM).fill(-1e6);
    const sitio: [Glifo, number][] = [];
    let fin = 0;
    for (const c of texto) {
      if (c === ' ') {
        fin += HM * 0.26;
        borde.fill(fin);
        continue;
      }
      const g = glifo(c, ancho);
      if (!g.w) continue;
      let x = sitio.length ? -1e6 : 0;
      if (sitio.length) {
        for (let y = 0; y < HM; y++) {
          if (g.izq[y]! < 0) continue;
          for (let v = Math.max(0, y - 6); v <= Math.min(HM - 1, y + 6); v += 6) x = Math.max(x, borde[v]! + aire - g.izq[y]!);
        }
        if (x < -1e5) x = fin + aire;
      }
      for (let y = 0; y < HM; y++) if (g.der[y]! >= 0) borde[y] = Math.max(borde[y]!, x + g.der[y]!);
      fin = Math.max(fin, x + g.w);
      sitio.push([g, x]);
    }
    return { sitio, w: fin };
  }

  /** Elige la anchura de letra que más se acerca al largo ideal, y estira o encoge lo que falte. */
  function ajustar(texto: string, ideal: number, aire: number, min: number, max: number) {
    const meta = ideal * HM;
    let mejor: Ancho = 'normal';
    let menor = Infinity;
    for (const a of ANCHOS) {
      let w = 0;
      cm.font = cuerpo(a, 200);
      for (const c of texto) {
        if (c === ' ') {
          w += HM * 0.26;
          continue;
        }
        const m = cm.measureText(c);
        w += ((m.actualBoundingBoxRight + m.actualBoundingBoxLeft) * HM) / (medirMayus() * 200) + aire;
      }
      const e = Math.abs(Math.log(meta / w));
      if (e < menor) {
        menor = e;
        mejor = a;
      }
    }
    const c = componer(texto, mejor, aire);
    return { ...c, r: Math.min(max, Math.max(min, meta / c.w)) };
  }

  /** Una palabra de muro. Todo en alturas de letra; los tramos, respecto al centro de cada letra. */
  function palabra(texto: string, ideal: number, min = 0.86, aire = 0.04): Palabra {
    const c = ajustar(texto, ideal, aire * HM, min, 1.16);
    const k = c.r / HM;
    const w = c.w * k;
    const img = lienzo(Math.round(512 * w), 512);
    const x = img.getContext('2d')!;
    x.imageSmoothingQuality = 'high';
    x.fillStyle = '#000';
    x.fillRect(0, 0, img.width, 512);
    for (const [g, s] of c.sitio) x.drawImage(g.img, 0, HOLGURA, g.w, HM, s * k * 512, 0, g.w * k * 512, 512);
    const letras = c.sitio.map(([g, s]) => {
      const m = (s + g.w / 2) * k;
      return { c: m - w / 2, w: g.w * k, capas: g.capas.map((l) => l.map(({ t, p }) => ({ t: t.map((v) => (s + v) * k - m), p: p.map((v) => v * c.r) }) as Corte)) };
    });
    return { w, img, letras };
  }

  /** Letra i de «que» con la letra j de «quien». La de «quien» se lee en el otro muro, de z grande a pequeño. */
  function piezas(que: Palabra, quien: Palabra): Pieza[] {
    const N = Math.max(que.letras.length, quien.letras.length);
    return Array.from({ length: N }, (_, b) => {
      const B = que.letras[Math.floor((b * que.letras.length) / N)]!;
      const A = quien.letras[Math.floor((b * quien.letras.length) / N)]!;
      const alReves = ([e, f, g, h]: Tramo): Tramo => [-f, -e, -h, -g];
      return { x: B.c, z: -A.c, capas: B.capas.map((l, k) => l.flatMap(({ t: x, p: px }) => A.capas[k]!.map(({ t, p }): Caja => ({ x, px, z: alReves(t), pz: alReves(p) })))) };
    });
  }

  /** Lo que escribe el visitante: huecos de luz en un toldo de w × p metros. */
  function toldo(lineas: string[], w: number, p: number) {
    const img = lienzo(...TOLDO);
    const x = img.getContext('2d')!;
    x.fillStyle = '#000';
    x.fillRect(0, 0, ...TOLDO);
    x.scale(TOLDO[0] / w, TOLDO[1] / p);
    x.imageSmoothingQuality = 'high';
    const mz = p * 0.08;
    const entre = p * 0.07;
    const ancho = w - w * 0.08;
    const alto = (p - mz * 2 - entre * (lineas.length - 1)) / lineas.length;
    lineas.forEach((t, i) => {
      const tilde = /[ÁÉÍÓÚÀÈÒÏÜÑ]/.test(t) ? 0.24 : 0;
      const ha = alto * (1 - tilde);
      const c = ajustar(t, ancho / ha, 0.07 * HM, 0.5, 1.5);
      const real = Math.min(ancho, (c.w * c.r * ha) / HM);
      const k = real / c.w;
      const q = ha / HM;
      const y0 = mz + i * (alto + entre) + alto - ha;
      for (const [g, s] of c.sitio) x.drawImage(g.img, (w - real) / 2 + s * k, y0 - HOLGURA * q, g.w * k, (HM + HOLGURA * 2) * q);
    });
    return img;
  }

  return { palabra, piezas, toldo };
}
