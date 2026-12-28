// Ciel d'après-midi : dégradé, halo du soleil et gros nuages cotonneux. Les nuages sont calculés
// une seule fois dans une texture (voûte octaédrique) ; un petit cube flou sert aux reflets.
import * as THREE from 'three';
import { SUN_DIR, U, surf } from './gfx';
import { NOISE } from './glsl';

const GRADIENT = /* glsl */`
vec3 skyBase(vec3 d, float sd) {
  float t = clamp(d.y, 0., 1.);
  vec3 c = mix(vec3(.72, .85, .94), vec3(.171, .448, .89), smoothstep(0., .25, t));
  c = mix(c, vec3(.033, .187, .71), smoothstep(.2, .85, t));
  c = mix(c, mix(vec3(.72, .85, .94), vec3(.147, .274, .074), .55), smoothstep(0., -.12, d.y));
  return c + vec3(1., .85, .57) * (pow(sd, 6.) * .18 + pow(sd, 60.) * .35);
}
vec2 octa(vec3 d) { d /= abs(d.x) + abs(d.y) + abs(d.z); return vec2(d.x + d.z, d.x - d.z) * .5 + .5; } // demi-sphère du haut
vec3 clouds(vec3 col, vec3 k, vec3 d, float sd) {
  vec3 cc = mix(vec3(1., .98, .91), vec3(.448, .571, .83), k.g * .85) + vec3(1., .85, .57) * k.b * (.25 + .9 * pow(sd, 4.));
  return mix(col, cc, k.r * smoothstep(.02, .22, d.y));
}`;

export function buildSky(r: THREE.WebGLRenderer, scene: THREE.Scene) {
  const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), vs = 'out vec2 uv0; void main() { uv0 = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
  const bake = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...U }, vertexShader: vs, depthTest: false, depthWrite: false,
    fragmentShader: /* glsl */`precision highp float; ${NOISE} uniform vec3 uSunDir; in vec2 uv0; out vec4 o;
      float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float f5(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 6; i++) { s += a * n(p); p = p * 2.03 + vec2(17.1, 9.3); a *= .5; } return s; }
      float cloud(vec2 p) { return f5(p * .55) * .75 + f5(p * 1.6 + 4.) * .35; }
      void main() {
        vec2 q = uv0 * 2. - 1.; vec3 d = vec3(q.x + q.y, 0., q.x - q.y) * .5; d.y = 1. - abs(d.x) - abs(d.z); d = normalize(d);
        vec2 uv = d.xz / (max(d.y, 0.) + .12) * 1.6;
        const float C = .47; float c = cloud(uv), k = smoothstep(C, C + .1, c), c2 = cloud(uv + normalize(uSunDir.xz) * .18);
        o = vec4(k, smoothstep(C - .02, C + .28, c2), (1. - smoothstep(C + .02, C + .12, c)) * k, 1.);
      }`,
  });
  const s = new THREE.Scene(), mesh = new THREE.Mesh(tri, bake);
  mesh.frustumCulled = false; s.add(mesh);
  const map = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  r.setRenderTarget(map); r.render(s, cam);
  // cube de reflets (sans le disque du soleil : il a son propre reflet) ; en bas, la nappe chaude
  const env = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
  const face = { value: 0 };
  mesh.material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { uSky: { value: map.texture }, uSunDir: U.uSunDir, face }, vertexShader: vs, depthTest: false, depthWrite: false,
    fragmentShader: /* glsl */`precision highp float; uniform sampler2D uSky; uniform vec3 uSunDir; uniform int face; in vec2 uv0; out vec4 o; ${GRADIENT}
      void main() {
        vec2 q = uv0 * 2. - 1.; vec3 d;
        if (face == 0) d = vec3(1., -q.y, -q.x); else if (face == 1) d = vec3(-1., -q.y, q.x); else if (face == 2) d = vec3(q.x, 1., q.y);
        else if (face == 3) d = vec3(q.x, -1., -q.y); else if (face == 4) d = vec3(q.x, -q.y, 1.); else d = vec3(-q.x, -q.y, -1.);
        d = normalize(d); float sd = max(dot(d, uSunDir), 0.);
        vec3 c = skyBase(d, sd);
        if (d.y > 0.) c = clouds(c, textureLod(uSky, octa(d), 1.).rgb, d, sd);
        c = mix(c, vec3(.55, .40, .32), smoothstep(-.02, -.35, d.y));
        o = vec4(c, 1.);
      }`,
  });
  for (let i = 0; i < 6; i++) { face.value = i; r.setRenderTarget(env, i); r.render(s, cam); }
  r.setRenderTarget(null);
  U.uEnv.value = env.texture;

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), surf({
    side: THREE.BackSide, unlit: true, depthWrite: false, uniforms: { uSky: { value: map.texture } },
    decl: 'VARY vec3 vD;', fdecl: `uniform sampler2D uSky; ${GRADIENT}`,
    vert: 'vD = P; M = mat4(1.); P = P * 1800. + cameraPosition;',
    frag: `vec3 d = normalize(vD); float sd = max(dot(d, uSunDir), 0.); s.col = skyBase(d, sd);
      float ca = cos(uTime * .0035), sa = sin(uTime * .0035); vec3 dr = vec3(ca * d.x + sa * d.z, d.y, ca * d.z - sa * d.x);   // les nuages dérivent
      if (d.y > 0.) s.col = clouds(s.col, texture(uSky, octa(dr)).rgb, d, sd);
      vec3 eve = s.col * vec3(.5, .27, .42) + vec3(1., .3, .09) * pow(1. - clamp(d.y, 0., 1.), 5.) * (.35 + .5 * pow(sd, 3.)); s.col = mix(s.col, eve, uDusk);
      s.col = mix(s.col, vec3(6., 5.9, 5.4), smoothstep(.9993, .99965, sd)); ink = 0.;`,
  }));
  dome.frustumCulled = false; dome.renderOrder = 4;   // après l'opaque : seuls les pixels encore vides sont calculés
  scene.add(dome);
  void SUN_DIR;
}
