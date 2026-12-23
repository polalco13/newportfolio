// Luz y materiales. Tres soles perpendiculares, uno por eje: cada plano solo recibe el suyo, así que las sombras no se mezclan.
import {
  AddEquation, BackSide, CanvasTexture, CustomBlending, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, FrontSide, InstancedBufferAttribute, InstancedBufferGeometry,
  LinearMipmapLinearFilter, NoColorSpace, OneFactor, ShaderMaterial, Vector2, Vector3, Vector4, type IUniform, type Matrix3, type Texture,
} from 'three';

/** Un contorno sobre un plano, en metros. */
export type Poligono = [number, number][];
export type Defines = Record<string, string | number>;

const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const textura = (): IUniform<Texture | null> => ({ value: null });
export const U = {
  uSol: { value: [v3(), v3(), v3()] },              // color × intensidad: hacia -x (muro izq.), -z (muro der.), -y (suelo)
  uPalA: { value: [v3(), v3(), v3(), v3()] },       // pintura de antes y de ahora: muro izq., muro der., suelo, patio del fondo
  uPalB: { value: [v3(), v3(), v3(), v3()] },
  uFrente: { value: 99 },                           // hasta dónde ha llegado la mano de pintura nueva (m)
  uOrigen: { value: v3() },
  uCielo: { value: v3() }, uCenit: { value: v3() },
  uMasA: textura(), uMasB: textura(), uReposo: { value: 1 },
  uCalA: textura(), uCalB: textura(), uCalK: { value: 1 }, uToldo: { value: new Vector4(4, 3, 3, 1.5) }, // toldo calado: centro (x,z) y tamaño
  uBisel: { value: 0.011 },                         // ancho del chaflán de las letras (m)
  uProA: textura(), uProB: textura(), uProC: textura(),
  uCentro: { value: v3() },                         // centro de la pieza
  uR: { value: 2 },                                 // medio lado de los mapas de sombra (m)
  uCenA: { value: new Vector3() }, uCenB: { value: new Vector3() }, uCenC: { value: new Vector3() }, // centro de cada sombra en su plano (xy) y aumento (z)
  uBlando: { value: 0.008 }, uLod: { value: 1.5 },   // radio de la penumbra en el mapa y nivel con que se lee
  uEstira: { value: 1 },                            // el suelo se alarga en profundidad, como el texto pintado en una calzada
  uEstuco: textura(), uRebote: textura(), uCieloMapa: textura(),
  uObra: textura(), uPalma: textura(),  // sombra de la obra de enfrente (r,g,b = un plano cada uno) y de la palmera
  uT: { value: 0 }, uViento: { value: 1 },
  uNivel: { value: 0.04 }, uOnda: textura(), uLado: { value: 9 }, uEspejo: textura(), uPantalla: { value: new Vector2(1, 1) }, // la piscina de pintura
  uDestello: { value: 1 },
  uSilueta: textura(), uMuneco: { value: new Vector4(0, 0, 1, 0) }, uMuneco2: { value: v3() }, // sombra del peluche: centro en el muro derecho, medio lado y fuerza · y en la pintura, centro y radio
  uVano: { value: 6.95 },
};

