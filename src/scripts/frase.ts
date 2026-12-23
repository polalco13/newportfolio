// La frase de la portada: cambia de oficio, elige para qué, escribe cuándo y dónde, y prepara el correo.
// El patio (scripts/patio.ts) escucha los cambios con frase.al() y también puede cambiarla.
import { INICIO, atajo, enlaceCorreo, mensaje, opcion, type Estado, type Frase, type Oficio, type Que } from '../content/frase';

export type Cambio = 'inicio' | 'quien' | 'que' | 'detalle' | 'enviar' | 'copiar';
type Oyente = (estado: Estado, cambio: Cambio) => void;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const { t, correo } = JSON.parse($('frase-datos').textContent!) as { t: Frase; correo: string };
const quien = $<HTMLButtonElement>('quien');
const que = $<HTMLButtonElement>('que');
const detalle = $<HTMLInputElement>('detalle');
const lista = $<HTMLUListElement>('lista');
const barra = document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!;

const estado: Estado = { ...INICIO };
/** Al volver a un oficio, vuelve su última elección. */
const recuerdo: Record<Oficio, Que> = { dj: t.que.dj[0]!.id, ing: t.que.ing[0]!.id };
const oyentes = new Set<Oyente>();
/** La barra del navegador, del color del muro. */
const BARRA: Record<Oficio, string> = { dj: '#5b0e13', ing: '#05333b' };

function pintar() {
  const o = opcion(t, estado);
  const otro = estado.quien === 'dj' ? 'ing' : 'dj';
  quien.firstElementChild!.textContent = t.quien[estado.quien].texto;
  quien.setAttribute('aria-label', `${t.quien[estado.quien].texto}. ${t.cambiar} ${t.quien[otro].texto}`);
  $('nexo').textContent = o.nexo;
  que.firstElementChild!.textContent = o.texto;
  que.setAttribute('aria-label', `${t.lista}: ${o.texto}`);
  if (detalle.value !== estado.detalle) detalle.value = estado.detalle;
  // El hueco mide lo que su texto (field-sizing no está en todos los navegadores).
  const medida = $('medida');
  medida.textContent = estado.detalle || detalle.placeholder;
  medida.classList.toggle('vacia', !estado.detalle);
  detalle.style.width = `${Math.ceil(medida.getBoundingClientRect().width) + 4}px`;
  $<HTMLAnchorElement>('enviar').href = enlaceCorreo(t, estado, correo);
  document.documentElement.dataset.quien = estado.quien;
  document.documentElement.dataset.que = estado.que;
  barra.content = BARRA[estado.quien];
}
let olvido = 0;
function avisar(cambio: Cambio) {
  pintar();
  if (cambio !== 'enviar' && cambio !== 'copiar') {
    callar();
    // El botón del oficio cambia media frase: quien no la ve tiene que oírla entera. Luego se borra, para que no quede una frase vieja en la página.
    const o = opcion(t, estado);
    clearTimeout(olvido);
    $('dicho').textContent = cambio === 'quien' ? `${t.busco} ${t.quien[estado.quien].texto} ${o.nexo} ${o.texto}` : '';
    olvido = window.setTimeout(() => ($('dicho').textContent = ''), 4000);
  }
  for (const fn of oyentes) fn({ ...estado }, cambio);
}

