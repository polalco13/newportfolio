// Las gotas que saltan y las que escurren: elipsoides de la misma pintura, que al caer hacen su onda.
import { InstancedMesh, Matrix4, Quaternion, SphereGeometry, Vector3, type ShaderMaterial } from 'three';
import type { Ondas } from './ondas';

const TOPE = 110;
const ARRIBA = new Vector3(0, 1, 0);
export const azar = (a: number, b: number) => a + Math.random() * (b - a);

interface Gota {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; rad: number;
  /** La pieza de la que cuelga mientras engorda, a qué altura de ella y cuánto le falta (s). */
  de?: { v: number; vel: number };
  dy?: number;
  cuelga?: number;
}
const ENGORDA = 0.4; // segundos que tarda una gota en caerse por su peso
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
  /** Una gota que nace en el canto de una pieza: engorda colgada de ella y se desprende. */
  function escurrir(de: { v: number; vel: number }, x: number, y: number, z: number, rad: number) {
    soltar({ x, y: y + de.v, z, vx: 0, vy: 0, vz: 0, rad, de, dy: y, cuelga: ENGORDA });
  }
  return {
    malla,
    escurrir,
    /** Una gota suelta, con su velocidad. */
    lanzar(x: number, y: number, z: number, vx: number, vy: number, vz: number, rad: number) {
      soltar({ x, y, z, vx, vy, vz, rad });
    },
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
        if (g.cuelga) {
          g.cuelga = Math.max(0, g.cuelga - dt);
          g.y = g.dy! + g.de!.v - g.rad * (1 - g.cuelga / ENGORDA);
          g.vy = g.de!.vel;
          continue;
        }
        g.vy -= 9.8 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.z += g.vz * dt;
        if (g.y < nivel && g.vy < 0) {
          ondas.golpe(g.x, g.z, 0.07 + g.rad * 2, -0.35 * g.rad);
          vivas.splice(i, 1);
          // Las gordas, al caer, levantan otras pequeñas.
          if (g.rad > 0.022) for (let k = 0; k < 2; k++) soltar({ x: g.x, y: nivel + 0.01, z: g.z, vx: azar(-0.4, 0.4), vy: azar(0.5, 1.2), vz: azar(-0.4, 0.4), rad: g.rad * azar(0.25, 0.4) });
        }
      }
      vivas.forEach((g, i) => {
        const v = g.cuelga ? 0 : Math.hypot(g.vx, g.vy, g.vz);
        const crece = g.cuelga ? 1 - (g.cuelga / ENGORDA) ** 2 : 1;
        const largo = g.cuelga ? 1.35 : Math.min(1.9, 1 + v * 0.16);
        const fino = (g.rad * crece) / Math.sqrt(largo);
        if (v) q.setFromUnitVectors(ARRIBA, d.set(g.vx, g.vy, g.vz).divideScalar(v));
        else q.identity();
        malla.setMatrixAt(i, m.compose(p.set(g.x, g.y, g.z), q, e.set(fino, g.rad * crece * largo, fino)));
      });
      if (!vivas.length) malla.setMatrixAt(0, m.makeScale(0, 0, 0));
      malla.count = Math.max(1, vivas.length);
      if (vivas.length || habia) malla.instanceMatrix.needsUpdate = true;
      habia = vivas.length > 0;
    },
  };
}
