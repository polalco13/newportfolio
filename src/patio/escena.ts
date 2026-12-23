// «Sombras»: unas letras colgadas al sol sobre una piscina de pintura. Sus sombras escriben la frase en los muros
// y el sol escribe en el suelo cuándo y dónde. Aquí se junta todo; cada parte tiene su módulo.
import {
  HalfFloatType, Matrix4, Mesh, NeutralToneMapping, NoColorSpace, PlaneGeometry, Quaternion, RepeatWrapping, Scene, CanvasTexture, Texture, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import type { Que } from '../content/frase';
import { crearBucle } from './bucle';
import { INSUFICIENTE, NIVELES, crearVigia, elegirNivel, nitidez } from './calidad';
import { Encuadre, type Hueco } from './encuadre';
import { crearEscultura } from './escultura';
import { crearGesto, type Mandos } from './gesto';
import { azar, crearGotas } from './gotas';
import { crearLetras } from './letras';
import { crearLuz, laca } from './luz';
import { leerMalla } from './malla';
import { U, materialCielo, materialGota, materialHoja, materialPatio, materialPiscina, texturaObra, texturaPalma } from './materiales';
import { crearOndas } from './ondas';
import { PALETAS } from './paletas';
import { SinFuerza, type Recursos } from './recursos';
import { lineas } from './suelo';
import { VISTAS } from './vistas';

/** Lo que el patio necesita de la página. */
export interface Pagina extends Mandos {
  que(): Que;
  muros(): { quien: string; que: string };
  suelo(): { texto: string; vacio: string[] };
  /** Sitio libre entre la cabecera y la frase. */
  hueco(): Hueco;
  /** Punto del recorte de la imagen fija (object-position), de 0 a 1. */
  recorte(): [number, number];
  /** La gráfica ha fallado: hay que volver a la imagen fija. */
  caer(): void;
}
export interface Patio {
  /** La frase ha cambiado. */
  cambiar(cambio: 'quien' | 'que' | 'detalle'): void;
  /** Las letras asienten: el mensaje sale. */
  asentir(): void;
  /** Un baño de llegada, para enseñar de qué va esto. */
  saludar(): void;
  /** El sitio libre ha cambiado. */
  encuadrar(ya?: boolean): void;
  pausar(si: boolean): void;
  destruir(): void;
}

/** Segundo en el que está hecha la imagen fija: el patio arranca justo ahí. */
export const ARRANQUE = 0.4;
const RELEVO = 0.7; // segundos que la cámara espera a que se funda la imagen fija
const ESTELA = 1.5; // segundos a 60 fps después de que todo se pare
const GRADO = Math.PI / 180;

const suave = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
/** Casi siempre quieto; de vez en cuando, un soplo. */
const soplo = (a: number) => {
  const s = Math.sin(a);
  const k = Math.min(1, Math.max(0, (Math.abs(s) - 0.78) / 0.22));
  return Math.sign(s) * k * k * (3 - 2 * k);
};
/** Deja respirar al hilo principal entre dos trabajos pesados. */
const respiro = () => new Promise((r) => setTimeout(r));

export async function crearPatio(lienzo: HTMLCanvasElement, { modo, malla, rebote, cielo, estuco }: Recursos, pagina: Pagina): Promise<Patio> {
  const V = VISTAS[modo];
  const renderer = new WebGLRenderer({ canvas: lienzo, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) {
    renderer.dispose();
    throw new SinFuerza('sin texturas de coma flotante');
  }
  renderer.toneMapping = NeutralToneMapping;
  const control = new AbortController();
  const { signal } = control;
  let perdido = false;
  lienzo.addEventListener('webglcontextlost', () => {
    perdido = true;
    if (bucle) pagina.caer();
  }, { signal });

  let bucle: ReturnType<typeof crearBucle> | null = null;

  // --- El patio, el cielo y la palmera
  const foto = (img: HTMLImageElement, repite = false) => {
    const t = new Texture(img);
    t.colorSpace = NoColorSpace;
    if (repite) {
      t.wrapS = t.wrapT = RepeatWrapping;
      t.anisotropy = 8;
    }
    t.needsUpdate = true;
    return t;
  };
  const texturas = { uRebote: foto(rebote), uCieloMapa: foto(cielo), uEstuco: foto(estuco, true), uPalma: texturaPalma(), uObra: texturaObra(V.obra) };
  for (const [u, t] of Object.entries(texturas)) U[u as keyof typeof texturas].value = t;
  await respiro();

  const defines = { NTAPS: V.taps, ...V.palmas };
  const nivel = U.uNivel.value;
  U.uLado.value = V.lado;
  U.uVano.value = V.vano;
  U.uEstira.value = V.estira;
  U.uCentro.value.set(...V.centro);
  U.uOrigen.value.set(V.centro[0], nivel, V.centro[2]);
  U.uToldo.value.set(...V.c, V.cabe ? V.cabe.c : (V.ib * V.H * V.mSuelo) / V.m, V.cabe ? V.cabe.d : (V.ia * V.H * V.mSuelo) / V.m);

  const encuadre = new Encuadre(V);
  const ondas = crearOndas(renderer, V.lado, U.uOnda);
  const gotas = crearGotas(materialGota(defines), ondas, nivel);
  const letras = crearLetras(V.capas);
  const escultura = crearEscultura({ renderer, V, defines, letras, ondas, gotas });
  const luz = crearLuz(PALETAS[pagina.que()]);

  // De delante a detrás: lo que queda tapado no se sombrea.
  const escena = new Scene();
  const fondo = new Mesh(new PlaneGeometry(2, 2), materialCielo());
  const patio = new Mesh(leerMalla(malla), materialPatio(defines));
  const piscina = new Mesh(new PlaneGeometry(13, 14).rotateX(-Math.PI / 2).translate(6.3, nivel, 6), materialPiscina(defines));
  piscina.renderOrder = 2;
  patio.renderOrder = 3;
  fondo.renderOrder = 4;
  escena.add(escultura.malla, gotas.malla, piscina, patio, fondo);
  const ejes = new Matrix4().makeBasis(encuadre.der, encuadre.arriba, encuadre.frente.clone().negate());
  for (const [x, y, z, giro, largo, fase] of V.hojas) {
    const o = new Mesh(new PlaneGeometry(1, 0.5, 24, 1).translate(0.5, 0, 0), materialHoja());
    o.material.uniforms.uFase!.value = fase;
    o.position.set(...V.ojo).addScaledVector(encuadre.der, x).addScaledVector(encuadre.arriba, y).addScaledVector(encuadre.frente, z);
    o.quaternion.setFromRotationMatrix(ejes).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), giro));
    o.scale.setScalar(largo);
    escena.add(o);
  }
  escena.traverse((o) => (o.frustumCulled = false));

  const espejo = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 2 });
  const escEspejo = new Scene().add(escultura.reflejo);
  U.uEspejo.value = espejo.texture;

  // --- Lo que dice la frase
  const preparar = () => {
    const { quien, que } = pagina.muros();
    escultura.preparar(quien, que, laca(PALETAS[pagina.que()]));
  };
  let calado = 1;
  function escribir(ya: boolean) {
    const { texto, vacio } = pagina.suelo();
    const t = new CanvasTexture(letras.toldo(lineas(texto, vacio), U.uToldo.value.z, U.uToldo.value.w));
    t.colorSpace = NoColorSpace;
    t.anisotropy = 8;
    if (U.uCalA.value !== U.uCalB.value) U.uCalA.value?.dispose();
    U.uCalA.value = U.uCalB.value ?? t;
    U.uCalB.value = t;
    calado = ya ? 1 : 0;
  }
  U.uCalA.value = U.uCalB.value = null;
  await respiro();
  preparar();
  escultura.cambiar(true);
  await respiro();
  escribir(true);
  await respiro();

  // --- Tamaño y calidad
  const tope = modo === 'm' ? 1.75 : 2;
  let w = 0;
  let h = 0;
  let calidad = NIVELES[0]!;
  function medir() {
    w = lienzo.clientWidth || innerWidth;
    h = lienzo.clientHeight || innerHeight;
    renderer.setPixelRatio(nitidez(calidad, tope, w, h));
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(U.uPantalla.value);
    espejo.setSize(Math.ceil(U.uPantalla.value.x * calidad.espejo), Math.ceil(U.uPantalla.value.y * calidad.espejo));
  }
  function aplicar(n: number) {
    calidad = NIVELES[n]!;
    ondas.tamano(calidad.ondas);
    gotas.limitar(calidad.gotas);
    medir();
  }

  // --- Un fotograma
  let hasta = 0;
  let ultimo = ARRANQUE;
  const despertar = () => (hasta = ultimo + ESTELA);
  const gesto = crearGesto({
    lienzo, signal, encuadre, escultura, ondas, gotas, nivel, mandos: pagina,
    pausado: () => !!bucle?.pausado,
    avisar() {
      despertar();
      bucle?.pedir();
    },
  });
  const brisa = new Matrix4();
  function paso(dt: number, t: number): boolean {
    ultimo = t;
    const mano = gesto.paso(dt);
    if (escultura.hundiendo) escultura.giro.meta = 0;
    else if (gesto.tiron && escultura.bajada < -(escultura.hondo - escultura.alto)) {
      gesto.soltar(); // ya están dentro: cambia de oficio
      pagina.alternar();
    }
    const viento = soplo(t * 0.55 * luz.ritmo);
    escultura.uGiro.value.setFromMatrix4(brisa.makeRotationAxis(encuadre.der, viento * 0.12 * GRADO));
    const letrasVivas = escultura.paso(dt, gesto.tiron, viento !== 0);
    calado = Math.min(1, calado + dt / 0.6);
    U.uCalK.value = suave(calado);
    ondas.paso(dt, t);
    gotas.paso(dt);
    const pintando = luz.paso(dt, t);
    U.uT.value = t;
    const lado = gesto.raton.sx * V.paralaje + Math.sin(t * 0.21) * V.deriva;
    const alto = gesto.raton.sy * V.paralaje * 0.48 + Math.sin(t * 0.17 + 2) * V.deriva * 0.5;
    const encuadrando = encuadre.paso(t > ARRANQUE + RELEVO ? dt : 0, lado, alto);

    escultura.sombrear(encuadre.camara);
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(espejo);
    renderer.clear();
    renderer.render(escEspejo, encuadre.camara);
    renderer.setRenderTarget(null);
    renderer.render(escena, encuadre.camara);
    if (mano || letrasVivas || pintando || encuadrando || calado < 1 || !gotas.quietas) despertar();
    return t < hasta;
  }

  function soltarTodo() {
    control.abort();
    ondas.destruir();
    escultura.destruir();
    espejo.dispose();
    for (const t of Object.values(texturas)) t.dispose();
    U.uCalA.value?.dispose();
    U.uCalB.value?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  // --- Preparación sin que se note: compilar en segundo plano y probar la calidad con todo oculto
  aplicar(0);
  encuadre.comoImagen(w, h, pagina.recorte());
  encuadre.ajustar(w, h, pagina.hueco());
  encuadre.paso(0, 0, 0);
  renderer.setRenderTarget(espejo);
  const listos = [renderer.compileAsync(escEspejo, encuadre.camara)];
  renderer.setRenderTarget(null);
  listos.push(renderer.compileAsync(escena, encuadre.camara));
  await Promise.all(listos);
  const { nivel: elegido, ms } = await elegirNivel(renderer, aplicar, () => {
    escultura.ensuciar(); // como en pleno cambio, que es cuando más cuesta
    paso(0, ARRANQUE);
  });
  if (perdido || ms > INSUFICIENTE) {
    soltarTodo();
    throw perdido ? new Error('se ha perdido la gráfica') : new SinFuerza(`gráfica insuficiente (${Math.round(ms)} ms)`);
  }
  const vigia = crearVigia(elegido, aplicar);
  let contar = () => {};
  if (import.meta.env.MODE === 'pruebas') contar = (await import('./medidor')).medidor({ renderer, U, encuadre, escultura, vigia, aplicar, paso, ms, ARRANQUE, bucle: () => bucle });
  bucle = crearBucle(
    (dt, t) => {
      contar();
      return paso(dt, t);
    },
    vigia.anotar,
    ARRANQUE,
  );

  let espera = 0;
  const observador = new ResizeObserver(() => {
    if (lienzo.clientWidth === w && lienzo.clientHeight === h) return;
    medir();
    encuadre.ajustar(w, h, pagina.hueco(), true);
    paso(0, ultimo);
  });
  observador.observe(lienzo);

  const patioVivo: Patio = {
    cambiar(cambio) {
      const ya = bucle!.pausado;
      despertar();
      patioVivo.encuadrar(); // la frase puede ocupar una línea más
      clearTimeout(espera);
      if (cambio === 'detalle') {
        if (!ya) ondas.golpe(V.c[0] + azar(-1, 1), V.c[1] + azar(-0.4, 0.4), 0.16, -0.016);
        espera = window.setTimeout(() => {
          escribir(ya);
          despertar();
          bucle!.pedir();
        }, 120);
        return;
      }
      luz.pintar(PALETAS[pagina.que()], ya);
      preparar();
      escultura.cambiar(ya);
      bucle!.pedir();
    },
    asentir() {
      if (!bucle!.pausado) escultura.giro.vel += 5;
      despertar();
    },
    saludar() {
      if (!bucle!.pausado) escultura.cambiar(false);
      despertar();
    },
    encuadrar(ya = bucle!.pausado) {
      encuadre.ajustar(w, h, pagina.hueco(), ya);
      despertar();
    },
    pausar: bucle.pausar,
    destruir() {
      clearTimeout(espera);
      observador.disconnect();
      bucle!.destruir();
      soltarTodo();
    },
  };
  return patioVivo;
}
