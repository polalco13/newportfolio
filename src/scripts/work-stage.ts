// El escenario de /work: la mitad fija de la página. Cuatro objetos (una entrada, un presupuesto, una
// nota y un pago) flotan en la portada; al entrar en un proyecto, el suyo baja capa a capa por la pila
// de su sistema mientras la columna de lectura cuenta qué pasa en cada una.
//
// Todo sale del DOM: cada <section data-scene data-kind data-layers="Etiqueta:glifo|…"> es una pila y
// cada [data-stop data-layer="n"] es una parada (-1 = pila cerrada, el objeto encima). El scroll solo
// decide entre qué dos paradas estamos; el resto es amortiguación, así que nada salta.
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Euler,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  SRGBColorSpace,
  Scene,
  Shape,
  Vector3,
  WebGLRenderer,
} from 'three';

type Kind = 'ticket' | 'chart' | 'quote' | 'grade' | 'cover' | 'payment';
type Glyph = 'screen' | 'gate' | 'tables' | 'mail' | 'phone' | 'engine' | 'sheet' | 'file';

const C = {
  ground: 0x1f3038,
  slab: 0x2d4550,
  slabSide: 0x263b45,
  active: 0x1aa3b3,
  paper: 0xf7f9fa,
  soft: 0x8fa3ab,
};
const INK = '#1f3038';
const PAPER = '#f7f9fa';
const ACCENT = '#0d7480';
const MUTED = '#5d6b72';
const FONT = '"Hanken Grotesk Variable", system-ui, sans-serif';

const KINDS: Kind[] = ['ticket', 'quote', 'grade', 'payment', 'cover', 'chart'];
const GAP_OPEN = 1.05;
const GAP_CLOSED = 0.15;
const SLAB = { w: 3.1, h: 0.1, d: 2.2 };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Amortiguación independiente de los fps. */
const k = (dt: number, lambda: number) => 1 - Math.exp(-dt * lambda);

// ── Texturas dibujadas ───────────────────────────────────────────────────────────────────────────

function canvasTexture(w: number, h: number): { tex: CanvasTexture; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, ctx };
}

/** Un QR de mentira pero con su forma: tres esquinas y módulos fijos (no hay que poder leerlo). */
function drawQr(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string): void {
  const n = 21;
  const m = size / n;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) & 0xffff) / 0xffff;
  ctx.fillStyle = color;
  const finder = (cx: number, cy: number) => {
    ctx.fillRect(x + cx * m, y + cy * m, 7 * m, 7 * m);
    ctx.fillStyle = PAPER;
    ctx.fillRect(x + (cx + 1) * m, y + (cy + 1) * m, 5 * m, 5 * m);
    ctx.fillStyle = color;
    ctx.fillRect(x + (cx + 2) * m, y + (cy + 2) * m, 3 * m, 3 * m);
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const corner = (i < 8 && j < 8) || (i > 12 && j < 8) || (i < 8 && j > 12);
      if (!corner && rnd() > 0.52) ctx.fillRect(x + i * m, y + j * m, m + 0.5, m + 0.5);
    }
  finder(0, 0);
  finder(14, 0);
  finder(0, 14);
}

type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number, state: number) => void;

