// Prueba el correo que sale de la frase de la portada, en los tres idiomas y con las ocho opciones.
import assert from 'node:assert/strict';
import { ATAJOS, FRASE, INICIO, atajo, enlaceCorreo, mensaje } from '../src/content/frase.ts';

const m = (lang, estado) => mensaje(FRASE[lang], { ...INICIO, ...estado });

assert.deepEqual(m('es', { detalle: 'el 14 de junio en Girona' }), {
  asunto: 'DJ para una boda, el 14 de junio en Girona',
  texto: 'Hola, Pol:\n\nBusco un DJ para una boda el 14 de junio en Girona.\n\n',
});
assert.equal(m('es', { detalle: ' en junio. ' }).texto, 'Hola, Pol:\n\nBusco un DJ para una boda en junio.\n\n', 'ni espacios ni punto doble');
assert.equal(m('es').texto, 'Hola, Pol:\n\nBusco un DJ para una boda.\nFecha y lugar: por concretar.\n\n', 'el hueco vacío se dice');
assert.equal(m('es').asunto, 'DJ para una boda');

// En catalán cambia la preposición, con contracción incluida.
assert.equal(m('ca').asunto, 'DJ per a unes noces');
assert.equal(m('ca', { quien: 'ing', que: 'integra' }).asunto, 'Enginyer per connectar sistemes');
assert.equal(m('ca', { quien: 'ing', que: 'equipo' }).asunto, 'Enginyer per al meu equip');
assert.equal(m('en', { quien: 'ing', que: 'integra', detalle: 'from January, remote' }).texto, 'Hi Pol,\n\nI need an engineer to connect systems from January, remote.\n\n');

// Los tres idiomas tienen las mismas opciones, y ninguna palabra del muro pasa de siete letras (más no caben).
const ids = (lang) => Object.values(FRASE[lang].que).flat().map((o) => o.id);
for (const lang of ['ca', 'en']) assert.deepEqual(ids(lang), ids('es'));
for (const t of Object.values(FRASE)) for (const o of Object.values(t.que).flat()) assert.match(o.muro, /^[A-Z]{3,7}$/);

// Enlaces directos: cada opción tiene al menos uno por idioma, y lo que no existe no elige nada.
assert.equal(atajo('?para=boda'), 'boda');
assert.equal(atajo('?src=ig&para=Noces'), 'boda');
assert.equal(atajo('?para=nada'), undefined);
assert.equal(atajo('?para=constructor'), undefined);
assert.equal(atajo(''), undefined);
for (const id of ids('es')) assert.ok(Object.values(ATAJOS).includes(id), id);

const url = new URL(enlaceCorreo(FRASE.ca, { ...INICIO, detalle: 'a L’Escala & més' }, 'pol@example.com'));
assert.equal(url.pathname, 'pol@example.com');
assert.equal(url.searchParams.get('subject'), 'DJ per a unes noces, a L’Escala & més');
assert.match(url.searchParams.get('body'), /^Hola, Pol:\r\n\r\nBusco/, 'los saltos de línea de un mailto son CRLF');

console.log('frase: todas las comprobaciones pasan');
