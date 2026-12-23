// El premio por escribir: el peluche de Pol sale de la pintura cubierto entero, se sacude, saluda y se vuelve a zambullir.
// Solo se descarga cuando alguien envía o copia el mensaje. El modelo (public/models/peluche.glb) mira a +Z, con Y arriba,
// su izquierda en +X, 1,169 de alto y un esqueleto de 13 huesos sin animaciones: los gestos se calculan aquí.
import {
  Euler, Group, LinearFilter, LinearMipmapLinearFilter, Matrix4, NoBlending, Quaternion, Scene, SkinnedMesh, Vector3, WebGLRenderTarget,
  type Bone, type MeshStandardMaterial, type PerspectiveCamera, type WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Muelle } from './bucle';
import { azar, type Gotas } from './gotas';
import { U } from './materiales';
import type { Ondas } from './ondas';
import { materialPeluche, materialSombraPeluche } from './tela';

const MODELO = '/models/peluche.glb';
const ALTO = 1.169;
const HUNDIDO = 0.2; // parte del cuerpo que se queda bajo la pintura mientras saluda
const GRADO = Math.PI / 180;
/** Los momentos de la función (s): sacudida, saludo y zambullida, con su duración. */
const SACUDE = [0.95, 1.25] as const;
const SALUDA = [2.45, 2.7] as const;
const SALTA = 5.5;

const HUESOS = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'LowerArm_L', 'UpperArm_R', 'LowerArm_R', 'UpperLeg_L', 'UpperLeg_R'] as const;
type Hueso = (typeof HUESOS)[number];

/** Dónde sale (m), cuánto mide de pie (m) y hacia dónde mira. */
export interface Sitio { x: number; z: number; alto: number; giro: number }
interface Contexto {
  renderer: WebGLRenderer;
  defines: Record<string, string | number>;
  ondas: Ondas;
  gotas: Gotas;
  camara: PerspectiveCamera;
  espejo: WebGLRenderTarget;
}
export type Peluche = Awaited<ReturnType<typeof crearPeluche>>;

/** Sube y baja entre 0 y 1 a lo largo de un momento, con entrada y salida suaves. */
const momento = (t: number, [desde, dura]: readonly [number, number], borde = 0.22) => {
  const u = Math.min(Math.max(0, t - desde), Math.max(0, desde + dura - t)) / (dura * borde);
  const k = Math.min(1, u);
  return k * k * (3 - 2 * k);
};