/** Los soles, las sombras, la pintura y lo que se refleja: igual para todo lo que hay en el patio. */
export const COMUN = /* glsl */`
precision highp float;
uniform vec3 uSol[3]; uniform vec3 uPalA[4]; uniform vec3 uPalB[4]; uniform float uFrente; uniform vec3 uOrigen;
uniform vec3 uCielo; uniform vec3 uCenit; uniform float uT; uniform float uViento;
uniform sampler2D uMasA, uMasB, uCalA, uCalB, uObra, uPalma; uniform float uReposo, uCalK; uniform vec4 uToldo;
uniform vec3 uCentro, uCenA, uCenB, uCenC; uniform float uR, uBlando, uLod, uEstira;
uniform sampler2D uOnda; uniform float uNivel, uLado, uDestello, uVano;
uniform sampler2D uSilueta; uniform vec4 uMuneco; uniform vec3 uMuneco2;
const int TAPS = NTAPS;
vec2 vogel(int i){ float r = sqrt((float(i)+.5)/float(TAPS)), a = float(i)*2.39996323; return r*vec2(cos(a), sin(a)); }
float tinta(vec4 q){ return mix(q.r, q.b, uReposo); } // en movimiento, la pieza; en reposo, el contorno exacto de la letra
float mascara(sampler2D t, vec2 p, vec3 c, float extra){
  vec2 uv = (p - c.xy)/(c.z*uR*2.) + .5;
  if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) return 1.;
  if (extra > 0.) return 1. - tinta(textureLod(t, uv, extra));
  float s = tinta(textureLod(t, uv, 4.)), cable = textureLod(t, uv, .5).g*.8;
  if (s < .002) return 1. - cable;                              // lejos de un borde: todo sol o todo sombra
  if (s > .998) return 0.;
  s = 0.;
  // Penumbra: se promedia un disco de un par de celdas y se queda la línea media. Los escalones se funden en la curva,
  // y lo que es más fino que la penumbra (el canto de una chapa) no llega a oscurecer el muro.
  for (int i = 0; i < TAPS; i++) s += tinta(textureLod(t, uv + vogel(i)*uBlando, uLod));
  return 1. - max(smoothstep(.34, .66, s/float(TAPS)), cable);
}
vec2 gira(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c*p.x - s*p.y, s*p.x + c*p.y); }
float hoja(vec2 p, vec2 pie, float ang, float tam, float fase){
  float a = ang + (sin(uT*.62 + fase)*.035 + sin(uT*1.37 + fase*2.)*.014)*uViento;
  vec2 q = gira(p - pie, -a)/tam;
  q.y += sin(q.x*5. - uT*1.1 + fase)*.012*uViento*q.x;
  vec2 uv = vec2(q.x, q.y + .5);
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return 1.;
  return 1. - texture(uPalma, uv).r*.93;
}
float muneco(vec2 p){ // la sombra del peluche en el muro derecho, mientras está
  if (uMuneco.w <= 0.) return 1.;
  vec2 uv = (p - uMuneco.xy)/(2.*uMuneco.z) + .5;
  if (any(lessThan(uv, vec2(.01))) || any(greaterThan(uv, vec2(.99)))) return 1.;
  return 1. - uMuneco.w*smoothstep(.3, .7, textureLod(uSilueta, uv, 1.2).r);
}
// visibilidad de cada sol en un punto
float solA(vec3 p, float lod){ return mascara(uMasA, vec2(p.z, p.y), uCenA, lod) * PALMAS_A * (1. - texture(uObra, vec2(p.z, p.y)/12.).r); }
float solB(vec3 p, float lod){ return mascara(uMasB, vec2(p.x, p.y), uCenB, lod) * muneco(p.xy) * PALMAS_B * (1. - texture(uObra, vec2(p.x, p.y)/12.).g); }
float toldo(vec2 p){
  vec2 q = (p - uToldo.xy)/uToldo.zw, d = (.5 - abs(q))*uToldo.zw;
  float dentro = smoothstep(-.012, .012, min(d.x, d.y));
  vec2 uv = vec2(q.x + .5, .5 - q.y); float lod = .6 + 5.*sin(3.14159*uCalK);
  float mueve = step(.001, uCalK)*step(uCalK, .999), h = mueve > .5 ? mix(textureLod(uCalA, uv, lod).r, textureLod(uCalB, uv, lod).r, uCalK) : texture(uCalB, uv).r;
  float f = max(fwidth(h)*.75, .06); return 1. - dentro*(1. - smoothstep(.5 - f, .5 + f, h));
}
float solC(vec3 p, float lod){ return toldo(p.xz) * PALMAS_C * (1. - texture(uObra, vec2(p.x, p.z)/12.).b); }
vec3 cielo(vec3 d){ float y = clamp(d.y, 0., 1.); return mix(uCielo, uCenit, 1. - pow(1. - y, 2.6)); }
float grano(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
vec4 onda(vec2 p){ return texture(uOnda, (p + .5)/uLado); } // pendiente x, pendiente z, curvatura, altura
// Hasta dónde llega el color nuevo: sale de donde se hunden las letras, tiñe la pintura y trepa por los muros
float frente(vec3 p, float roto){ return smoothstep(-.06, .06, uFrente - distance(p, uOrigen) - roto); }
vec3 pinta(int i, float k){ return mix(uPalA[i], uPalB[i], k); }
// Luz que rebota en la pintura y baila en el muro: a = a lo largo del muro, y = altura
float destello(vec2 q, float y){
  vec4 o = onda(q); float c = 1. - o.b*(1.1 + y*.9);
  return clamp(c*c*c, 0., 5.)*exp(-y*.42)*smoothstep(0., .25, y);
}
// Lo que se ve al mirar desde p hacia r: muros con sus sombras, banco, vano y cielo
vec3 entorno(vec3 p, vec3 r, float lod){
  float tx = r.x < -1e-3 ? -p.x/r.x : 1e3, tz = r.z < -1e-3 ? -p.z/r.z : 1e3, t = min(tx, tz); vec3 h = p + r*t;
  if (t > 900.) return cielo(r);
  float alto = smoothstep(4.5, 9., h.y); vec3 arriba = mix(cielo(r), uPalB[1]*uSol[1]*.5, .35); if (alto > .99) return arriba;
  float k = frente(h, 0.); bool a = tx < tz;
  if (!a && h.x > uVano) { // por el vano se ve el patio del fondo con su escalera
    float t2 = t + 5.2/max(-r.z, .05); vec3 h2 = p + r*t2; float esc = .8 + .2*step(.5, fract(h2.y*5.2))*step(h2.y, 1.9);
    return mix(pinta(3, k)*(uSol[1]*.7*esc + uCielo*.4), mix(pinta(3, k)*uSol[1]*.45, cielo(r), .18), smoothstep(2.1, 3.4, h2.y));
  }
  if (h.y < .02 && r.y < 0.) return pinta(2, k)*(uSol[2]*.4 + uCielo*.3);
  vec3 c = a ? pinta(0, k)*(uSol[0]*solA(h, lod)*.96 + uSol[1]*pinta(1, k)*.16 + uCielo*.26) : pinta(1, k)*(uSol[1]*solB(h, lod)*.96 + uSol[0]*pinta(0, k)*.16 + uCielo*.24);
  float banco = smoothstep(.47, .43, h.y); // el banco corrido, a contraluz por delante
  return mix(mix(c, c*.72 + pinta(2, k)*uSol[2]*.08, banco), arriba, alto);
}
`;

