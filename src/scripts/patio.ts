// El fondo de la portada: una imagen fija por elección y, encima, el patio vivo cuando el dispositivo puede con él.
// La frase no espera a nada de esto: si el 3D no llega o falla, se queda la imagen.
import type { Frase, Que } from '../content/frase';
import type { Patio } from '../patio/escena';
import { SinFuerza, modoDe, pedirRecursos, type Modo } from '../patio/recursos';
import { frase, traido } from './frase';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const { patio: imagenes, t } = JSON.parse($('frase-datos').textContent!) as { patio: Record<Que, [string, string]>; t: Frase };
const html = document.documentElement;
const marco = $('patio');
const boton = $<HTMLButtonElement>('pausa');
const etiqueta = $('pista');
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const dedo = matchMedia('(pointer: coarse)');

// --- La imagen fija: la nueva entra encima cuando ya está descargada, y solo si sigue siendo la elegida.
async function ponerImagen() {
  const { que } = frase.estado;
  const [ancha, alta] = imagenes[que];
  const actual = [...marco.querySelectorAll('picture')].at(-1)!;
  if (actual.querySelector('img')!.getAttribute('src') === ancha) return;
  const nueva = actual.cloneNode(true) as HTMLPictureElement;
  nueva.querySelector('source')!.srcset = alta;
  const img = nueva.querySelector('img')!;
  img.src = ancha;
  await img.decode().catch(() => {});
  if (frase.estado.que !== que) return;
  actual.after(nueva);
  setTimeout(() => {
    while (nueva.previousElementSibling) nueva.previousElementSibling.remove();
  }, 600);
}

// --- El patio vivo
/** Con ahorro de datos o sin WebGL 2 ni se intenta. */
const puede = !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData && 'WebGL2RenderingContext' in window;
let vivo: Patio | null = null;
let encendiendo = false;
let caidas = 0;
let parado = false; // lo ha pausado el visitante: se respeta aunque el patio se vuelva a montar
let cambios = 0; // lo que ha tocado ya el visitante: si ha hecho algo, no hace falta saludar
let saludado = false;
let montado: { modo: Modo; ancho: number };

const medida = () => ({ modo: modoDe(marco.clientWidth, marco.clientHeight), ancho: marco.clientWidth });
/** Se ha girado el móvil o ha cambiado la ventana. Si solo cambia el alto es el teclado, y el formato se queda. */
const otroFormato = () => {
  const m = medida();
  return m.modo !== montado.modo && m.ancho !== montado.ancho;
};

async function encender() {
  if (!puede || vivo || encendiendo || quieto.matches || caidas > 2) return;
  encendiendo = true;
  montado = medida();
  const vistos = cambios;
  const lienzo = document.createElement('canvas');
  lienzo.id = 'lienzo';
  marco.append(lienzo);
  const pagina = document.querySelector<HTMLElement>('.pagina')!;
  const cabecera = pagina.querySelector('header')!;
  const pie = pagina.querySelector('main')!;
  const margen = () => parseFloat(getComputedStyle(pagina).paddingLeft);
  try {
    const [{ crearPatio }, recursos] = await Promise.all([import('../patio/escena'), pedirRecursos(montado.modo)]);
    const nuevo = await crearPatio(lienzo, recursos, {
      que: () => frase.estado.que,
      muros: () => frase.muros,
      suelo: () => frase.suelo,
      hueco: () => ({ techo: cabecera.offsetTop + cabecera.offsetHeight + 6, suelo: pie.offsetTop - 10 }),
      recorte: () => getComputedStyle(marco.querySelector('img')!).objectPosition.split(' ').map((v) => parseFloat(v) / 100) as [number, number],
      ocupada: () => frase.eligiendo || (dedo.matches && document.activeElement?.id === 'detalle'),
      alternar: frase.alternar,
      siguiente: frase.siguiente,
      escribir: frase.escribir,
      pista(sitio) {
        etiqueta.classList.toggle('visible', !!sitio);
        if (!sitio) return;
        const { offsetWidth: w, offsetHeight: h } = etiqueta;
        // Al lado de las letras; si ahí no cabe, bajo la pregunta del suelo. Nunca encima de lo que se lee.
        const lado = sitio.x + 40 + w < marco.clientWidth - 12;
        etiqueta.classList.toggle('lado', lado);
        const x = lado ? sitio.x + 40 : margen();
        const y = lado ? sitio.y - h / 2 : Math.min(Math.max(sitio.suelo(x), sitio.suelo(x + w)) + 10, pie.offsetTop - h - 8);
        etiqueta.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      },
      caer() {
        caidas++;
        apagar();
        setTimeout(encender, 1000);
      },
    });
    encendiendo = false;
    if (quieto.matches || otroFormato()) {
      // Ha pasado mientras cargaba: a empezar de nuevo, si se puede.
      nuevo.destruir();
      lienzo.remove();
      return encender();
    }
    vivo = nuevo;
    if (cambios !== vistos) {
      // La frase ha cambiado mientras cargaba: se pone al día sin animación.
      nuevo.pausar(true);
      nuevo.cambiar('que');
      nuevo.cambiar('detalle');
    }
    nuevo.pausar(parado);
    html.dataset.patio = 'vivo';
    nuevo.inclinar();
    if (!saludado) recibir(nuevo);
    saludado = true;
  } catch (e) {
    console.info('Patio sin 3D:', e instanceof Error ? e.message : e);
    encendiendo = false;
    lienzo.remove();
    ponerImagen();
    // Un navegador recién abierto puede no tener aún la gráfica lista, y una red floja puede fallar: se reintenta un par de veces.
    caidas = e instanceof SinFuerza ? 9 : caidas + 1;
    setTimeout(encender, 2000 * caidas);
  }
}
/** Al llegar: el saludo y, si nadie ha tocado nada todavía, la pista. */
function recibir(nuevo: Patio) {
  const sigue = () => !cambios && vivo === nuevo;
  setTimeout(() => {
    if (!sigue()) return;
    nuevo.saludar();
    setTimeout(() => sigue() && !frase.eligiendo && document.activeElement?.id !== 'detalle' && nuevo.sugerir(), 6000);
  }, 1200);
}
function apagar() {
  vivo?.destruir();
  vivo = null;
  delete html.dataset.patio;
  etiqueta.classList.remove('visible');
  marco.querySelector('canvas')?.remove();
  ponerImagen();
}

