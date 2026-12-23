// Las letras colgadas: cómo están hechas, cómo se hunden en la pintura y salen chorreando, y las sombras que escriben la frase.
import {
  CanvasTexture, DepthTexture, LinearFilter, LinearMipmapLinearFilter, Matrix3, Mesh, NearestFilter, NoColorSpace, PlaneGeometry, RedFormat, RGBAFormat, Scene, UnsignedByteType, UnsignedIntType,
  Vector2, Vector3, WebGLRenderTarget, type IUniform, type PerspectiveCamera, type WebGLRenderer,
} from 'three';
import { Muelle } from './bucle';
import { azar, type Gotas } from './gotas';
import { corte, type Caja, type Pieza, type crearLetras } from './letras';
import { ATRIBUTOS, U, geometriaCapa, materialLetra, materialPieza, materialSombra } from './materiales';
import type { Ondas } from './ondas';
import type { Vista } from './vistas';

const MAX_CAJAS = 1400;
const SIN_BANO = 9; // metros de pintura escurrida a partir de los que una pieza está limpia
const LETRAS_SUELTAS = 9;
const CABLE = -1; // en el sitio del tono

interface Contexto {
  renderer: WebGLRenderer;
  V: Vista;
  defines: Record<string, string | number>;
  letras: ReturnType<typeof crearLetras>;
  ondas: Ondas;
  gotas: Gotas;
}
interface Montaje {
  alto: number;
  sitio: { m: number; a: number; b: number };
  piezas: Pieza[];
  rotulos: { img: HTMLCanvasElement; w: number }[];
  laca: [Vector3, Vector3];
}
export type Escultura = ReturnType<typeof crearEscultura>;

