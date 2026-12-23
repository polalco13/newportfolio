// El patio sin navegador: lo que se escribe en el suelo y cuándo se baja la calidad.
import assert from 'node:assert/strict';
import { NIVELES, crearVigia } from '../src/patio/calidad.ts';
import { lineas } from '../src/patio/suelo.ts';

const suelo = [
  ['', '¿CUÁNDO|Y DÓNDE?'],
  ['el 14 de junio en Girona', '14 JUNIO|GIRONA'],
  ['el 14 de junio en Sant Cugat del Vallès', '14 JUNIO|SANT CUGAT|DEL VALLÈS'],
  ['desde enero, en remoto', 'ENERO|REMOTO'],
  ['14/06', '14/06'],
  ['en la playa', 'PLAYA'],
  ["a La Seu d'Urgell", "LA SEU|D'URGELL"],
  ["el 3 d'abril a L'Escala", "3 ABRIL|L'ESCALA"],
  ['a El Vendrell', 'EL VENDRELL'],
  ['des del gener', 'GENER'],
  ['on June 14 in Girona', 'JUNE 14|GIRONA'],
];
for (const [texto, esperado] of suelo) assert.equal(lineas(texto, ['¿CUÁNDO', 'Y DÓNDE?']).join('|'), esperado, texto);

/** Pasa 20 s de fotogramas a un vigía y devuelve los niveles por los que ha ido. */
function vigilar(desde, retraso) {
  const camino = [];
  const v = crearVigia(desde, (n) => camino.push(n));
  for (let i = 0; i < 1200; i++) v.anotar(retraso(v.nivel, i));
  return [v.nivel, camino.join()];
}
assert.deepEqual(vigilar(0, () => 1), [0, ''], 'puntual: no toca nada');
assert.deepEqual(vigilar(0, () => 2), [0, '1,0'], 'limitado a 30 por el navegador: prueba una vez y lo deshace');
assert.deepEqual(vigilar(0, (n) => [2.2, 1.6, 1, 1][n]), [2, '1,2'], 'lento: baja hasta que va fino');
assert.deepEqual(vigilar(0, (n) => [4, 3.4, 2.8, 2.2][n]), [3, '1,2,3'], 'muy lento: se queda en el último nivel');
assert.deepEqual(vigilar(0, (_, i) => (i > 300 && i < 320 ? 4 : 1)), [0, ''], 'un tropiezo suelto no cuenta');
assert.equal(NIVELES.length, 4);
console.log('patio: ok');
