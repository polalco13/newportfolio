// El patio horneado: vértices sin repetir, posiciones en medios milímetros y la zona de pintura de cada uno.
import { BufferAttribute, BufferGeometry } from 'three';

export function leerMalla(datos: ArrayBuffer): BufferGeometry {
  const [n, m] = new Uint32Array(datos, 0, 2) as unknown as [number, number];
  const pos = Float32Array.from(new Int16Array(datos, 8, n * 3), (v) => v / 2000);
  const luz = Float32Array.from(new Uint16Array(datos, 8 + n * 6, n * 2), (v) => v / 65535);
  const nz = new Int8Array(datos, 8 + n * 10 + m * 2, n * 4);
  const normal = new Float32Array(n * 3);
  const zona = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) normal[i * 3 + k] = nz[i * 4 + k]! / 127;
    zona[i] = nz[i * 4 + 3]!;
  }
  return new BufferGeometry()
    .setIndex(new BufferAttribute(new Uint16Array(datos, 8 + n * 10, m), 1))
    .setAttribute('position', new BufferAttribute(pos, 3))
    .setAttribute('normal', new BufferAttribute(normal, 3))
    .setAttribute('luz', new BufferAttribute(luz, 2))
    .setAttribute('zona', new BufferAttribute(zona, 1));
}