const PAINT: Record<Kind, Painter> = {
  // La entrada cambia con cada capa: en la cesta, pagada, guardada, con su QR y validada.
  ticket(ctx, w, h, state) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, w, h);
    const stub = w * 0.725;
    ctx.fillStyle = INK;
    ctx.font = `600 ${h * 0.15}px ${FONT}`;
    ctx.fillText('bitllets.cat', w * 0.06, h * 0.26);
    ctx.font = `500 ${h * 0.085}px ${FONT}`;
    ctx.fillStyle = MUTED;
    ctx.fillText('General admission · 1 ticket', w * 0.06, h * 0.42);
    ctx.fillStyle = INK;
    ctx.font = `600 ${h * 0.26}px ${FONT}`;
    ctx.fillText('18,00 €', w * 0.06, h * 0.8);
    const status = ['Reserved', 'Paid', 'Stored', 'Signed', 'Valid at the door'][clamp(state, 0, 4)];
    ctx.font = `600 ${h * 0.085}px ${FONT}`;
    const tw = ctx.measureText(status).width;
    ctx.fillStyle = state >= 1 ? ACCENT : '#dfe6e9';
    const cx = stub - tw - h * 0.24;
    ctx.fillRect(cx, h * 0.62, tw + h * 0.12, h * 0.19);
    ctx.fillStyle = state >= 1 ? '#fff' : INK;
    ctx.fillText(status, cx + h * 0.06, h * 0.75);
    // Matriz: vacía hasta que la entrada se firma.
    const q = h * 0.62;
    const qx = stub + (w - stub - q) / 2;
    const qy = (h - q) / 2;
    if (state >= 3) drawQr(ctx, qx, qy, q, state >= 4 ? ACCENT : INK);
    else {
      ctx.fillStyle = '#e4eaed';
      ctx.fillRect(qx, qy, q, q);
    }
  },
  quote(ctx, w, h) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = INK;
    ctx.font = `600 ${w * 0.1}px ${FONT}`;
    ctx.fillText('Quote', w * 0.1, h * 0.14);
    ctx.font = `500 ${w * 0.055}px ${FONT}`;
    const rows: [string, string][] = [
      ['2 × Line array', '240,00'],
      ['8 × LED par', '96,00'],
      ['1 × Mixer', '60,00'],
      ['Delivery', '45,00'],
    ];
    rows.forEach(([a, b], i) => {
      const y = h * (0.3 + i * 0.1);
      ctx.fillStyle = INK;
      ctx.fillText(a, w * 0.1, y);
      ctx.fillStyle = MUTED;
      ctx.fillText(b, w * 0.9 - ctx.measureText(b).width, y);
    });
    ctx.fillStyle = ACCENT;
    ctx.fillRect(w * 0.1, h * 0.74, w * 0.8, h * 0.13);
    ctx.fillStyle = '#fff';
    ctx.font = `600 ${w * 0.075}px ${FONT}`;
    ctx.fillText('441,00 €', w * 0.14, h * 0.83);
  },
  grade(ctx, w, h) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e4eaed';
    for (let i = 0; i < 9; i++) ctx.fillRect(w * 0.1, h * (0.52 + i * 0.05), w * 0.8, h * 0.012);
    ctx.fillStyle = INK;
    ctx.font = `500 ${w * 0.06}px ${FONT}`;
    ctx.fillText('Calculus II · final exam', w * 0.1, h * 0.13);
    ctx.font = `600 ${w * 0.36}px ${FONT}`;
    ctx.fillText('2,3', w * 0.09, h * 0.43);
    ctx.fillStyle = ACCENT;
    ctx.font = `600 ${w * 0.06}px ${FONT}`;
    ctx.fillText('is what you need to pass', w * 0.1, h * 0.93);
  },
  // Una cifra de un panel de EcommGuard: título, variación y barras de doce meses (de ejemplo).
  chart(ctx, w, h) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = ACCENT;
    ctx.fillRect(0, 0, w, h * 0.07);
    ctx.fillStyle = MUTED;
    ctx.font = `500 ${h * 0.085}px ${FONT}`;
    ctx.fillText('Sales this month', w * 0.07, h * 0.24);
    ctx.fillStyle = INK;
    ctx.font = `600 ${h * 0.2}px ${FONT}`;
    ctx.fillText('+12%', w * 0.07, h * 0.47);
    const bars = [0.42, 0.5, 0.46, 0.58, 0.55, 0.62, 0.6, 0.7, 0.66, 0.74, 0.8, 0.92];
    const bw = (w * 0.86) / bars.length;
    bars.forEach((b, i) => {
      ctx.fillStyle = i === bars.length - 1 ? ACCENT : '#c9d5da';
      const bh = h * 0.36 * b;
      ctx.fillRect(w * 0.07 + i * bw, h * 0.92 - bh, bw * 0.62, bh);
    });
  },
  // La carátula de Batty: su color pinta la app, así que cambia en cada capa.
  cover(ctx, w, h, state) {
    const tones = [
      ['#6e58be', '#f7f9fa'],
      ['#f06a1c', '#1f1a33'],
      ['#6f8bb8', '#f7f9fa'],
      ['#b5f23d', '#1f1a33'],
      ['#0d7480', '#f7f9fa'],
    ];
    const [bg, fg] = tones[clamp(state, 0, tones.length - 1)];
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg;
    ctx.font = `600 ${w * 0.075}px ${FONT}`;
    ctx.fillText('Now playing', w * 0.09, h * 0.15);
    // Ondas de la canción, de alturas fijas.
    const bars = [0.35, 0.6, 0.85, 0.5, 0.95, 0.7, 0.4, 0.8, 0.55, 0.3, 0.65, 0.45];
    const bw = (w * 0.82) / bars.length;
    bars.forEach((b, i) => {
      const bh = h * 0.42 * b;
      ctx.fillRect(w * 0.09 + i * bw, h * 0.66 - bh, bw * 0.55, bh);
    });
    ctx.font = `700 ${w * 0.15}px ${FONT}`;
    ctx.fillText('batty', w * 0.09, h * 0.9);
  },
  payment(ctx, w, h) {
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = PAPER;
    ctx.fillRect(w * 0.08, h * 0.12, w * 0.84, h * 0.2);
    ctx.fillStyle = INK;
    ctx.font = `600 ${w * 0.075}px ${FONT}`;
    ctx.fillText('TocToc', w * 0.14, h * 0.2);
    ctx.font = `500 ${w * 0.065}px ${FONT}`;
    ctx.fillStyle = MUTED;
    ctx.fillText('Bakery · card', w * 0.14, h * 0.275);
    ctx.fillStyle = PAPER;
    ctx.font = `600 ${w * 0.2}px ${FONT}`;
    ctx.fillText('−3,40 €', w * 0.1, h * 0.58);
    ctx.fillStyle = '#19a3b3';
    ctx.fillRect(w * 0.1, h * 0.68, w * 0.5, h * 0.035);
    ctx.fillStyle = '#3d5661';
    ctx.fillRect(w * 0.1, h * 0.75, w * 0.8, h * 0.035);
    ctx.fillRect(w * 0.1, h * 0.82, w * 0.65, h * 0.035);
  },
};

