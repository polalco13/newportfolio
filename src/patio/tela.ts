// La tela del peluche, el baño de pintura que le escurre y su silueta. Aparte de los demás materiales: solo se descarga con él.
import { BackSide, DoubleSide, FrontSide, ShaderMaterial, type IUniform } from 'three';
import { COMUN, U, type Defines } from './materiales';

/** El peluche: tela mate bajo los mismos soles y, por encima, el baño de pintura que le va escurriendo. */
export function materialPeluche(def: Defines, suyos: Record<string, IUniform>, espejo = false) {
  return new ShaderMaterial({
    uniforms: { ...U, ...suyos }, defines: espejo ? { ...def, ESPEJO: 1 } : def, side: espejo ? BackSide : FrontSide,
    vertexShader: /* glsl */`
      #include <common>
      #include <skinning_pars_vertex>
      uniform mat4 uReposa; uniform float uNivel; varying vec3 vP, vN, vR; varying vec2 vU; varying float vPelo;
      void main(){
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vU = uv; vN = mat3(modelMatrix)*objectNormal; vP = (modelMatrix*vec4(transformed, 1.)).xyz; vR = (uReposa*vec4(position, 1.)).xyz;
        // La coronilla y la nuca venían casi de color piel: dentro del casquete, lo claro pasa a castaño
        float cara = smoothstep(0., .06, vR.z)*(1. - smoothstep(.95, .99, vR.y)), orejas = smoothstep(.22, .25, abs(vR.x))*(1. - smoothstep(.89, .93, vR.y));
        vPelo = smoothstep(.64, .68, vR.y)*(1. - cara)*(1. - orejas);
        vec3 p = vP;
        #ifdef ESPEJO
          p.y = 2.*uNivel - p.y;
        #endif
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
      }`,
    fragmentShader: COMUN + /* glsl */`
      varying vec3 vP, vN, vR; varying vec2 vU; varying float vPelo; uniform sampler2D uColor, uRelieve; uniform float uBano;
      void main(){
        vec3 ojo = cameraPosition;
        #ifdef ESPEJO
          ojo.y = 2.*uNivel - ojo.y; if (vP.y < uNivel) discard;
        #else
          if (vP.y < uNivel - .03) discard;
        #endif
        vec3 N = normalize(vN), V = normalize(ojo - vP);
        // el baño: baja en regueros con la punta redonda, y deja la tela limpia por encima
        float u = (vR.x*1.3 + vR.z*.9 + 4.)*15., f = fract(u) - .5, id = floor(u), az = fract(sin(id*127.1)*43758.5), az2 = fract(sin(id*311.7)*43758.5), ancho = mix(.28, .5, az2);
        float linea = uBano + .03*sin(u*.33) - sqrt(max(0., 1. - f*f/(ancho*ancho)))*az*az*.2, bano = 1. - smoothstep(-.005, .005, vR.y - linea), borde = smoothstep(.03, 0., abs(vR.y - linea + .012))*step(.02, uBano + .1);
        #ifndef ESPEJO
          vec3 a1 = dFdx(vP), a2 = dFdy(vP); vec2 b1 = dFdx(vU), b2 = dFdy(vU); vec3 c1 = cross(a2, N), c2 = cross(N, a1), T = c1*b1.x + c2*b2.x, B = c1*b1.y + c2*b2.y;
          float d = max(dot(T, T), dot(B, B)); vec3 n = texture(uRelieve, vU).xyz*2. - 1.; n.xy *= (d > 0. ? inversesqrt(d) : 0.)*mix(1.25, .3, bano); N = normalize(T*n.x + B*n.y + N*n.z);
        #endif
        vec3 alb = texture(uColor, vU).rgb; float claro = dot(alb, vec3(.2126, .7152, .0722));
        alb = mix(alb, vec3(.15, .078, .042)*(.5 + 1.5*claro), vPelo*smoothstep(.12, .3, claro));
        alb = mix(alb, pinta(2, 1.)*1.06, bano);
        float envuelve = mix(.3, .06, bano), la = max(0., (N.x + envuelve)/(1. + envuelve)), lb = max(0., (N.z + envuelve)/(1. + envuelve)), lc = max(0., N.y);
        vec3 lu = vec3(.3, .55, .15), s0 = mix(uSol[0], vec3(dot(uSol[0], lu)), .6), s1 = mix(uSol[1], vec3(dot(uSol[1], lu)), .6), s2 = mix(uSol[2], vec3(dot(uSol[2], lu)), .45);
        float hondo = smoothstep(0., .5, vP.y - uNivel), nv = max(dot(N, V), 0.); vec3 n2 = N*N;
        vec3 amb = (N.x < 0. ? uPalB[0]*uSol[0]*.55 : uCielo*.75 + uPalB[0]*.2)*n2.x + (N.z < 0. ? uPalB[1]*uSol[1]*.55 : uCielo*.6 + uPalB[1]*.2)*n2.z + (N.y < 0. ? uPalB[2]*uSol[2]*.6 : uCenit*.5 + uCielo*.3)*n2.y;
        vec3 col = alb*(s0*la*1.02 + s1*lb*.5 + s2*lc*.55 + amb*.6)*mix(.62, 1., hondo);
        col += alb*uPalB[2]*uSol[2]*max(.5 - N.y*.5, 0.)*exp(-max(vP.y - uNivel, 0.)*1.6)*.5*(1. - onda(vP.xz + N.xz*.4).b*.6); // la pintura lo ilumina desde abajo
        col += (alb*.8 + .06)*(uCielo*.5 + s0*.5)*pow(1. - nv, 2.4)*(1. - bano); // pelusa a contraluz, de su mismo color
        vec3 r = reflect(-V, N); r.y += borde*.25; vec3 H = normalize(V + vec3(1., .5, .35));
        col += (entorno(vP, r, 4.)*(.06 + .7*pow(1. - nv, 5.)) + uSol[1]*pow(max(dot(N, H), 0.), 150.)*1.2)*max(bano, borde*.4);
        gl_FragColor = vec4(col, 1.);
        #ifndef ESPEJO
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (grano(gl_FragCoord.xy) - .5)/160.;
        #endif
      }`,
  });
}
/** Su silueta vista a lo largo del sol del muro derecho. */
export function materialSombraPeluche() {
  return new ShaderMaterial({
    side: DoubleSide, depthTest: false, depthWrite: false, uniforms: { uMuneco: U.uMuneco, uMuneco2: U.uMuneco2, uNivel: U.uNivel },
    vertexShader: /* glsl */`
      #include <common>
      #include <skinning_pars_vertex>
      uniform vec4 uMuneco; uniform vec3 uMuneco2; uniform float uNivel; varying float vAlto;
      void main(){
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 p = modelMatrix*vec4(transformed, 1.); vAlto = p.y;
        gl_Position = vec4((p.x - uMuneco2.x)*1.1/uMuneco.z, ((p.y - uNivel)*1.1 + uNivel - uMuneco.y)/uMuneco.z, 0., 1.);
      }`,
    fragmentShader: 'uniform float uNivel; varying float vAlto; void main(){ if (vAlto < uNivel) discard; gl_FragColor = vec4(1.); }',
  });
}
