// Las gotas que saltan y las que escurren: elipsoides de la misma pintura, que al caer hacen su onda.
import { InstancedMesh, Matrix4, Quaternion, SphereGeometry, Vector3, type ShaderMaterial } from 'three';
import type { Ondas } from './ondas';

const TOPE = 110;
const ARRIBA = new Vector3(0, 1, 0);
export const azar = (a: number, b: number) => a + Math.random() * (b - a);

interface Gota { x: number; y: number; z: number; vx: number; vy: number; vz: number; rad: number }
export type Gotas = ReturnType<typeof crearGotas>;

export function crearGotas(material: ShaderMaterial, ondas: Ondas, nivel: number) {
  const malla = new InstancedMesh(new SphereGeometry(1, 14, 10), material, TOPE);
  malla.frustumCulled = false;
  malla.count = 1; // siempre hay una, de tamaño cero: así la gráfica ya la tiene preparada cuando salta la primera de verdad
  const vivas: Gota[] = [];
  let tope = TOPE;
  let habia = false;
  const m = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const e = new Vector3();
  const d = new Vector3();

  function soltar(g: Gota) {
    if (vivas.length < tope) vivas.push(g);
  }
  return {
    malla,
    soltar,
    get quietas() {
      return !vivas.length;
    },
    /** Cuántas puede haber a la vez, según la calidad. */
    limitar(n: number) {
      tope = Math.min(n, TOPE);
    },
    salpicar(x: number, z: number, n: number, fuerza: number) {
      for (let i = 0; i < n; i++) {
        const a = azar(0, Math.PI * 2);
        const l = azar(0.25, 0.9) * fuerza;
        soltar({ x: x + Math.cos(a) * 0.16, y: nivel + 0.02, z: z + Math.sin(a) * 0.16, vx: Math.cos(a) * l, vy: azar(1.3, 3.4) * fuerza, vz: Math.sin(a) * l, rad: azar(0.09, 0.2) ** 2 });
      }
    },
    paso(dt: number) {
      for (let i = vivas.length - 1; i >= 0; i--) {
        const g = vivas[i]!;
        g.vy -= 9.8 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.z += g.vz * dt;
        if (g.y < nivel && g.vy < 0) {
          ondas.golpe(g.x, g.z, 0.07 + g.rad * 2, -0.35 * g.rad);
          vivas.splice(i, 1);
        }
      }
      vivas.forEach((g, i) => {
        const v = Math.hypot(g.vx, g.vy, g.vz);
        const largo = Math.min(1.9, 1 + v * 0.16);
        const fino = g.rad / Math.sqrt(largo);
        q.setFromUnitVectors(ARRIBA, d.set(g.vx, g.vy, g.vz).divideScalar(v || 1));
        malla.setMatrixAt(i, m.compose(p.set(g.x, g.y, g.z), q, e.set(fino, g.rad * largo, fino)));
      });
      if (!vivas.length) malla.setMatrixAt(0, m.makeScale(0, 0, 0));
      malla.count = Math.max(1, vivas.length);
      if (vivas.length || habia) malla.instanceMatrix.needsUpdate = true;
      habia = vivas.length > 0;
    },
  };
}