// ── Actores: los cuatro objetos ──────────────────────────────────────────────────────────────────

interface Actor {
  kind: Kind;
  mesh: Object3D;
  repaint: (state: number) => void;
  state: number;
  /** Tamaño aproximado (ancho, alto) para colocarlo. */
  size: [number, number];
}

function makeActor(kind: Kind): Actor {
  const side = new MeshStandardMaterial({ color: kind === 'payment' ? 0x16242a : 0xdfe6e9, roughness: 0.8 });
  let mesh: Mesh;
  let size: [number, number];
  let px: [number, number];
  if (kind === 'ticket') {
    size = [2.2, 0.95];
    px = [1024, 442];
  } else if (kind === 'payment') {
    size = [0.78, 1.5];
    px = [512, 984];
  } else if (kind === 'chart') {
    size = [1.25, 0.88];
    px = [710, 500];
  } else if (kind === 'cover') {
    size = [1.3, 1.3];
    px = [640, 640];
  } else {
    size = [1.15, 1.55];
    px = [640, 862];
  }
  const { tex, ctx } = canvasTexture(px[0], px[1]);
  const face = new MeshStandardMaterial({ map: tex, roughness: 0.75, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.42 });
  const [w, h] = size;
  if (kind === 'ticket') {
    // Rectángulo con las dos muescas del talón.
    const r = 0.075;
    const nx = w * 0.225; // la matriz queda a la derecha
    const s = new Shape();
    s.moveTo(-w / 2, -h / 2);
    s.lineTo(nx - r, -h / 2);
    s.absarc(nx, -h / 2, r, Math.PI, 0, true);
    s.lineTo(w / 2, -h / 2);
    s.lineTo(w / 2, h / 2);
    s.lineTo(nx + r, h / 2);
    s.absarc(nx, h / 2, r, 0, Math.PI, true);
    s.lineTo(-w / 2, h / 2);
    s.closePath();
    const geo = new ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false, curveSegments: 12 });
    geo.translate(0, 0, -0.0175);
    // Las tapas llevan como UV las coordenadas de la forma: se pasan a 0–1 y se da la vuelta a la trasera.
    const uv = geo.attributes.uv;
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(nor.getZ(i)) < 0.5) continue;
      const u = pos.getX(i) / w + 0.5;
      uv.setXY(i, nor.getZ(i) > 0 ? u : 1 - u, pos.getY(i) / h + 0.5);
    }
    mesh = new Mesh(geo, [face, side]);
  } else {
    const geo = new BoxGeometry(w, h, kind === 'payment' ? 0.09 : 0.025);
    mesh = new Mesh(geo, [side, side, side, side, face, side]);
  }
  const actor: Actor = {
    kind,
    mesh,
    size,
    state: -1,
    repaint(wanted) {
      // Solo la entrada y la carátula cambian de dibujo con la capa; los demás se pintan una vez.
      const state = kind === 'ticket' || kind === 'cover' ? wanted : 0;
      if (state === actor.state) return;
      actor.state = state;
      PAINT[kind](ctx, px[0], px[1], state);
      tex.needsUpdate = true;
    },
  };
  actor.repaint(0);
  return actor;
}