export async function crearPeluche({ renderer, defines, ondas, gotas, camara, espejo }: Contexto, sitio: Sitio) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(MODELO);
  const nivel = U.uNivel.value;
  const malla = gltf.scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
  const { map, normalMap, roughnessMap } = malla.material as MeshStandardMaterial;
  (roughnessMap?.image as ImageBitmap | undefined)?.close?.();
  const esqueleto = malla.skeleton;

  // --- El esqueleto en reposo: cada giro se da en los ejes del mundo y se pasa al padre
  gltf.scene.updateMatrixWorld(true);
  const huesos = Object.fromEntries(
    HUESOS.map((n) => {
      const hueso = gltf.scene.getObjectByName(n) as Bone;
      const padre = hueso.parent!.getWorldQuaternion(new Quaternion());
      return [n, { hueso, reposo: hueso.quaternion.clone(), padre, inversa: padre.clone().invert(), giro: [0, 0, 0] as [number, number, number] }];
    }),
  ) as Record<Hueso, { hueso: Bone; reposo: Quaternion; padre: Quaternion; inversa: Quaternion; giro: [number, number, number] }>;
  // El GLB va cuantizado y la escala está en el esqueleto: esta matriz da la posición en reposo de cada vértice.
  const cadera = esqueleto.bones[0]!;
  const uReposa = { value: new Matrix4().multiplyMatrices(cadera.matrixWorld, esqueleto.boneInverses[0]!).multiply(malla.bindMatrix) };

  const uBano = { value: ALTO * 1.5 };
  const comunes = { uColor: { value: map }, uRelieve: { value: normalMap }, uReposa, uBano };
  malla.material = materialPeluche(defines, comunes);
  const reflejo = new SkinnedMesh(malla.geometry, materialPeluche(defines, comunes, true));
  const sombra = new SkinnedMesh(malla.geometry, materialSombraPeluche());
  for (const o of [reflejo, sombra]) o.bind(esqueleto, malla.bindMatrix);
  for (const o of [malla, reflejo, sombra]) o.frustumCulled = false;
  sombra.material.blending = NoBlending;
  const escSombra = new Scene().add(sombra);
  const silueta = new WebGLRenderTarget(256, 256, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });

  const cuerpo = new Group().add(gltf.scene);
  const escala = sitio.alto / ALTO;
  const pie = nivel - sitio.alto * HUNDIDO; // a qué altura quedan los pies cuando saluda
  const altura = new Muelle(-sitio.alto * 1.12, 58, 8.6);
  altura.meta = 0;
  cuerpo.position.set(sitio.x, pie + altura.v, sitio.z);
  cuerpo.rotation.y = sitio.giro;
  U.uMuneco.value.set(sitio.x - sitio.alto * 0.4, nivel + sitio.alto * 0.58, sitio.alto * 0.76, 0);
  U.uMuneco2.value.set(sitio.x, sitio.z, sitio.alto * 0.34);

  // --- Los gestos
  let t = 0;
  let antes = altura.v;
  let salta = false;
  const euler = new Euler(0, 0, 0, 'YXZ');
  const q = new Quaternion();
  const local = new Quaternion();
  const girar = (n: Hueso, x: number, y: number, z: number) => {
    const g = huesos[n].giro;
    g[0] += x;
    g[1] += y;
    g[2] += z;
  };
  const onda = (f: number, retraso = 0) => Math.sin((t - retraso) * f * Math.PI * 2);

  function posar() {
    for (const { giro } of Object.values(huesos)) giro.fill(0);
    // Sale con los brazos pegados y los abre al llegar arriba
    const abre = momento(t, [0.25, 1.1], 0.4);
    const sacude = momento(t, SACUDE, 0.24);
    const saluda = momento(t, SALUDA, 0.17);
    const respira = onda(0.3);
    girar('UpperArm_L', 0, 0, -26 + 34 * abre + 46 * sacude + 6 * onda(5.2, 0.05) * sacude + 2 * respira);
    girar('UpperArm_R', 0, 0, 26 - 34 * abre - 46 * sacude + 6 * onda(5.2, 0.05) * sacude - 2 * respira);
    // La sacudida nace en el tronco y la cabeza llega un poco más tarde
    girar('Spine', 5 * sacude, 13 * onda(5.2) * sacude, 0);
    girar('Chest', 1.4 * respira, 9 * onda(5.2, 0.02) * sacude, 0);
    girar('Head', 9 * sacude, 26 * onda(5.2, 0.05) * sacude, 9 * onda(5.2, 0.09) * sacude);
    // El saludo: brazo derecho arriba, y la mano manda
    const mano = onda(1.9);
    girar('UpperArm_R', 0, 0, -(104 + 17 * mano) * saluda);
    girar('LowerArm_R', 0, 0, -(8 + 34 * onda(1.9, 0.07)) * saluda);
    girar('Spine', 0, 0, (4 + 2 * mano) * saluda);
    girar('Head', -9 * saluda, 0, (-7 - 3 * onda(1.9, 0.1)) * saluda);
    // Mira hacia la cámara, que está más alta
    girar('Neck', -5, 0, 0);
    girar('Head', -6, 0, 0);
    if (salta) {
      // De cabeza no: se tapa la nariz y para dentro
      const k = Math.min(1, (t - SALTA) / 0.3);
      girar('UpperArm_L', 0, 0, 92 * k);
      girar('UpperArm_R', 0, 0, -92 * k);
      girar('Head', -10 * k, 0, 0);
    }
    for (const { hueso, reposo, padre, inversa, giro } of Object.values(huesos)) {
      q.setFromEuler(euler.set(giro[0] * GRADO, giro[1] * GRADO, giro[2] * GRADO));
      hueso.quaternion.copy(local.copy(inversa).multiply(q).multiply(padre).multiply(reposo));
    }
    return { sacude, saluda };
  }

  const cabeza = new Vector3();
  function paso(dt: number): boolean {
    t += dt;
    if (!salta && t > SALTA) {
      salta = true;
      altura.vel = 2.1 * Math.sqrt(sitio.alto); // el botecito antes de caer
    }
    if (salta) {
      altura.vel -= 9.8 * dt;
      if (altura.v < -sitio.alto * 0.3) altura.vel *= Math.exp(-3.4 * dt); // la pintura frena
      altura.v += altura.vel * dt;
    } else altura.paso(dt);
    const { sacude, saluda } = posar();

    // Estira al subir y se aplasta al frenar, sin cambiar de volumen
    const sy = 1 + Math.max(-0.1, Math.min(0.12, altura.vel * 0.035)) + 0.012 * onda(3.8) * saluda;
    const sxz = escala / Math.sqrt(sy);
    cuerpo.scale.set(sxz, escala * sy, sxz);
    cuerpo.position.y = pie + altura.v;
    cuerpo.updateMatrixWorld(true);

    // La pintura le escurre de arriba abajo, y con la sacudida se va de golpe
    const limpio = Math.max(0, t - 0.75) / 2.5;
    uBano.value = ALTO * (1.35 - 1.5 * Math.min(1, limpio * (0.75 + 0.25 * limpio)));
    const cima = pie + altura.v + sitio.alto;
    const cruza = (h: number) => cima - h > 0 !== cima - (altura.v - antes) - h > 0;
    const fuera = cima > nivel;
    if (cruza(nivel)) {
      gotas.salpicar(sitio.x, sitio.z, salta ? 18 : 14, salta ? 1.25 : 1);
      ondas.golpe(sitio.x, sitio.z, 0.5, altura.vel * 0.006);
    }
    if (fuera && Math.abs(altura.v - antes) > 1e-4) ondas.golpe(sitio.x + azar(-0.06, 0.06), sitio.z + azar(-0.06, 0.06), sitio.alto * 0.3, altura.vel * 0.0032);
    if (fuera && !salta && Math.random() < dt * 26 * Math.exp(-limpio * 2.2)) {
      const a = azar(0, Math.PI * 2);
      gotas.escurrir(altura, sitio.x + Math.cos(a) * sitio.alto * 0.24, pie + sitio.alto * azar(0.32, 0.6), sitio.z + Math.sin(a) * sitio.alto * 0.24, azar(0.008, 0.018));
    }
    if (sacude > 0.2) {
      huesos.Head.hueso.getWorldPosition(cabeza);
      for (let n = dt * 85 * sacude; n > Math.random(); n--) {
        const a = azar(0, Math.PI * 2);
        const v = azar(0.7, 2);
        const r = sitio.alto * azar(0.16, 0.27);
        gotas.lanzar(cabeza.x + Math.cos(a) * r, cabeza.y + sitio.alto * azar(-0.3, 0.3), cabeza.z + Math.sin(a) * r, Math.cos(a) * v, azar(0.2, 1.7), Math.sin(a) * v, azar(0.007, 0.019));
      }
      ondas.golpe(sitio.x, sitio.z, sitio.alto * 0.34, 0.0022 * onda(5.2));
    }
    antes = altura.v;

    // Su sombra, en el muro y en la pintura
    const asoma = Math.min(1, Math.max(0, (cima - nivel) / (sitio.alto * 0.4)));
    U.uMuneco.value.w = asoma;
    const viejo = renderer.getRenderTarget();
    renderer.setRenderTarget(silueta);
    renderer.clear();
    renderer.render(escSombra, camara);
    renderer.setRenderTarget(viejo);
    return !(salta && cima < nivel - 0.1);
  }

  // --- Compilar y subir las texturas antes de enseñarlo: que salir no cueste un tirón
  posar();
  cuerpo.updateMatrixWorld(true);
  for (const x of [map, normalMap]) if (x) renderer.initTexture(x);
  const grupo = new Scene().add(cuerpo);
  const compilar = (e: Scene, destino: WebGLRenderTarget | null) => {
    const viejo = renderer.getRenderTarget();
    renderer.setRenderTarget(destino);
    const listo = renderer.compileAsync(e, camara);
    renderer.setRenderTarget(viejo);
    return listo;
  };
  const escReflejo = new Scene().add(reflejo);
  await Promise.all([compilar(grupo, null), compilar(escReflejo, espejo), compilar(escSombra, silueta)]);
  U.uSilueta.value = silueta.texture;

  return {
    cuerpo,
    reflejo,
    /** Un paso de la función: devuelve false cuando ya se ha ido. */
    paso,
    destruir() {
      cuerpo.removeFromParent();
      reflejo.removeFromParent();
      U.uMuneco.value.w = 0;
      U.uMuneco2.value.z = 0;
      U.uSilueta.value = null;
      silueta.dispose();
      malla.geometry.dispose();
      esqueleto.dispose();
      for (const x of [map, normalMap]) {
        x?.dispose();
        (x?.image as ImageBitmap | undefined)?.close?.();
      }
      for (const o of [malla, reflejo, sombra]) (o.material as MeshStandardMaterial).dispose();
    },
  };
}
