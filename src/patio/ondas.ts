// La superficie de la pintura: un campo de alturas que guarda altura y velocidad, y otro con su pendiente ya calculada.
import { HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, Vector4, WebGLRenderTarget, type IUniform, type Texture, type WebGLRenderer } from 'three';

const PASO = 1 / 60;
const GOLPES = 10;
/** Tamaño con el que se afinó la pintura; con menos celdas, las olas tienen que correr igual. */
const PATRON = 256;
const VERT = 'varying vec2 vU; void main(){ vU = position.xy*.5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

export type Ondas = ReturnType<typeof crearOndas>;

/** lado: metros que cubre el mapa, con el rincón en (-0.5, -0.5). salida: el uniforme donde se deja la pendiente. */
export function crearOndas(renderer: WebGLRenderer, lado: number, salida: IUniform<Texture | null>) {
  const golpes = Array.from({ length: GOLPES }, () => new Vector4());
  const px = { value: 1 };
  const uK = { value: 1 };
  const uH: IUniform<Texture | null> = { value: null };
  const sim = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { uH, px, uK, uG: { value: golpes }, uN: { value: 0 }, uLado: { value: lado } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `precision highp float; varying vec2 vU; uniform sampler2D uH; uniform float px, uLado, uK; uniform vec4 uG[${GOLPES}]; uniform int uN;
      void main(){ vec2 d = texture2D(uH, vU).rg;
        float c = texture2D(uH, vU + vec2(px, 0.)).r + texture2D(uH, vU - vec2(px, 0.)).r + texture2D(uH, vU + vec2(0., px)).r + texture2D(uH, vU - vec2(0., px)).r;
        float q = texture2D(uH, vU + px).r + texture2D(uH, vU - px).r + texture2D(uH, vU + vec2(px, -px)).r + texture2D(uH, vU + vec2(-px, px)).r;
        float lap = ((c*2. + q)/12. - d.r)*uK;
        d.g += lap*1.15; d.g *= .982; d.r = (d.r + d.g)*.9985 + lap*.14; // espesa: la onda corta se apaga antes que la larga
        vec2 p = vU*uLado - .5;
        for (int i = 0; i < ${GOLPES}; i++) { if (i >= uN) break; float r = length(p - uG[i].xy)/uG[i].z; if (r < 1.) { float k = 1. - r*r; d.g += uG[i].w*k*k*(1. - 2.2*r*r); } }
        vec2 e = smoothstep(vec2(1.), vec2(.93), vU); d *= mix(.9, 1., e.x*e.y);
        gl_FragColor = vec4(clamp(d, -.6, .6), 0., 1.); }`,
  });
  const der = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { uH, px, uT: { value: 0 }, uLado: { value: lado } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `precision highp float; varying vec2 vU; uniform sampler2D uH; uniform float px, uT, uLado;
      // mar de fondo: ondas largas y lentas para que nunca esté muerta del todo
      vec3 mar(vec2 p){ vec3 s = vec3(0.); vec2 d; float f, a;
        #define O(X,Y,F,A,W) d = vec2(X,Y); f = dot(d,p)*F + uT*W; a = A; s += vec3(d*cos(f)*a, -sin(f)*a*F);
        O(.83,.56,2.1,.010,.7) O(-.45,.89,3.3,.008,-.9) O(.97,-.24,4.7,.006,1.15) O(.31,.95,6.9,.0042,-1.4) O(-.8,-.6,9.4,.0028,1.8) return s; }
      void main(){ float h = texture2D(uH, vU).r, l = texture2D(uH, vU - vec2(px,0.)).r, r = texture2D(uH, vU + vec2(px,0.)).r, d = texture2D(uH, vU - vec2(0.,px)).r, u = texture2D(uH, vU + vec2(0.,px)).r;
        float paso = uLado*px; vec2 p = vU*uLado - .5; vec3 m = mar(p + .15*sin(p.yx*1.7 + uT*.2));
        gl_FragColor = vec4(vec2(r - l, u - d)/(2.*paso) + m.xy, (l + r + u + d - 4.*h)/(paso*paso)*.05 + m.z, h); }`,
  });
  const cuadro = new Mesh(new PlaneGeometry(2, 2), sim);
  cuadro.frustumCulled = false;
  const escena = new Scene().add(cuadro);
  const camara = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pintar = (m: ShaderMaterial, d: WebGLRenderTarget) => {
    cuadro.material = m;
    renderer.setRenderTarget(d);
    renderer.render(escena, camara);
  };

  let mapas: WebGLRenderTarget[] = [];
  const cola: [number, number, number, number][] = [];
  let resto = 0;
  const soltar = () => mapas.splice(0).forEach((t) => t.dispose());

  return {
    /** Celdas por lado. Cambiarlo deja la pintura en calma. */
    tamano(N: number) {
      if (mapas[0]?.width === N) return;
      soltar();
      mapas = Array.from({ length: 3 }, () => new WebGLRenderTarget(N, N, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter }));
      px.value = 1 / N;
      uK.value = (N / PATRON) ** 2;
      renderer.setClearColor(0, 0);
      for (const t of mapas) {
        renderer.setRenderTarget(t);
        renderer.clear();
      }
      salida.value = mapas[2]!.texture;
    },
    /** Un golpe en la superficie: centro (m), radio (m) y fuerza (negativa, hunde). */
    golpe(x: number, z: number, r: number, f: number) {
      if (cola.length < 40) cola.push([x, z, r, f]);
    },
    paso(dt: number, t: number) {
      resto = Math.min(resto + dt, PASO * 3);
      while (resto >= PASO * 0.98) {
        resto -= PASO;
        const g = cola.splice(0, GOLPES);
        g.forEach((q, i) => golpes[i]!.set(...q));
        sim.uniforms.uN!.value = g.length;
        uH.value = mapas[0]!.texture;
        pintar(sim, mapas[1]!);
        mapas = [mapas[1]!, mapas[0]!, mapas[2]!];
      }
      uH.value = mapas[0]!.texture;
      der.uniforms.uT!.value = t;
      pintar(der, mapas[2]!);
    },
    destruir: soltar,
  };
}