export const frase = {
  get estado(): Readonly<Estado> {
    return estado;
  },
  /** Las palabras de los muros, y lo que hay escrito para el suelo. */
  get muros() {
    return { quien: t.quien[estado.quien].muro, que: opcion(t, estado).muro };
  },
  get suelo() {
    return { texto: estado.detalle.trim(), vacio: t.suelo };
  },
  get eligiendo() {
    return !lista.hidden;
  },
  alternar() {
    frase.poner({ quien: estado.quien === 'dj' ? 'ing' : 'dj' });
  },
  siguiente() {
    const l = t.que[estado.quien];
    frase.poner({ que: l[(l.findIndex((o) => o.id === estado.que) + 1) % l.length]!.id });
  },
  escribir() {
    detalle.focus();
  },
  al(fn: Oyente) {
    oyentes.add(fn);
    fn({ ...estado }, 'inicio');
  },
  poner(cambio: Partial<Estado>) {
    if (cambio.quien && cambio.quien !== estado.quien) {
      recuerdo[estado.quien] = estado.que;
      estado.quien = cambio.quien;
      estado.que = recuerdo[estado.quien];
      return avisar('quien');
    }
    if (cambio.que && cambio.que !== estado.que) {
      estado.que = cambio.que;
      return avisar('que');
    }
    if (cambio.detalle != null && cambio.detalle !== estado.detalle) {
      estado.detalle = cambio.detalle;
      avisar('detalle');
    }
  },
};

// Lista de «para qué»: role=listbox con el teclado completo. El foco va a la opción misma, que es lo que mejor siguen los lectores de pantalla.
let activo = 0;
function marcar(i: number) {
  activo = i;
  [...lista.children].forEach((li, j) => li.classList.toggle('activo', j === i));
  const li = lista.children[i] as HTMLElement;
  li.focus({ preventScroll: true });
  lista.scrollTop = Math.min(li.offsetTop, Math.max(lista.scrollTop, li.offsetTop + li.offsetHeight - lista.clientHeight));
}
function abrir(conPuntero = false) {
  callar();
  lista.classList.toggle('puntero', conPuntero); // con el dedo o el ratón no se pinta el recuadro del teclado
  const opciones = t.que[estado.quien];
  lista.replaceChildren(
    ...opciones.map((o, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.id = `op-${o.id}`;
      li.tabIndex = -1;
      li.textContent = o.lista ?? o.texto;
      li.setAttribute('aria-selected', String(o.id === estado.que));
      li.addEventListener('pointermove', () => marcar(i));
      li.addEventListener('click', () => elegir(i, false));
      return li;
    }),
  );
  lista.hidden = false;
  que.setAttribute('aria-expanded', 'true');
  colocar();
  marcar(opciones.findIndex((o) => o.id === estado.que));
}
// Debajo del botón si cabe; si no, encima. Siempre dentro de la pantalla.
function colocar() {
  if (lista.hidden) return;
  const b = que.getBoundingClientRect();
  const l = lista.getBoundingClientRect();
  const x = Math.max(12, Math.min(b.left, innerWidth - l.width - 12));
  const y = b.bottom + 8 + l.height < innerHeight - 8 ? b.bottom + 8 : Math.max(8, b.top - l.height - 8);
  lista.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}
function cerrar(volver = true, conTeclado = true) {
  if (lista.hidden) return;
  lista.hidden = true;
  que.setAttribute('aria-expanded', 'false');
  // Con el dedo o el ratón el foco vuelve igual, pero sin pintar el recuadro.
  if (volver) que.focus({ preventScroll: true, focusVisible: conTeclado } as FocusOptions);
}
function elegir(i: number, conTeclado = true) {
  cerrar(true, conTeclado);
  frase.poner({ que: t.que[estado.quien][i]!.id });
}
lista.addEventListener('keydown', (e) => {
  lista.classList.remove('puntero');
  const n = lista.children.length;
  if (e.key === 'ArrowDown') marcar((activo + 1) % n);
  else if (e.key === 'ArrowUp') marcar((activo - 1 + n) % n);
  else if (e.key === 'Home') marcar(0);
  else if (e.key === 'End') marcar(n - 1);
  else if (e.key === 'Enter' || e.key === ' ') elegir(activo);
  else if (e.key === 'Escape') cerrar();
  else {
    if (e.key === 'Tab') cerrar();
    return;
  }
  e.preventDefault();
});
addEventListener('pointerdown', (e) => {
  if (!lista.contains(e.target as Node) && !que.contains(e.target as Node)) cerrar(false);
});
// Un lector de pantalla puede llevarse el foco sin pasar por el tabulador.
lista.addEventListener('focusout', (e) => {
  const a = e.relatedTarget as Node | null;
  if (a && !lista.contains(a) && !que.contains(a)) cerrar(false);
});
// Intro o Espacio mantenidos cuentan una sola vez: si no, el oficio alternaría y la pantalla entera parpadearía de color.
addEventListener(
  'keydown',
  (e) => {
    if (!e.repeat || (e.key !== 'Enter' && e.key !== ' ') || !(e.target as Element).closest('button, a, [role=option]')) return;
    e.preventDefault();
    e.stopPropagation();
  },
  true,
);
// Al esconder el teclado, el móvil mueve la página: la lista sigue al botón, no se cierra.
addEventListener('resize', colocar);
addEventListener('scroll', colocar, { passive: true });