frase.al((_, cambio) => {
  if (cambio === 'inicio') return void ponerImagen();
  cambios++;
  if (!vivo) ponerImagen();
  else if (cambio === 'enviar' || cambio === 'copiar') vivo.asentir();
  else vivo.cambiar(cambio);
});

function alternarPausa() {
  parado = !parado;
  boton.title = parado ? t.reanudar : t.pausar;
  boton.setAttribute('aria-label', boton.title);
  boton.classList.toggle('parado', parado);
  vivo?.pausar(parado);
}
boton.addEventListener('click', alternarPausa);
if (traido.has('parado')) alternarPausa(); // ya lo había parado en otro idioma

// Inclinar el móvil mueve la vista. En Android va solo; en iPhone hace falta permiso, así que lo pide un botón y nunca la página por su cuenta.
const mover = $<HTMLButtonElement>('mover');
async function permiso() {
  const evento = window.DeviceOrientationEvent as unknown as { requestPermission?(): Promise<string> } | undefined;
  const r = await evento?.requestPermission?.().catch(() => 'falta');
  if (r === 'granted') vivo?.inclinar(); // en iPhone solo cuentan los oyentes puestos después del permiso
  return r;
}
let inclinado = false;
addEventListener('deviceorientation', (e) => (inclinado ||= e.beta != null));
if (isSecureContext && dedo.matches) {
  // Si al segundo no ha llegado nada, falta el permiso. Preguntarlo sin que nadie toque no abre ningún aviso: solo dice si ya se dio.
  setTimeout(async () => (mover.hidden = inclinado || (await permiso()) !== 'falta'), 1000);
}
mover.addEventListener('click', async () => {
  await permiso();
  if (document.activeElement === mover) boton.focus({ focusVisible: false } as FocusOptions); // que el foco no se pierda con el botón
  mover.hidden = true;
});

// Si se pide menos movimiento, o se gira el móvil y toca el otro formato, se vuelve a la imagen fija (y de ahí, al patio que toque).
quieto.addEventListener('change', () => (quieto.matches ? apagar() : encender()));
let espera = 0;
new ResizeObserver(() => {
  clearTimeout(espera);
  espera = window.setTimeout(() => {
    if (!vivo) return;
    if (!otroFormato()) return vivo.encuadrar();
    apagar();
    encender();
  }, 250);
}).observe(marco);

// Después de la frase, de las fuentes y de la imagen: cuando el navegador ya no tiene nada más urgente.
if (puede) {
  const luego = () => ('requestIdleCallback' in window ? requestIdleCallback(() => encender(), { timeout: 1500 }) : setTimeout(encender, 200));
  if (document.readyState === 'complete') luego();
  else addEventListener('load', luego, { once: true });
}