export function materialPatio(def: Defines) {
  return new ShaderMaterial({
    uniforms: U, defines: def,
    vertexShader: /* glsl */`
      attribute vec2 luz; attribute float zona; varying vec3 vP, vN; varying vec2 vL; flat varying int vZ;
      void main(){ vP = position; vN = normal; vL = luz; vZ = int(zona + .5); gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`,
    fragmentShader: COMUN + /* glsl */`
      varying vec3 vP, vN; varying vec2 vL; flat varying int vZ;
      uniform sampler2D uEstuco, uRebote, uCieloMapa;
      vec3 pal(int i, float k){ return mix(uPalA[i], uPalB[i], k); }
      void main(){
        vec3 N = normalize(vN), V = normalize(cameraPosition - vP), a = abs(N);
        vec2 uv = a.x > a.y && a.x > a.z ? vP.zy : a.z > a.y ? vP.xy : vP.xz;
        vec3 e1 = texture(uEstuco, uv*.43).rgb, e2 = texture(uEstuco, uv.yx*.113 + .37).rgb;
        // la mano de pintura: un frente que avanza desde el rincón con el borde roto por la llana
        float k = frente(vP, (e2.b - .5)*2.2 + (e1.b - .5)*.8);
        float mancha = (e1.b - .5)*.34 + (e2.b - .5)*.42;
        vec3 alb = pal(vZ, k) * (1. + mancha);
        alb = mix(alb, alb*alb*1.5, clamp(-mancha*.9, 0., .5));       // donde la pintura es más vieja, más saturada
        if (vZ < 3 && vP.y < .5 && a.y < .5) alb *= 1. - .16*smoothstep(.28, .0, vP.y)*(.6 + e1.b);  // salpicadura de zócalo
        vec2 g = (e1.rg*2. - 1.)*.8 + (e2.rg*2. - 1.)*.5;
        float raso = dot(g, vec2(-.62, .78));                         // relieve visto por una luz rasante desde arriba
        vec3 reb = texture(uRebote, vL).rgb; reb *= reb;
        float ao = texture(uCieloMapa, vL).r; ao *= ao;
        float sa = N.x > .02 ? N.x*solA(vP, 0.) : 0., sb = N.z > .02 ? N.z*solB(vP, 0.) : 0., sc = N.y > .02 ? N.y*solC(vP, 0.) : 0.;
        if (vZ == 3) { sa = max(N.x, 0.)*.9; sb = max(N.z, 0.)*.55; sc = max(N.y, 0.); }
        if (vZ == 2) sa = sb = 0.;                                    // el peldaño queda ya bajo la obra
        vec3 sol = uSol[0]*sa + uSol[1]*sb + uSol[2]*sc;
        vec3 dif = sol*(1. + raso*.085)
          + (reb.r*pal(0, k)*uSol[0] + reb.g*pal(1, k)*uSol[1] + reb.b*pal(2, k)*uSol[2])*.5*(1. + raso*.16)
          + mix(uCielo, uCenit, .35)*ao*.55*(1. + raso*.22);
        if (vZ < 2 && vP.y > uNivel) { // la pintura devuelve el sol a los muros
          float y = vP.y - uNivel, d = N.x > .5 ? destello(vec2(.9 + y*.75, vP.z + y*.12), y) : N.z > .5 ? destello(vec2(vP.x + y*.12, .9 + y*.75), y) : 0.;
          dif += uSol[2]*d*.16*uDestello*step(vP.x, uVano);
        }
        vec3 col = alb*dif + uCielo*(.012 + .05*ao)*(1. - .7*max(max(sa, sb), sc))*(1. + raso*.3); // velo de cielo: las sombras tiran a vino, no a negro
        col *= 1. - .35*smoothstep(.07, .0, vP.y - uNivel)*step(uNivel, vP.y); // la línea donde la pintura moja la pared
        // suelo bruñido: refleja los muros, con sus sombras, más borroso cuanto más lejos
        if (N.y > .9 && vZ == 2) {
          vec3 r = reflect(-V, normalize(vec3(g.x*.03, 1., g.y*.03)));
          float tx = r.x < 0. ? -vP.x/r.x : 1e3, tz = r.z < 0. ? -vP.z/r.z : 1e3, t = min(tx, tz);
          vec3 h = vP + r*t; float lod = clamp(1.5 + t*.5, 1.5, 5.);
          vec3 w = tx < tz ? pal(0, k)*(uSol[0]*solA(h, lod) + uCielo*.35) : pal(1, k)*(uSol[1]*solB(h, lod) + uCielo*.35);
          float F = .035 + .5*pow(1. - max(dot(N, V), 0.), 4.);
          col += w*F*(.75 + mancha);
        }
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (grano(gl_FragCoord.xy) - .5)/160.;
      }`,
  });
}