quien.addEventListener('click', frase.alternar);
que.addEventListener('click', (e) => (lista.hidden ? abrir(e.detail > 0) : cerrar(true, e.detail === 0)));
que.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  abrir();
});
detalle.addEventListener('input', () => frase.poner({ detalle: detalle.value }));

// El aviso se queda hasta que se hace otra cosa: nadie tiene que leerlo contrarreloj.
const aviso = $('aviso');
let reloj = 0;
function decir(texto: string) {
  clearTimeout(reloj);
  aviso.textContent = ''; // vacío primero: así el lector de pantalla lo repite aunque diga lo mismo
  reloj = window.setTimeout(() => {
    aviso.textContent = texto;
    aviso.classList.add('visible');
  }, 50);
}
function callar() {
  clearTimeout(reloj);
  aviso.classList.remove('visible');
  reloj = window.setTimeout(() => (aviso.textContent = ''), 300);
}
addEventListener('pointerdown', (e) => {
  if (!aviso.contains(e.target as Node)) callar();
});
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  callar();
  cerrar();
});
$('enviar').addEventListener('click', () => {
  avisar('enviar');
  decir(t.sinCorreo);
});
$('frase').addEventListener('submit', (e) => {
  e.preventDefault();
  // En el móvil, «Hecho» esconde el teclado; con teclado de verdad, el foco sigue hacia el botón de escribir.
  if (matchMedia('(pointer: coarse)').matches) detalle.blur();
  else $('enviar').focus();
});
$('copiar').addEventListener('click', async () => {
  const m = mensaje(t, estado);
  const ok = await copiar(`${t.para}: ${correo}\n${t.asunto}: ${m.asunto}\n\n${m.texto}`.trimEnd());
  avisar('copiar');
  decir(`${ok ? t.copiado : t.noCopiado} ${correo}`);
});
async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // Sin permiso o dentro de otra aplicación: el método antiguo.
  }
  const a = Object.assign(document.createElement('textarea'), { value: texto, inputMode: 'none' }); // sin teclado en el móvil
  a.style.cssText = 'position:fixed;top:0;opacity:0';
  document.body.append(a);
  a.select();
  const ok = document.execCommand('copy');
  a.remove();
  $('copiar').focus({ preventScroll: true });
  return ok;
}

// Al cambiar de idioma se conserva lo elegido. Va en el fragmento (#), que no sale del navegador.
document.querySelectorAll<HTMLAnchorElement>('.idiomas a').forEach((a) =>
  a.addEventListener('click', () => {
    a.hash = new URLSearchParams({ que: estado.que, detalle: estado.detalle, ...($('pausa').classList.contains('parado') && { parado: '' }) }).toString();
  }),
);
// Y un enlace directo (?para=boda) abre la frase ya elegida.
export const traido = new URLSearchParams(location.hash.slice(1));
const elegida = traido.get('que') ?? atajo(location.search);
for (const oficio of ['dj', 'ing'] as const) {
  const o = t.que[oficio].find(({ id }) => id === elegida);
  if (o) Object.assign(estado, { quien: oficio, que: o.id, detalle: (traido.get('detalle') ?? '').slice(0, detalle.maxLength) });
}
if (location.hash) history.replaceState(null, '', location.pathname + location.search);

pintar();
document.fonts?.ready.then(pintar); // el ancho del hueco depende de la letra