// ── Pilas: las capas de cada sistema ─────────────────────────────────────────────────────────────

interface Slab {
  group: Group;
  top: MeshStandardMaterial;
  glyph: Object3D;
  label: HTMLElement;
  glow: number;
  /** Lo último escrito en la etiqueta, para no tocar el DOM si no cambia. */
  shown: boolean;
  lit: boolean;
  at: string;
}
interface Stack {
  id: string;
  kind: Kind;
  group: Group;
  slabs: Slab[];
  presence: number;
  open: number;
  pos: number;
}

const mat = (color: number, rough = 0.85) => new MeshStandardMaterial({ color, roughness: rough });

function makeGlyph(glyph: Glyph): Object3D {
  const g = new Group();
  const box = (w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) => {
    const m = new Mesh(new BoxGeometry(w, h, d), mat(color));
    m.position.set(x, y + h / 2, z);
    g.add(m);
    return m;
  };
  switch (glyph) {
    case 'screen': {
      const s = box(1.5, 0.92, 0.05, C.paper, 0, 0.02, -0.5);
      s.rotation.x = -0.14;
      box(1.5, 0.12, 0.06, C.soft, 0, 0.84, -0.61).rotation.x = -0.14;
      box(0.5, 0.3, 0.02, C.active, -0.4, 0.3, -0.47).rotation.x = -0.14;
      break;
    }
    case 'gate':
      box(0.62, 0.5, 0.9, C.soft, -0.3, 0, 0);
      box(0.5, 0.02, 0.32, C.paper, -0.3, 0.5, 0.2);
      box(0.7, 0.03, 0.44, C.active, 0.55, 0.3, 0).rotation.z = 0.5;
      break;
    case 'tables':
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 4; c++)
          box(0.58, 0.07, 0.4, r === 1 && c === 2 ? C.active : C.soft, -1.05 + c * 0.7, 0, -0.55 + r * 0.55);
      break;
    case 'mail': {
      box(1.2, 0.07, 0.8, C.paper);
      const flap = new Mesh(new ConeGeometry(0.62, 0.02, 3), mat(C.soft));
      flap.position.set(0, 0.085, -0.12);
      flap.scale.set(1, 1, 0.62);
      flap.rotation.y = Math.PI;
      g.add(flap);
      break;
    }
    case 'phone': {
      const p = box(0.52, 1.02, 0.06, 0x16242a, 0, 0.02, -0.2);
      p.rotation.x = -0.2;
      const s = box(0.44, 0.9, 0.02, C.paper, 0, 0.08, -0.17);
      s.rotation.x = -0.2;
      break;
    }
    case 'engine':
      for (const [r, x, z] of [[0.42, -0.45, 0], [0.3, 0.28, 0.28], [0.22, 0.42, -0.3]] as const) {
        const cyl = new Mesh(new CylinderGeometry(r, r, 0.12, 10), mat(r > 0.4 ? C.active : C.soft));
        cyl.position.set(x, 0.06, z);
        cyl.userData.spin = r > 0.4 ? 0.5 : -0.9;
        g.add(cyl);
      }
      break;
    case 'sheet':
      box(0.85, 0.03, 1.15, C.paper, -0.2, 0, 0);
      box(0.85, 0.03, 1.15, C.soft, 0.25, 0.03, 0.1).rotation.y = 0.2;
      break;
    case 'file':
      box(1.0, 0.7, 0.5, C.soft);
      box(0.9, 0.08, 0.4, C.active, 0, 0.7, 0);
      break;
  }
  return g;
}