type Trio = [number, number, number];

/** Lo que cambia de una caja a otra, en el orden en que lo rellena la escultura. */
export const ATRIBUTOS = ['aX', 'aZ', 'aY', 'aC', 'aPx', 'aPz'] as const;

/* Caja con chaflán: 24 vértices (esquina × cara), el bisel mide lo mismo sea cual sea el tamaño de la caja. */
export function geometriaCapa(max: number) {
  const g = new InstancedBufferGeometry(), pos: number[] = [], nor: number[] = [], ind: number[] = [];
  const id = (x: number, y: number, z: number, c: number) => ((x > 0 ? 4 : 0) + (y > 0 ? 2 : 0) + (z > 0 ? 1 : 0)) * 3 + c;
  for (let e = 0; e < 8; e++) for (let c = 0; c < 3; c++) {
    const s = [e & 4 ? 1 : -1, e & 2 ? 1 : -1, e & 1 ? 1 : -1], n = [0, 0, 0]; n[c] = s[c]!;
    pos.push(...s); nor.push(...n);
  }
  const P = (i: number) => { const k = Math.floor(i / 3), c = i % 3, s = [k & 4 ? 1 : -1, k & 2 ? 1 : -1, k & 1 ? 1 : -1]; return s.map((v, j) => (j === c ? v : v * 0.8)); };
  const tri = (a: number, b: number, c: number) => { // orienta hacia fuera
    const [p, q, r] = [P(a), P(b), P(c)] as [Trio, Trio, Trio], u = q.map((v, i) => v - p[i]!) as Trio, w = r.map((v, i) => v - p[i]!) as Trio;
    const n: Trio = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    ind.push(...(n[0] * (p[0] + q[0] + r[0]) + n[1] * (p[1] + q[1] + r[1]) + n[2] * (p[2] + q[2] + r[2]) > 0 ? [a, b, c] : [a, c, b]));
  };
  const cuad = (a: number, b: number, c: number, d: number) => { tri(a, b, c); tri(a, c, d); };
  for (const s of [-1, 1]) {
    cuad(id(s, -1, -1, 0), id(s, 1, -1, 0), id(s, 1, 1, 0), id(s, -1, 1, 0));
    cuad(id(-1, s, -1, 1), id(1, s, -1, 1), id(1, s, 1, 1), id(-1, s, 1, 1));
    cuad(id(-1, -1, s, 2), id(1, -1, s, 2), id(1, 1, s, 2), id(-1, 1, s, 2));
    for (const t of [-1, 1]) {
      cuad(id(s, t, -1, 0), id(s, t, 1, 0), id(s, t, 1, 1), id(s, t, -1, 1));
      cuad(id(s, -1, t, 0), id(s, 1, t, 0), id(s, 1, t, 2), id(s, -1, t, 2));
      cuad(id(-1, s, t, 1), id(1, s, t, 1), id(1, s, t, 2), id(-1, s, t, 2));
      for (const q of [-1, 1]) tri(id(s, t, q, 0), id(s, t, q, 1), id(s, t, q, 2));
    }
  }
  g.setIndex(ind);
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  for (const n of ATRIBUTOS) g.setAttribute(n, new InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(DynamicDrawUsage));
  g.instanceCount = max;
  return g;
}

const VERTICE = /* glsl */`
  attribute vec4 aPx, aPz;       // inclinación de los bordes de cada tramo, abajo y arriba
  attribute vec4 aX, aZ, aY, aC; // tramo en x y en z (abajo y arriba) · y0, y1, y el giro de cada borde · centro x, centro z, tono (-1 = cable), pintura
  uniform mat3 uGiro; uniform float uBisel;
  vec3 giraY(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c*p.x + s*p.z, p.y, c*p.z - s*p.x); }
  vec3 local(){
    bool alto = position.y > 0.; // sin mezclar: dos capas vecinas tienen que dar el mismo punto, hasta el último bit
    vec2 x = alto ? aX.zw : aX.xy, z = alto ? aZ.zw : aZ.xy; float bh = min(uBisel, .4*max(0., min(x.y - x.x, z.y - z.x)));
    vec3 p = vec3((x.x + x.y)*.5 + position.x*((x.y - x.x)*.5 - bh*(1. - abs(normal.x))), alto ? aY.y : aY.x, (z.x + z.y)*.5 + position.z*((z.y - z.x)*.5 - bh*(1. - abs(normal.z))));
    return uGiro*(giraY(p, alto ? aY.w : aY.z) + vec3(aC.x, 0., aC.y));
  }
  /** La cara, ya girada; donde la pieza se retuerce, además se inclina. */
  vec3 torcida(vec3 n, vec3 p){
    n = giraY(n, position.y > 0. ? aY.w : aY.z); vec3 r = transpose(uGiro)*p - vec3(aC.x, 0., aC.y);
    n.y -= dot(n, vec3(r.z, 0., -r.x))*(aY.w - aY.z)/max(aY.y - aY.x, .001); return uGiro*n;
  }
  vec3 cara(){ // hacia dónde mira cada canto: la curva se sombrea lisa
    vec2 i = position.y > 0. ? vec2(position.x > 0. ? aPx.w : aPx.z, position.z > 0. ? aPz.w : aPz.z) : vec2(position.x > 0. ? aPx.y : aPx.x, position.z > 0. ? aPz.y : aPz.x);
    if (abs(normal.x) > .5) return normalize(vec3(normal.x, -normal.x*i.x, 0.));
    if (abs(normal.z) > .5) return normalize(vec3(0., -normal.z*i.y, normal.z));
    return normal;
  }`;