export function crearEscultura({ renderer, V, defines, letras, ondas, gotas }: Contexto) {
  const nivel = U.uNivel.value;
  const altoIdeal = V.H / V.m;
  const largoMax = V.ib * (V.cabe ? 1.3 : 1.12);
  const hondo = V.centro[1] - nivel + altoIdeal / 2 + 0.14; // lo que baja una pieza hasta desaparecer
  const medio = (Math.hypot(largoMax, V.ia) * V.H) / V.m / 2 + 0.24;

  // --- Geometría: una caja por capa y tramo, todas en una sola llamada
  const geo = geometriaCapa(MAX_CAJAS);
  const listas = ATRIBUTOS.map((n) => geo.attributes[n]!.array as Float32Array);
  const uGiro: IUniform<Matrix3> = { value: new Matrix3() };
  const uLaca = { value: Array.from({ length: 4 }, () => new Vector3()) }; // frente y lado, en las dos últimas
  const malla = new Mesh(geo, materialPieza(defines, uGiro, { uLaca }));
  const reflejo = new Mesh(geo, materialPieza(defines, uGiro, { uLaca }, true));

  // --- Sombras: la pieza vista a lo largo de cada eje, y la letra exacta para cuando está quieta
  const uEje = { value: 0 };
  const escena = new Scene();
  const bulto = new Mesh(geo, materialSombra(uGiro, uEje));
  const rotulo = new Mesh(new PlaneGeometry(1, 1), materialLetra());
  rotulo.renderOrder = 2;
  escena.add(bulto, rotulo);
  for (const o of [malla, reflejo, bulto, rotulo]) o.frustumCulled = false;
  const fondos = (['uProA', 'uProB', 'uProC'] as const).map((u) => {
    const profundidad = new DepthTexture(1024, 1024, UnsignedIntType);
    profundidad.minFilter = profundidad.magFilter = NearestFilter;
    U[u].value = profundidad;
    return new WebGLRenderTarget(1024, 1024, { format: RedFormat, type: UnsignedByteType, depthTexture: profundidad });
  });
  const mascaras = (['uMasA', 'uMasB'] as const).map((u) => {
    const t = new WebGLRenderTarget(V.mapa, V.mapa, { format: RGBAFormat, type: UnsignedByteType, samples: 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
    U[u].value = t.texture;
    return t;
  });
  const rotulos: ({ t: CanvasTexture; w: number } | null)[] = [null, null];
  U.uR.value = medio;
  U.uBlando.value = 0.0055 / (2 * medio);
  U.uLod.value = V.lod - 0.6;

  // --- Estado
  let siguiente: Montaje | null = null;
  let piezas: Pieza[] = [];
  let cajas: { b: number; k: number; c: Caja; x: number; z: number }[] = [];
  let alto = altoIdeal;
  let fase: 'quieta' | 'hundir' | 'salir' = 'quieta';
  let reloj = 0;
  let sucia = true;
  let sentido = 1;
  let vuela = false;
  let maxima = 0;
  let pendientes = 2; // fotogramas en los que aún hay que redibujar las sombras
  /** Cada pieza: altura (m), velocidad, cuánta pintura ha escurrido (m) y hasta dónde se ha mojado. */
  const alturas = Array.from({ length: LETRAS_SUELTAS }, () => ({ v: 0, vel: 0, bano: SIN_BANO, moja: -9 }));
  const giro = new Muelle(0, 46, 6.4);

  /** Calcula las piezas de unas palabras; se montan cuando nadie las ve. */
  function preparar(quien: string, que: string, laca: [Vector3, Vector3]) {
    const B = letras.palabra(que, V.ib, V.min);
    const A = letras.palabra(quien, V.ia, V.min, 0.034);
    const h = altoIdeal * Math.min(1, largoMax / B.w);
    const wa = A.w * h;
    const wb = B.w * h;
    let sitio = { m: V.m, a: V.a[0], b: V.b[0] };
    if (V.cabe) {
      const m = Math.min(V.m, V.cabe.a[1] / wa, V.cabe.b[1] / wb);
      sitio = { m, a: V.cabe.a[0] + (wa * m) / 2, b: V.cabe.b[0] + (wb * m) / 2 };
    }
    siguiente = {
      alto: h,
      sitio,
      laca,
      piezas: letras.piezas(B, A).map((q) => ({ x: q.x * h, z: q.z * h, capas: q.capas.map((l) => l.map((c) => ({ ...c, x: c.x.map((v) => v * h), z: c.z.map((v) => v * h) }) as Caja)) })),
      rotulos: [A, B].map(({ img, w }) => ({ img, w: (w * h) / 2 })),
    };
  }
  function montar() {
    if (!siguiente) return;
    const n = siguiente;
    siguiente = null;
    alto = n.alto;
    piezas = n.piezas;
    U.uCenA.value.set(n.sitio.a, V.a[1], n.sitio.m);
    U.uCenB.value.set(n.sitio.b, V.a[1], n.sitio.m);
    n.rotulos.forEach(({ img, w }, i) => {
      rotulos[i]?.t.dispose();
      const t = new CanvasTexture(img);
      t.colorSpace = NoColorSpace;
      t.anisotropy = 8;
      rotulos[i] = { t, w };
    });
    uLaca.value[2]!.copy(n.laca[0]);
    uLaca.value[3]!.copy(n.laca[1]);
    cajas = piezas.flatMap((q, b) => q.capas.flatMap((l, k) => l.map((c) => ({ b, k, c, x: q.x, z: q.z }))));
    sucia = true;
  }
  /** Todo cambio pasa por la pintura: se hunden, se cambian abajo y salen chorreando. */
  function cambiar(ya: boolean) {
    if (ya) {
      montar();
      for (const a of alturas) Object.assign(a, { v: 0, vel: 0, bano: SIN_BANO });
      giro.v = giro.vel = 0;
      fase = 'quieta';
      U.uReposo.value = 1;
    } else if (fase !== 'hundir') {
      fase = 'hundir';
      reloj = 0;
    }
  }

  // --- La torsión: cada altura repite el giro del cable con un poco de retraso; las de abajo, las últimas. Y cada pieza, después de la anterior.
  // Dos capas vecinas comparten el giro del borde que las une: así la letra se retuerce como una cinta, sin escalones.
  const historia: [number, number][] = [];
  let ahora = 0;
  function apuntar(dt: number) {
    ahora += dt;
    historia.push([ahora, giro.v]);
    while (historia.length > 2 && historia[1]![0] < ahora - 0.75) historia.shift();
    maxima = historia.reduce((m, [, v]) => Math.max(m, Math.abs(v)), 0);
  }
  function giroHace(d: number) {
    const t = ahora - d;
    let i = historia.length - 1;
    while (i > 0 && historia[i]![0] > t) i--;
    const a = historia[i];
    const b = historia[i + 1];
    if (!a) return 0;
    if (!b) return a[1];
    return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0] || 1)));
  }

  /** Sube y baja las piezas. tiron: metros que las hunde la mano (negativo), o 0. Devuelve si algo se ha movido. */
  function nadar(dt: number, tiron: number) {
    reloj += dt;
    let mueve = false;
    let abajo = 0;
    piezas.forEach((pieza, b) => {
      const a = alturas[b]!;
      const antes = a.v;
      const turno = b * (fase === 'hundir' ? 0.05 : 0.075);
      if (fase === 'hundir') {
        if (reloj > turno) {
          a.vel -= 15 * dt;
          if (a.v < -hondo + alto) a.vel *= Math.exp(-2.4 * dt);
          a.v += a.vel * dt;
        }
        if (a.v < -hondo) {
          a.v = -hondo;
          a.vel = 0;
          abajo++;
        }
      } else {
        const meta = tiron ? Math.max(-hondo * 0.8, tiron) : fase === 'salir' && reloj < turno ? -hondo : 0;
        a.vel += ((meta - a.v) * (tiron ? 120 : 34) - a.vel * (tiron ? 17 : 9.6)) * dt;
        a.v += a.vel * dt;
        if (!meta && Math.abs(a.v) < 4e-4 && Math.abs(a.vel) < 4e-3) a.v = a.vel = 0;
      }
      const cy = V.centro[1] + a.v;
      const pie = cy - alto / 2 - nivel;
      const cima = cy + alto / 2 - nivel;
      const x = V.centro[0] + pieza.x;
      const z = V.centro[2] + pieza.z;
      if (pie < 0) {
        if (a.bano >= 2) a.moja = -9; // ya estaba limpia: se moja solo hasta donde entre esta vez
        a.bano = Math.min(a.bano, 0);
      }
      if (cima <= 0) a.moja = alto;
      else if (pie < 0) {
        ondas.golpe(x + azar(-0.05, 0.05), z + azar(-0.05, 0.05), 0.3, a.vel * 0.0034);
        a.moja = Math.max(a.moja, -pie - alto / 2);
      }
      const cruza = (h: number) => h - (a.v - antes) > 0 !== h > 0;
      if (Math.abs(a.vel) > 0.6 && (cruza(pie) || cruza(cima))) {
        gotas.salpicar(x, z, a.vel < 0 ? 13 : 7, a.vel < 0 ? 1.15 : 0.75);
        ondas.golpe(x, z, 0.42, a.vel * 0.006);
      }
      if (pie > 0 && a.bano < 2) {
        // escurre y gotea
        a.bano += dt * (0.34 + a.bano * 0.9);
        if (Math.random() < dt * 11 * Math.exp(-a.bano * 2)) gotas.escurrir(a, x + azar(-0.17, 0.17), V.centro[1] - alto / 2, z + azar(-0.17, 0.17), azar(0.009, 0.02));
        mueve = true;
      }
      if (a.v !== antes) mueve = true;
    });
    const vivas = alturas.slice(0, piezas.length);
    if (fase === 'hundir' && abajo === piezas.length) {
      montar();
      fase = 'salir';
      reloj = 0;
      sentido = -sentido;
      giro.v = -3.4 * sentido;
      giro.vel = 0;
      historia.length = 0;
      for (const a of alturas) Object.assign(a, { v: -hondo, vel: 0, bano: 0, moja: alto });
      mueve = true;
    } else if (fase === 'salir' && vivas.every((a) => a.v === 0)) fase = 'quieta';
    vuela = vivas.some((a) => a.v !== 0);
    return mueve;
  }

  /** Pasa las cajas a la gráfica: cada una con su giro y su altura, y los cables de los que cuelgan. */
  function colocar() {
    const { capas } = V;
    const giros = new Map<number, number>();
    const giroEn = (b: number, k: number) => {
      const clave = b * 1000 + k;
      let a = giros.get(clave);
      if (a === undefined) giros.set(clave, (a = giroHace(0.05 * b + 0.24 * (1 - k / capas))));
      return a;
    };
    const cimas = new Map<number, [number, number, number, number, number, number][]>();
    let n = 0;
    const poner = (...datos: number[][]) => {
      if (n >= MAX_CAJAS) return;
      datos.forEach((d, i) => listas[i]!.set(d, n * 4));
      n++;
    };
    const RECTA = [0, 0, 0, 0];
    for (const { b, k, c, x, z } of cajas) {
      const A = alturas[b]!;
      const a = giroEn(b, k);
      const a1 = giroEn(b, k + 1);
      const y = (corte(k, capas) - 0.5) * alto + A.v;
      const y1 = (corte(k + 1, capas) - 0.5) * alto + A.v; // la misma cuenta que hará la capa de encima
      const pintura = A.bano < 2 ? A.v + Math.min(alto / 2, A.moja) + 0.24 - A.bano * (alto + 0.62) : -99;
      poner(c.x, c.z, [y, y1, a, a1], [x, z, 0.94 + 0.12 * ((b * 0.618) % 1), pintura], c.px, c.pz);
      if (k === capas - 1) {
        if (!cimas.has(b)) cimas.set(b, []);
        cimas.get(b)!.push([c.x.reduce((s, v) => s + v) / 4, c.z.reduce((s, v) => s + v) / 4, x, z, a1, y1]);
      }
    }
    // La eslinga: dos cables que se juntan sobre el eje, y uno hasta arriba
    const g = 0.0042;
    const nudo = 0.2;
    for (const q of cimas.values()) {
      const [, , x, z, a, y] = q[0]!;
      for (const [tx, tz] of q.length > 1 ? [q[0]!, q.at(-1)!] : [q[0]!]) poner([tx - g, tx + g, -g, g], [tz - g, tz + g, -g, g], [y - 0.003, y + nudo, a, a], [x, z, CABLE, -99], RECTA, RECTA);
      poner([-g, g, -g, g], [-g, g, -g, g], [y + nudo, y + 8, 0, 0], [x, z, CABLE, -99], RECTA, RECTA);
    }
    geo.instanceCount = n;
    for (const k of ATRIBUTOS) {
      const at = geo.attributes[k]!;
      if (!('clearUpdateRanges' in at)) continue;
      at.clearUpdateRanges();
      at.addUpdateRange(0, n * 4);
      at.needsUpdate = true;
    }
    sucia = false;
  }

  return {
    malla,
    reflejo,
    escena,
    giro,
    uGiro,
    hondo,
    preparar,
    cambiar,
    get alto() {
      return alto;
    },
    get hundiendo() {
      return fase === 'hundir';
    },
    /** Las esquinas de la derecha de cada pieza, desde el centro (m): por delante y por detrás. */
    get esquinas() {
      const e = new Map<string, [number, number]>();
      for (const { b, c, x, z } of cajas) {
        for (const cz of c.z) {
          const clave = `${b} ${(z + cz).toFixed(1)}`;
          const cx = x + Math.max(...c.x);
          if (cx > (e.get(clave)?.[0] ?? -Infinity)) e.set(clave, [cx, z + cz]);
        }
      }
      return [...e.values()];
    },
    /** Cuánto ha bajado la primera pieza (m, negativo). */
    get bajada() {
      return alturas[0]!.v;
    },
    /** Pide redibujar las piezas y sus sombras en el próximo fotograma. */
    ensuciar() {
      sucia = true;
    },
    /** Un paso: devuelve si las piezas se mueven solas (sin contar la brisa). */
    paso(dt: number, tiron: number, brisa: boolean) {
      giro.paso(dt);
      if (Math.abs(giro.v) < 2e-4 && Math.abs(giro.vel) < 2e-3 && !giro.meta) giro.v = giro.vel = 0;
      apuntar(dt);
      const activa = nadar(dt, tiron) || maxima > 2e-4;
      const mueve = activa || sucia || brisa;
      if (mueve) colocar();
      pendientes = mueve ? 2 : Math.max(0, pendientes - 1);
      // En el aire la sombra es la suya, canto a canto; en cuanto se para, el contorno exacto de la letra.
      const vuelo = Math.min(1, maxima * 5 + (vuela ? 1 : 0));
      U.uReposo.value = vuelo > 0.5 ? 0 : U.uReposo.value + ((vuelo < 0.12 ? 1 : 0) - U.uReposo.value) * (1 - Math.exp(-14 * dt));
      return activa;
    },
    /** Las sombras solo se vuelven a dibujar si algo se ha movido. */
    sombrear(camara: PerspectiveCamera) {
      if (!pendientes) return;
      const dibujar = (t: WebGLRenderTarget, eje: number) => {
        uEje.value = eje;
        renderer.setRenderTarget(t);
        renderer.clear();
        renderer.render(escena, camara);
      };
      rotulo.visible = false;
      fondos.forEach(dibujar);
      rotulo.visible = true;
      const u = rotulo.material.uniforms as { uImg: IUniform; uTam: IUniform<Vector2>; uEspejo: IUniform<number> };
      mascaras.forEach((t, i) => {
        u.uImg.value = rotulos[i]!.t;
        u.uTam.value.set((rotulos[i]!.w * 2) / medio, alto / medio);
        u.uEspejo.value = i ? 1 : -1;
        dibujar(t, i);
      });
    },
    destruir() {
      geo.dispose();
      for (const t of [...fondos, ...mascaras]) t.dispose();
      for (const r of rotulos) r?.t.dispose();
      for (const o of [malla, reflejo, bulto, rotulo]) o.material.dispose();
    },
  };
}