function makeStack(section: HTMLElement, labels: HTMLElement): Stack {
  const group = new Group();
  const defs = (section.dataset.layers ?? '').split('|').filter(Boolean);
  const slabs: Slab[] = defs.map((def) => {
    const [label, glyph = 'tables'] = def.split(':');
    const top = mat(C.slab);
    const sideM = mat(C.slabSide);
    const body = new Mesh(new BoxGeometry(SLAB.w, SLAB.h, SLAB.d), [sideM, sideM, top, sideM, sideM, sideM]);
    const g = new Group();
    g.add(body);
    const gl = makeGlyph(glyph as Glyph);
    gl.position.set(0.7, SLAB.h / 2, -0.4);
    gl.scale.setScalar(0.66);
    g.add(gl);
    group.add(g);
    const el = document.createElement('span');
    el.textContent = label;
    labels.append(el);
    return { group: g, top, glyph: gl, label: el, glow: 0, shown: false, lit: false, at: '' };
  });
  group.visible = false;
  return { id: section.dataset.scene!, kind: section.dataset.kind as Kind, group, slabs, presence: 0, open: 0, pos: -1 };
}

// ── Paradas y scroll ─────────────────────────────────────────────────────────────────────────────

interface Stop {
  el: HTMLElement;
  scene: string;
  layer: number;
  y: number;
}

/** Deja pasar un turno: el arranque va en trozos cortos para no bloquear la página. */
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