export function materialPieza(def: Defines, uGiro: IUniform<Matrix3>, colores: Record<string, IUniform>, espejo = false) {
  return new ShaderMaterial({
    uniforms: { ...U, uGiro, ...colores }, defines: espejo ? { ...def, ESPEJO: 1 } : def, side: espejo ? BackSide : FrontSide,
    vertexShader: VERTICE + /* glsl */`
      uniform vec3 uCentro; uniform float uNivel; varying vec3 vP, vQ, vN, vL; varying vec2 vE; varying float vCable, vCapa, vH;
      void main(){ vH = (aY.x + aY.y)*.5 + position.y*(aY.y - aY.x)*.5; vCapa = position.y*.5 + .5; vQ = local(); vP = vQ + uCentro; vL = cara(); vN = abs(normal.y) > .5 ? uGiro*vL : torcida(vL, vQ); vE = aC.zw; vCable = step(aC.z, 0.);
        vec3 p = vP;
        #ifdef ESPEJO
          p.y = 2.*uNivel - p.y;
        #endif
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); if (aY.y <= aY.x) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: COMUN + /* glsl */`
      varying vec3 vP, vQ, vN, vL; varying vec2 vE; varying float vCable, vCapa, vH;
      uniform sampler2D uProA, uProB, uProC; uniform vec3 uLaca[4]; mat2 giro;
      float libre(sampler2D t, vec2 p, float d, float sesgo){
        vec2 uv = p/(2.*uR) + .5; float z = d/(2.*uR) + .5 - sesgo, s = 0.;
        for (int i = 0; i < 5; i++) s += step(z, texture(t, uv + vogel(i)*.0016).r);
        return s/5.;
      }
      float abierto(sampler2D t, vec2 p, float d){ // oclusión ancha: cuánto cielo ve en ese eje
        vec2 uv = p/(2.*uR) + .5; float z = d/(2.*uR) + .5 - .012, s = 0.;
        for (int i = 0; i < 8; i++) s += step(z, texture(t, uv + giro*(vogel(i)*.05)).r);
        return s/8.;
      }
      void main(){
        float alfa = 1.; vec3 ojo = cameraPosition;
        if (vP.y < uNivel - .03) discard;
        #ifdef ESPEJO
          ojo.y = 2.*uNivel - ojo.y; if (vP.y < uNivel) discard;
        #endif
        vec3 N = normalize(vN), V = normalize(ojo - vP);
        float ang = 6.2831853*grano(gl_FragCoord.xy); giro = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)); // cada píxel gira sus muestras: grano finísimo en vez de bandas
        float la = N.x > .01 ? N.x*libre(uProA, vQ.zy, -vQ.x, .004) : 0.;
        float lb = N.z > .01 ? N.z*libre(uProB, vQ.xy, -vQ.z, .004) : 0.;
        float lc = N.y > .01 ? N.y*libre(uProC, vQ.xz, -vQ.y, .004) : 0.;
        vec3 ab = vec3(abierto(uProA, vQ.zy, -vQ.x), abierto(uProB, vQ.xy, -vQ.z), abierto(uProC, vQ.xz, -vQ.y));
        vec2 par = mod(floor(gl_FragCoord.xy), 2.) - .5; ab -= dFdx(ab)*par.x; ab -= dFdy(ab)*par.y; // la media con los tres píxeles vecinos: si no, el grano se ve como una tela
        float oa = clamp(ab.x, 0., 1.), ob = clamp(ab.y, 0., 1.), oc = clamp(ab.z, 0., 1.);
        vec3 l2 = normalize(vL); l2 *= l2; float cual = l2.x/(l2.x + l2.z + .0001), wc = max(.15, .8*fwidth(cual)), lado = smoothstep(.5 - wc, .5 + wc, cual); // las dos lecturas, cada una con su pintura; en el chaflán se funden
        vec3 alb = mix(uLaca[2], uLaca[3], lado)*vE.x;
        float fw = fwidth(vCapa), junta = (1. - smoothstep(.05, .05 + max(fw, .06), min(vCapa, 1. - vCapa)))*min(1., .16/max(fw, .001))*step(l2.y, .5); alb *= 1. - .04*junta;
        // baño: la pintura de la piscina escurre de arriba abajo, en regueros
        float u = (lado > .5 ? vQ.z + 3.1 : vQ.x + 7.3)*19., f = fract(u) - .5, id = floor(u), az = fract(sin(id*127.1)*43758.5), az2 = fract(sin(id*311.7)*43758.5);
        float ancho = mix(.26, .5, az2), gotea = sqrt(max(0., 1. - f*f/(ancho*ancho)))*az*az*.26;   // cada reguero, su ancho y su largo, con la punta redonda
        float linea = vE.y + .02 + .05*sin(u*.21 + 1.) + .03*sin(u*.53) - gotea;                    // la laca nueva cae sobre el baño con la punta redonda
        float bano = (1. - smoothstep(-.004, .004, vH - linea))*(1. - vCable), borde = (1. - vCable)*step(-90., vE.y)*smoothstep(.03, .0, abs(vH - linea - .012));
        vec3 tinte = pinta(2, frente(vec3(vP.x, uNivel, vP.z), 0.)); alb = mix(alb, tinte*1.06, bano);
        if (vCable > .5) alb = vec3(.16, .13, .13);
        vec3 n2 = N*N; float occ = .35 + .65*(n2.x*oa + n2.y*oc + n2.z*ob);
        vec3 amb = N.x < 0. ? uPalB[0]*uSol[0]*.55*n2.x : (uCielo*.75 + uPalB[0]*.2)*n2.x*(.4 + .6*oa);
        amb += N.z < 0. ? uPalB[1]*uSol[1]*.55*n2.z : (uCielo*.6 + uPalB[1]*.2)*n2.z*(.4 + .6*ob);
        amb += N.y < 0. ? uPalB[2]*uSol[2]*.6*n2.y : uCenit*1.1*n2.y*(.4 + .6*oc);
        vec3 s0 = mix(uSol[0], vec3(dot(uSol[0], vec3(.3,.55,.15))), .55), s1 = mix(uSol[1], vec3(dot(uSol[1], vec3(.3,.55,.15))), .55), s2 = mix(uSol[2], vec3(dot(uSol[2], vec3(.3,.55,.15))), .4);
        vec3 dif = s0*la*.9 + s1*lb*.66 + s2*lc*1.12;                 // un sol manda: cada cara, un valor distinto
        vec3 col = alb*(dif + amb*.78*occ);
        // laca: refleja de verdad los muros con sus sombras, la pintura de abajo y el cielo
        vec3 r = reflect(-V, N); r.y += borde*.25;
        vec3 env = entorno(vP, r, 4.);
        float F = .05 + .75*pow(1. - max(dot(N, V), 0.), 5.);
        col += env*F*(.35 + .65*occ)*(1. - vCable)*(1. + bano*.6);
        // la pintura de abajo también la ilumina, y tiembla
        float baja = max(-N.y*.5 + .5, 0.)*exp(-max(vP.y - uNivel, 0.)*1.3); vec4 on = onda(vP.xz + N.xz*.4);
        col += alb*uPalB[2]*uSol[2]*baja*.5*(1. - on.b*.6);
        vec3 H; float br = 0.; float e = mix(90., 260., bano);
        H = normalize(V + vec3(1,.12,0)); br += pow(max(dot(N, H), 0.), e)*step(.001, la)*oa;
        H = normalize(V + vec3(0,.12,1)); br += pow(max(dot(N, H), 0.), e)*step(.001, lb)*ob;
        H = normalize(V + vec3(.1,1,.1)); br += pow(max(dot(N, H), 0.), e)*step(.001, lc)*oc;
        br *= 1. - .8*smoothstep(.05, .3, min(l2.x, l2.z)); // el canto, sin punteado
        col += uSol[1]*br*(.42 + bano)*(1. - vCable) + uSol[1]*borde*.05;
        gl_FragColor = vec4(col, alfa);
        #ifndef ESPEJO
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (grano(gl_FragCoord.xy) - .5)/160.;
        #endif
      }`,
  });
}

/** La piscina: pintura espesa y brillante. Recibe el sol (y el texto) en la superficie y refleja el patio entero. */
export function materialPiscina(def: Defines) {
  return new ShaderMaterial({
    uniforms: U, defines: def,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }',
    fragmentShader: COMUN + /* glsl */`
      varying vec3 vP; uniform sampler2D uEspejo, uProC; uniform vec2 uPantalla;
      void main(){
        vec3 V = normalize(cameraPosition - vP); float lejos = distance(cameraPosition, vP);
        vec4 o = onda(vP.xz); vec2 g = o.xy;
        // menisco contra el banco
        g.x -= .55*exp(-max(vP.x - .49, 0.)*34.); g.y -= .55*exp(-max(vP.z - .49, 0.)*34.)*step(vP.x, uVano);
        g /= 1. + .9*length(g);                                        // espesa: la cresta nunca se pone de pie
        vec3 N = normalize(vec3(-g.x, 1., -g.y));
        vec2 w = vP.xz*1.7; float rem = sin(w.x*1.3 + sin(w.y*1.9 + uT*.3)*1.2) + sin(w.y*2.1 + sin(w.x*1.6 - uT*.25)*1.4); // el tinte se arremolina
        float k = frente(vP, rem*.22 + (o.x + o.y)*1.2), filo = 4.*k*(1. - k);
        vec3 alb = pinta(2, k)*(1. + filo*.35);
        vec3 q = vP; q.xz += g*.16;                                    // la luz del texto se mece con la superficie
        float sc = solC(q, 0.);
        // sombra de las letras cuando están cerca de la pintura
        vec2 up = (vP.xz - uCentro.xz)/(2.*uR) + .5; float s = 0.;
        if (uReposo < .995 && max(abs(up.x - .5), abs(up.y - .5)) < .5) for (int i = 0; i < 6; i++) { float z = texture(uProC, up + vogel(i)*.012).r; float alto = uCentro.y - (z*2. - 1.)*uR - uNivel; s += z < .999 ? smoothstep(.85, .1, alto) : 0.; }
        sc *= 1. - .85*s/6.;
        if (uMuneco.w > 0.) sc *= 1. - .8*uMuneco.w*smoothstep(1.15, .7, distance(vP.xz, uMuneco2.xy)/max(uMuneco2.z, .001));
        vec3 L = normalize(vec3(.42, .86, .3));
        float lam = clamp(1. + (dot(N, L) - L.y)*2.6, .25, 1.8);
        vec3 reb = (pinta(0, k)*uSol[0]*exp(-vP.x*.55) + pinta(1, k)*uSol[1]*exp(-vP.z*.55)*step(vP.x, uVano + .5))*.3;
        float ao = .5 + .5*smoothstep(0., 1.6, min(vP.x, vP.z) - .4);
        vec3 col = alb*(uSol[2]*sc*lam + reb + mix(uCielo, uCenit, .4)*.34*ao*(1. + (lam - 1.)*.7)) + uCielo*.012;
        // espejo
        vec3 r = reflect(-V, N); r.y = abs(r.y);
        vec3 env = entorno(vP, r, clamp(1. + lejos*.16, 1., 3.5));
        vec2 uv = gl_FragCoord.xy/uPantalla, d = vec2(dot(g, vec2(-.72, .69)), dot(g, vec2(.69, .72)))*vec2(.12, .2)*min(1., 6./lejos);
        vec2 e = .75/vec2(textureSize(uEspejo, 0)); // cuatro lecturas: funden los escalones del reflejo, que va a media resolución
        vec4 pz = (texture(uEspejo, uv + d + e) + texture(uEspejo, uv + d - e) + texture(uEspejo, uv + d + vec2(e.x, -e.y)) + texture(uEspejo, uv + d + vec2(-e.x, e.y)))*.25; env = mix(env, pz.rgb/max(pz.a, .001), clamp(pz.a, 0., 1.));
        float F = .04 + .96*pow(1. - max(dot(N, V), .16), 5.);
        col = col*(1. - F) + env*min(1., F*1.55);
        // el sol en las crestas
        float b = pow(max(dot(N, normalize(V + L)), 0.), 420.); col += uSol[2]*b*2.2*(.25 + .75*sc);
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (grano(gl_FragCoord.xy) - .5)/160.;
      }`,
  });
}

/** Gotas que saltan: elipsoides de la misma pintura. */
export function materialGota(def: Defines) {
  return new ShaderMaterial({
    uniforms: U, defines: def,
    vertexShader: 'varying vec3 vP, vN; void main(){ vec4 p = instanceMatrix*vec4(position, 1.); vP = p.xyz; vN = normalize(mat3(instanceMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*p; }',
    fragmentShader: COMUN + `varying vec3 vP, vN; void main(){ if (vP.y < uNivel) discard; vec3 N = normalize(vN), V = normalize(cameraPosition - vP), r = reflect(-V, N);
      vec3 alb = pinta(2, frente(vec3(vP.x, uNivel, vP.z), 0.)); vec3 c = alb*(uSol[2]*max(N.y, 0.)*.8 + uSol[1]*max(N.z, 0.)*.5 + uSol[0]*max(N.x, 0.)*.5 + uCielo*.3);
      c += entorno(vP, r, 4.)*(.05 + .8*pow(1. - max(dot(N, V), 0.), 4.)) + uSol[1]*pow(max(dot(N, normalize(V + vec3(.42, .86, .3))), 0.), 120.)*1.4;
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
}

/** Pasada de sombra: la misma geometría vista a lo largo de cada eje. r = la pieza, g = los cables, b = la letra exacta. */
export function materialSombra(uGiro: IUniform<Matrix3>, uEje: IUniform<number>) {
  return new ShaderMaterial({
    side: DoubleSide, uniforms: { uGiro, uEje, uR: U.uR, uNivel: U.uNivel, uCentro: U.uCentro, uBisel: { value: 0 } },
    vertexShader: VERTICE + /* glsl */`
      uniform int uEje; uniform float uR; uniform vec3 uCentro; varying float vCable, vAlto;
      void main(){ vCable = step(aC.z, 0.);
        vec3 q = local(); vAlto = q.y + uCentro.y; q /= uR; vec3 c = uEje == 0 ? vec3(q.z, q.y, -q.x) : uEje == 1 ? vec3(q.x, q.y, -q.z) : vec3(q.x, q.z, -q.y);
        c.z = clamp(c.z, -.999, .999); gl_Position = aY.y <= aY.x || (uEje == 2 && vCable > .5) ? vec4(2., 2., 2., 1.) : vec4(c, 1.); }`,
    fragmentShader: 'uniform float uNivel; varying float vCable, vAlto; void main(){ if (vAlto < uNivel) discard; gl_FragColor = vec4(1. - vCable, vCable, 0., 1.); }',
  });
}
export function materialLetra() {
  return new ShaderMaterial({
    uniforms: { uImg: { value: null }, uTam: { value: new Vector2() }, uEspejo: { value: 1 } }, depthTest: false, depthWrite: false, transparent: true,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
    vertexShader: 'uniform vec2 uTam; uniform float uEspejo; varying vec2 vU; void main(){ vU = vec2(position.x*uEspejo + .5, position.y + .5); gl_Position = vec4(position.xy*uTam, 0., 1.); }',
    fragmentShader: 'uniform sampler2D uImg; varying vec2 vU; void main(){ gl_FragColor = vec4(0., 0., texture2D(uImg, vU).r, 0.); }',
  });
}

/** Hojas de palmera en primer plano, fuera de foco. */
export function materialHoja() {
  return new ShaderMaterial({
    uniforms: { ...U, uFase: { value: 0 } }, transparent: true, depthWrite: false, side: DoubleSide, defines: { NTAPS: 14, PALMAS_A: '1.', PALMAS_B: '1.', PALMAS_C: '1.' },
    vertexShader: `uniform float uT, uViento, uFase; varying vec2 vU;
      void main(){ vU = uv; vec3 p = position; float k = uv.x*uv.x;
        p.y += (sin(uT*.62 + uFase)*.05 + sin(uT*1.4 + uFase*2.)*.018)*k*uViento - k*.16; p.z += sin(uT*.5 + uFase)*.05*k;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p, 1.); }`,
    fragmentShader: COMUN + `varying vec2 vU;
      void main(){ float a = 0.; for (int i = 0; i < 14; i++) a += textureLod(uPalma, vU + vogel(i)*vec2(.013, .026), 1.5).r/14.; a = smoothstep(.06, .7, a); // desenfoque de disco
        vec3 c = mix(vec3(.004, .016, .014), vec3(.012, .05, .03), vU.x)*(uCielo + uSol[2]*.6) + uPalB[0]*.014; // a contraluz
        gl_FragColor = vec4(c, a*.97);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function materialCielo() {
  return new ShaderMaterial({
    uniforms: U, depthWrite: false, defines: { NTAPS: 1, PALMAS_A: '1.', PALMAS_B: '1.', PALMAS_C: '1.' },
    vertexShader: 'varying vec3 vD; void main(){ vec4 p = vec4(position.xy, 1., 1.); vD = (inverse(viewMatrix)*vec4((inverse(projectionMatrix)*p).xyz, 0.)).xyz; gl_Position = p; }',
    fragmentShader: COMUN + `varying vec3 vD; void main(){ vec3 d = normalize(vD); gl_FragColor = vec4(cielo(vec3(d.x, d.y*1.6 + .05, d.z))*1.25, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
}

// --- Sombras que vienen de fuera del encuadre ---------------------------------------------------
/** r = muro izquierdo (z,y) · g = muro derecho (x,y) · b = suelo (x,z). 12 m de lado; a baja resolución, la penumbra sale sola. */
export function texturaObra({ a, b, c }: Record<'a' | 'b' | 'c', Poligono[]>) {
  const N = 384, k = N / 12, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const x = cv.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, N, N); x.globalCompositeOperation = 'lighter';
  ([[a, '#f00'], [b, '#0f0'], [c, '#00f']] as const).forEach(([l, col]) => {
    x.fillStyle = col;
    for (const pol of l) { x.beginPath(); pol.forEach(([u, v], i) => (i ? x.lineTo(u * k, N - v * k) : x.moveTo(u * k, N - v * k))); x.fill(); }
  });
  const t = new CanvasTexture(cv); t.colorSpace = NoColorSpace; return t;
}

/** Una hoja de palmera tumbada: el pie en u=0, la punta en u=1. */
export function texturaPalma() {
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round';
  let s = 5; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const eje = (t: number): [number, number] => [t * W * 0.93, H * (0.5 + 0.1 * Math.sin(t * 2.6) - 0.16 * t * t)];
  x.beginPath(); for (let t = 0; t <= 1; t += 0.02) x.lineTo(...eje(t)); x.lineWidth = 7; x.stroke();
  for (let t = 0.16; t < 0.99; t += 0.0125) for (const lado of [-1, 1]) {
    const [px, py] = eje(t), largo = H * 0.46 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.82)) ** 0.8 * (0.82 + rnd() * 0.25);
    const ang = lado * (1.12 - t * 0.62 + (rnd() - 0.5) * 0.2), cx = px + Math.cos(ang) * largo * 0.55, cy = py + Math.sin(ang) * largo * 0.55;
    const fx = px + Math.cos(ang * 0.8) * largo, fy = py + Math.sin(ang * 0.86) * largo + largo * 0.1, gr = 5.2 * (1 - t * 0.35);
    x.beginPath(); x.moveTo(px, py - gr / 2); x.quadraticCurveTo(cx, cy - gr, fx, fy); x.quadraticCurveTo(cx, cy + gr, px, py + gr / 2); x.fill();
  }
  const t = new CanvasTexture(cv); t.colorSpace = NoColorSpace; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; return t;
}