export async function mountStage(root: HTMLElement): Promise<void> {
  const canvas = root.querySelector('canvas')!;
  const labels = root.querySelector<HTMLElement>('.stage-labels')!;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Sin WebGL se queda el cartel estático; se pregunta antes para que three.js no llene la consola.
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') ?? probe.getContext('webgl');
  if (!gl) return;
  gl.getExtension('WEBGL_lose_context')?.loseContext();

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch {
    return; // sin WebGL se queda el cartel estático del CSS
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(C.ground);

  const scene = new Scene();
  scene.add(new HemisphereLight(0xffffff, 0x33505c, 1.5));
  const sun = new DirectionalLight(0xffffff, 2.1);
  sun.position.set(3, 6, 5);
  scene.add(sun);
  const camera = new PerspectiveCamera(30, 1, 0.1, 80);

  await breathe();
  const actors: Actor[] = [];
  for (const kind of KINDS) {
    const a = makeActor(kind);
    actors.push(a);
    scene.add(a.mesh);
    await breathe();
  }
  const sections = [...document.querySelectorAll<HTMLElement>('[data-scene][data-layers]')];
  const stacks: Stack[] = [];
  for (const section of sections) {
    const s = makeStack(section, labels);
    stacks.push(s);
    scene.add(s.group);
    await breathe();
  }

  const stops: Stop[] = [...document.querySelectorAll<HTMLElement>('[data-stop]')].map((el) => ({
    el,
    scene: (el.closest<HTMLElement>('[data-scene]') ?? el).dataset.scene!,
    layer: Number(el.dataset.layer ?? -1),
    y: 0,
  }));

  let W = 1;
  let H = 1;
  let aspect = 1;
  const measure = () => {
    W = root.clientWidth;
    H = root.clientHeight;
    aspect = W / H;
    renderer.setSize(W, H, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    for (const s of stops) {
      const r = s.el.getBoundingClientRect();
      s.y = r.top + scrollY + Math.min(r.height, innerHeight) / 2;
    }
  };
  // También la columna de lectura: si cambia de alto, las paradas se han movido.
  const sizes = new ResizeObserver(measure);
  sizes.observe(root);
  const column = document.getElementById('read');
  if (column) sizes.observe(column);
  addEventListener('resize', measure);
  document.fonts?.ready.then(() => {
    measure();
    for (const a of actors) {
      const s = a.state;
      a.state = -2;
      a.repaint(s);
    }
  });

  // Dónde lee el visitante: el centro de la ventana, o el centro de lo que queda bajo el escenario en móvil.
  // Se calcula con lo medido en measure(): nada de leer el DOM en cada fotograma.
  const focusLine = () => scrollY + (W > innerWidth * 0.9 ? H + (innerHeight - H) * 0.45 : innerHeight * 0.5);

  const target = { scene: 'hero', pos: -1 };
  let activeStop = -1;
  const readScroll = () => {
    const mid = focusLine();
    let i = 0;
    while (i < stops.length - 1 && stops[i + 1].y <= mid) i++;
    const a = stops[i];
    const b = stops[Math.min(i + 1, stops.length - 1)];
    const f = b === a ? 0 : clamp((mid - a.y) / (b.y - a.y));
    const g = smooth(0.22, 0.78, f); // se queda un rato en cada capa
    if (a.scene === b.scene) {
      target.scene = a.scene;
      target.pos = lerp(a.layer, b.layer, g);
    } else {
      const on = g < 0.5 ? a : b;
      target.scene = on.scene;
      target.pos = on.layer;
    }
    const near = f < 0.5 ? i : Math.min(i + 1, stops.length - 1);
    if (near !== activeStop) {
      stops[activeStop]?.el.classList.remove('on');
      stops[near].el.classList.add('on');
      activeStop = near;
    }
  };

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  // Solo el ratón: un dedo que hace scroll no debe empujar la cámara, ni nada con «reducir movimiento».
  addEventListener('pointermove', (e) => {
    if (reduce || e.pointerType !== 'mouse') return;
    pointer.tx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / innerHeight) * 2 - 1;
  });
  document.documentElement.addEventListener('pointerleave', () => {
    pointer.tx = 0;
    pointer.ty = 0;
  });

  // Sitios de la portada, en unidades de mundo; se cierran si el escenario es estrecho.
  const HERO: [number, number, number, number][] = [
    [-0.55, 1.25, 0.5, -0.14],
    [1.05, 0.1, -0.6, 0.1],
    [-1.05, -0.75, -0.3, 0.12],
    [0.15, -1.5, 0.8, -0.08],
    [1.15, -1.6, -0.4, 0.12],
    [1.25, 1.55, -0.8, 0.1],
  ];
  const tmpQ = new Quaternion();
  const tmpE = new Euler(0, 0, 0, 'YXZ');
  const tmpV = new Vector3();
  const tmpC = new Color();
  const colSlab = new Color(C.slab);
  const colActive = new Color(C.active);
  const look = new Vector3();
  const cam = { y: 0, hero: 1 };

  const slabY = (stack: Stack, i: number) => ((stack.slabs.length - 1) / 2 - i) * lerp(GAP_CLOSED, GAP_OPEN, stack.open);

  let last = performance.now();
  let visible = true;
  new IntersectionObserver((entries) => (visible = entries[entries.length - 1].isIntersecting)).observe(root);

  const frame = (now: number) => {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) {
      last = now;
      return;
    }
    const dt = reduce ? 1 : Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = reduce ? 0 : now / 1000;
    readScroll();
    pointer.x += (pointer.tx - pointer.x) * k(dt, 4);
    pointer.y += (pointer.ty - pointer.y) * k(dt, 4);
    const inHero = target.scene === 'hero';
    cam.hero += ((inHero ? 1 : 0) - cam.hero) * k(dt, 3.2);
    const narrow = clamp(aspect / 0.95, 0.55, 1);

    let focusY = 0;
    for (const stack of stacks) {
      const mine = stack.id === target.scene;
      stack.presence += ((mine ? 1 : 0) - stack.presence) * k(dt, mine ? 4 : 6);
      stack.pos += ((mine ? target.pos : -1) - stack.pos) * k(dt, 7);
      stack.open = clamp(stack.pos + 1) * (1 - clamp(stack.pos - (stack.slabs.length - 1)));
      stack.group.visible = stack.presence > 0.01;
      if (!stack.group.visible) continue;
      const p = stack.presence;
      stack.group.position.set((1 - p) * 5.5, (1 - p) * -1.2, (1 - p) * -3);
      stack.group.scale.setScalar(lerp(0.55, 1, p));
      stack.group.rotation.y = (1 - p) * 0.9;
      stack.slabs.forEach((slab, i) => {
        const d = Math.abs(stack.pos - i);
        const want = stack.pos > -0.5 ? 1 - smooth(0.15, 0.6, d) : 0;
        slab.glow += (want - slab.glow) * k(dt, 9);
        slab.group.position.y = slabY(stack, i) + slab.glow * 0.04;
        slab.top.color.copy(tmpC.copy(colSlab).lerp(colActive, slab.glow * 0.85));
        slab.glyph.scale.setScalar(0.66 * (stack.open * (0.86 + slab.glow * 0.2)));
        slab.glyph.traverse((o) => {
          if (o.userData.spin) o.rotation.y = t * o.userData.spin * (0.4 + slab.glow * 2.2);
        });
        const lit = slab.glow > 0.5;
        if (lit !== slab.lit) {
          slab.lit = lit;
          slab.label.classList.toggle('on', lit);
        }
      });
      if (mine) focusY = stack.pos <= -1 || stack.pos >= stack.slabs.length - 0.5 ? 0.3 : lerp(slabY(stack, 0), slabY(stack, stack.slabs.length - 1), clamp(stack.pos / Math.max(1, stack.slabs.length - 1))) * 0.5;
    }

    // Cámara: de frente en la portada, en tres cuartos sobre la pila.
    cam.y += (focusY - cam.y) * k(dt, 3.5);
    const dist = 1 / narrow;
    const hx = pointer.x * 0.35;
    const hy = -pointer.y * 0.25;
    camera.position.set(
      lerp(4.9 * dist, 0, cam.hero) + hx,
      lerp(3.9 * dist + cam.y, 0.1, cam.hero) + hy,
      lerp(8.6 * dist, 8.2 * dist, cam.hero),
    );
    look.set(0, lerp(cam.y, 0, cam.hero), 0);
    camera.lookAt(look);

    actors.forEach((actor, i) => {
      const stack = stacks.find((s) => s.kind === actor.kind);
      const m = actor.mesh;
      let scale = 1;
      if (inHero) {
        const [x, y, z, tilt] = HERO[i];
        tmpV.set(x * narrow * 1.15, y * narrow + Math.sin(t * 0.7 + i * 1.7) * 0.07, z);
        tmpE.set(pointer.y * 0.12 + Math.sin(t * 0.5 + i) * 0.05, pointer.x * 0.3 + tilt * 2 + Math.sin(t * 0.4 + i * 2) * 0.1, tilt);
        scale = narrow * (actor.kind === 'ticket' ? 1.08 : 1);
        if (root.dataset.hot === actor.kind) {
          tmpV.z += 1.6;
          tmpV.x *= 0.5;
          tmpV.y *= 0.5;
          scale *= 1.18;
        }
        actor.repaint(actor.kind === 'ticket' ? 3 : 0);
      } else if (stack && stack.id === target.scene) {
        const p = stack.pos;
        const n = stack.slabs.length;
        if (p <= 0) {
          // De flotar encima de la pila cerrada a posarse en la primera capa.
          const u = clamp(p + 1);
          const top = slabY(stack, 0) + 0.12;
          tmpV.set(lerp(0, -0.35, u), lerp(top + 1.25, top, u), lerp(0.9, 0.35, u));
          tmpE.set(lerp(-0.25, -Math.PI / 2, u), lerp(0.55 + Math.sin(t * 0.6) * 0.12, 0.2, u), 0);
          scale = lerp(1.05, 0.82, u);
        } else if (p > n - 1) {
          const u = clamp(p - (n - 1));
          const from = slabY(stack, n - 1) + 0.12;
          tmpV.set(lerp(-0.35, 0, u), lerp(from, 1.35, u), lerp(0.35, 0.9, u));
          tmpE.set(lerp(-Math.PI / 2, -0.25, u), lerp(0.2, 0.55 + Math.sin(t * 0.6) * 0.12, u), 0);
          scale = lerp(0.82, 1.05, u);
        } else {
          const i0 = Math.min(Math.floor(p), n - 1);
          const u = p - i0;
          const arc = Math.sin(Math.PI * u);
          const y0 = slabY(stack, i0) + 0.12;
          const y1 = slabY(stack, Math.min(i0 + 1, n - 1)) + 0.12;
          // Sale por delante de la capa, se levanta para que se lea y se posa en la siguiente.
          tmpV.set(-0.35 - arc * 0.12, lerp(y0, y1, u) + arc * 0.3, 0.35 + arc * 1.1);
          tmpE.set(-Math.PI / 2 + arc * 0.9, 0.2 + arc * 0.3, 0);
          scale = 0.82 + arc * 0.1;
        }
        actor.repaint(Math.round(clamp(p, 0, n - 1)));
      } else {
        // Fuera de escena: aparcado arriba, pequeño.
        tmpV.set(i % 2 ? 6 : -6, 4.5, -4);
        tmpE.set(0, 0, 0);
        scale = 0.01;
      }
      m.position.lerp(tmpV, k(dt, 5.5));
      m.quaternion.slerp(tmpQ.setFromEuler(tmpE), k(dt, 6));
      m.scale.setScalar(lerp(m.scale.x, scale, k(dt, 6)));
      m.visible = m.scale.x > 0.03;
    });

    renderer.render(scene, camera);

    // Etiquetas de las capas, pegadas al canto izquierdo de cada una.
    for (const stack of stacks)
      stack.slabs.forEach((slab) => {
        const show = stack.presence > 0.6 && stack.open > 0.55;
        if (show !== slab.shown) {
          slab.shown = show;
          slab.label.style.opacity = show ? '1' : '0';
        }
        if (!show) return;
        slab.group.getWorldPosition(tmpV);
        tmpV.x -= SLAB.w / 2;
        tmpV.z += SLAB.d / 2;
        tmpV.project(camera);
        const at = `translate(${Math.round(((tmpV.x + 1) / 2) * W - 12)}px, ${Math.round(((1 - tmpV.y) / 2) * H + 10)}px)`;
        if (at !== slab.at) {
          slab.at = at;
          slab.label.style.transform = at;
        }
      });
  };
  measure();
  // Los programas se compilan sin parar el hilo; las pilas van ocultas pero comparten los de los objetos.
  await renderer.compileAsync(scene, camera).catch(() => {});
  root.classList.add('live');
  requestAnimationFrame(frame);
}
