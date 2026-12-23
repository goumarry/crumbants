// ─────────────────────────────────────────────────────────────
// Moteur de rendu : fabrique de matériaux, textures partagées, cartes
// d'ombre (décor et objets mobiles séparés), image finale.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { mulberry } from '../core/math';
import { BUMP, COLOR, LIGHT, NOISE, PROP } from './glsl';

export type Quality = 0 | 1 | 2;
export const gfx = { quality: 1 as Quality };

const SUN_YAW = (-52 * Math.PI) / 180, SUN_PITCH = (44 * Math.PI) / 180;
export const SUN_DIR = new THREE.Vector3(Math.sin(SUN_YAW) * Math.cos(SUN_PITCH), Math.sin(SUN_PITCH), Math.cos(SUN_YAW) * Math.cos(SUN_PITCH));

const shadowTarget = (n: number) => {
  const d = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
  d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
  return new THREE.WebGLRenderTarget(n, n, { depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
};

// uniformes partagés par référence entre tous les matériaux
export const U = {
  uTime: { value: 0 },
  uSunDir: { value: SUN_DIR },
  uSunCol: { value: new THREE.Vector3(1.0, 0.93, 0.8).multiplyScalar(1.4) },
  uLampPos: { value: new THREE.Vector3() }, uLampCol: { value: new THREE.Vector3() },
  uNoise: { value: null as THREE.Data3DTexture | null },
  uEnv: { value: null as THREE.CubeTexture | null },
  uMats: { value: null as THREE.DataTexture | null },
  uShadowA: { value: null as THREE.DepthTexture | null }, uShadowB: { value: null as THREE.DepthTexture | null },
  uShadowMA: { value: new THREE.Matrix4() }, uShadowMB: { value: new THREE.Matrix4() }, uShadowT: { value: new THREE.Vector4() },
  uPlayer: { value: new THREE.Vector3(0, -100, 0) },
  uGround: { value: null as THREE.Texture | null }, uOcc: { value: null as THREE.Texture | null }, uGroundRect: { value: new THREE.Vector4(0, 0, 1, 1) }, // ombre de contact du décor, cases bâties
};

// ───── Matériaux ─────
export interface SurfOpts {
  decl?: string;              // varyings (« out » côté sommet, « in » côté pixel : écrire VARY)
  vert?: string;              // peut modifier P (position), N (normale), M (matrice objet → monde)
  vdecl?: string;
  frag: string;               // remplit s (Surf) ; dispose de W, G (normale géométrique), N ; peut fixer ink et alpha
  fdecl?: string;
  uniforms?: Record<string, THREE.IUniform>;
  side?: THREE.Side; transparent?: boolean; additive?: boolean; depthTest?: boolean; depthWrite?: boolean;
  vlit?: boolean;             // éclairage disponible dans le code des sommets
  unlit?: boolean; defines?: Record<string, string | number>; order?: number; offset?: number;
}
const all = new Set<THREE.ShaderMaterial>();

function vertex(o: SurfOpts, depth: boolean) {
  return /* glsl */`
precision highp float; precision highp int; precision highp sampler3D;
${NOISE}
#define VARY out
${o.vlit && !depth ? LIGHT : 'uniform float uTime;'}
uniform vec3 uPlayer;
${o.decl ?? ''}
${o.vdecl ?? ''}
out vec3 W; out vec3 vN;
void main() {
  vec3 P = position, N = normal; mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
    M = modelMatrix * instanceMatrix;
  #endif
  ${o.vert ?? ''}

  vec4 w = M * vec4(P, 1.); W = w.xyz;
  ${depth ? '' : 'mat3 R = mat3(M); vN = R * (N / vec3(dot(R[0], R[0]), dot(R[1], R[1]), dot(R[2], R[2])));'}
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
}

export function surf(o: SurfOpts): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { ...U, ...o.uniforms },
    defines: { QUALITY: gfx.quality, ...o.defines },
    side: o.side ?? THREE.FrontSide,
    transparent: !!(o.transparent || o.additive), depthTest: o.depthTest ?? true, depthWrite: o.depthWrite ?? !(o.transparent || o.additive),
    vertexShader: vertex(o, false),
    fragmentShader: /* glsl */`
precision highp float; precision highp int;
${NOISE}${COLOR}${LIGHT}${BUMP}${PROP}
#define VARY in
uniform vec3 uPlayer;
${o.decl ?? ''}
${o.fdecl ?? ''}
in vec3 W; in vec3 vN;
layout(location = 0) out vec4 outC;
void main() {
  vec3 G = normalize(vN); if (!gl_FrontFacing) G = -G;
  vec3 N = G; float ink = 1., alpha = 1.;
  Surf s = surf(vec3(.8), .6);
  { ${o.frag}
  }
  vec3 outL = ${o.unlit ? 's.col' : 'lit(s, N, G, W)'};
  outC = vec4(${o.additive ? 'outL' : 'grade(outL)'}, ${o.transparent || o.additive ? 'alpha' : 'ink'});
}`,
  });
  if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = o.offset; }
  if (o.transparent || o.additive) {
    // la couche alpha de l'image (masque du contour) reste celle de l'arrière-plan
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = o.additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  }
  all.add(m);
  return m;
}
// matériau d'ombre assorti (mêmes déformations de sommets)
export function depthOf(o: SurfOpts = { frag: '' }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...U, ...o.uniforms }, side: THREE.DoubleSide, colorWrite: false, defines: { ...o.defines },
    vertexShader: vertex(o, true), fragmentShader: 'precision lowp float; out vec4 c; void main() { c = vec4(1.); }',
  });
}
export function setQuality(q: Quality) {
  gfx.quality = q;
  for (const m of all) { m.defines.QUALITY = q; m.needsUpdate = true; }
}

// matériau commun à tous les modèles du fichier models.bin
export const PROP_OPTS: SurfOpts = {
  decl: 'VARY vec3 vO; VARY vec3 vON; VARY vec4 vC; flat VARY vec4 vM0, vM1; VARY float vAO;',
  vdecl: 'in vec2 mat; uniform sampler2D uMats;',
  vert: `int id = int(mat.x + .5); vAO = mat.y; vO = P; vON = N;
    vC = texelFetch(uMats, ivec2(id, 0), 0); vM0 = texelFetch(uMats, ivec2(id, 1), 0); vM1 = texelFetch(uMats, ivec2(id, 2), 0);`,
  frag: `s.col = vC.rgb; s.rough = vM0.x; s.metal = vM0.y; s.ao = vAO; s.glow = vC.rgb * vC.a * .8;
    N = bump(N, W, prop(s, vec4(vM1.x, vM1.y, vM1.z, 0.), vO, normalize(vON)));`,
  side: THREE.DoubleSide,
};
let _prop: THREE.ShaderMaterial | null = null, _depth: THREE.ShaderMaterial | null = null;
export const propMat = () => (_prop ??= surf(PROP_OPTS));
export const plainDepth = () => (_depth ??= depthOf());

// verre : teinte dans l'épaisseur, reflets, liseré de Fresnel
let _glass: THREE.ShaderMaterial | null = null;
export const glassMat = () => (_glass ??= surf({
  transparent: true, depthWrite: false,
  decl: 'VARY vec4 vC;', vdecl: 'in vec2 mat; uniform sampler2D uMats;', vert: 'vC = texelFetch(uMats, ivec2(int(mat.x + .5), 0), 0);',
  frag: GLASS_FRAG('vC.rgb', 'dot(vC.rgb, vec3(.33)) < .3 ? .82 : .06'), unlit: true,
}));
export function GLASS_FRAG(tint: string, base: string) {
  return `vec3 E = cameraPosition - W; float dist = length(E); vec3 V = E / dist; float nv = clamp(dot(N, V), 0., 1.), fr = pow(1. - nv, 4.);
    float near = 1. - smoothstep(40., 140., dist), k = ${base};
    vec3 R = textureLod(uEnv, reflect(-V, N), .5).rgb; vec3 H = normalize(V + uSunDir);
    float sp = min(ggx(clamp(dot(N, H), 0., 1.), .015), 200.) * .012 * sunShadow(W, G), a = clamp(k + .45 * pow(1. - nv, 2.) * mix(.5, 1., near), 0., 1.);
    vec3 body = ${tint} * ambient(N) * .8;
    float ref = .04 + fr * mix(.45, .9, near);
    alpha = clamp(a + ref + sp, 0., 1.); s.col = fog((body * a + R * ref + uSunCol * sp) / max(alpha, .001), dist);`;
}

// ───── Ombres : chaque maillage qui projette est inscrit dans une des deux listes ─────
interface Caster { mesh: THREE.Mesh; depth: THREE.Material; lit: THREE.Material | THREE.Material[] }
const casters: Record<'static' | 'moving', Caster[]> = { static: [], moving: [] };
export function castShadow(mesh: THREE.Mesh, kind: 'static' | 'moving' = 'static', depth: THREE.Material = plainDepth()) {
  casters[kind].push({ mesh, depth, lit: mesh.material });
  if (kind === 'static') shadowDirty = true;
}
export function uncastShadow(mesh: THREE.Mesh) {
  for (const k of ['static', 'moving'] as const) { const i = casters[k].findIndex(c => c.mesh === mesh); if (i >= 0) casters[k].splice(i, 1); }
}
let shadowDirty = true;
export const markShadows = () => { shadowDirty = true; };

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.08, 2600);
  readonly noInk = { value: 0 };
  private target!: THREE.WebGLRenderTarget;
  private readonly quad: THREE.Mesh; private readonly quadScene = new THREE.Scene(); private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly post: THREE.ShaderMaterial;
  private smA!: THREE.WebGLRenderTarget; private smB!: THREE.WebGLRenderTarget;
  private readonly camA = new THREE.OrthographicCamera(); private readonly camB = new THREE.OrthographicCamera();
  private readonly shadowScene = new THREE.Scene();
  private lastA = -9; private centerA = new THREE.Vector3(1e9, 0, 0); private frame = 0;
  scale = 1;              // résolution relative (adaptée à la machine)
  private freshB = true; // carte neuve : à dessiner avant d'être lue

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    const r = this.renderer;
    r.autoClear = false; r.info.autoReset = false;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;  // les couleurs sortent déjà prêtes des shaders
    this.scene.matrixWorldAutoUpdate = true;
    U.uNoise.value = noiseTexture();
    this.post = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { tC: { value: null }, tD: { value: null }, px: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() }, fade: { value: 0 }, noInk: this.noInk },
      defines: { QUALITY: gfx.quality },
      vertexShader: 'out vec2 uv0; void main() { uv0 = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      // contour « encre » (sauts de profondeur, plis marqués), netteté, vignette
      fragmentShader: /* glsl */`precision highp float; uniform sampler2D tC, tD; uniform vec2 px, nf; uniform float noInk; in vec2 uv0; out vec4 o;
        float iz(vec2 uv) { float z = textureLod(tD, uv, 0.).r; return (z * (nf.x - nf.y) + nf.y) / (nf.x * nf.y); } // 1 / distance : linéaire sur un plan
        void main() {
          vec4 c4 = textureLod(tC, uv0, 0.); vec3 c = c4.rgb;
          vec3 cn = textureLod(tC, uv0 + vec2(0., px.y), 0.).rgb, cs = textureLod(tC, uv0 - vec2(0., px.y), 0.).rgb, ce = textureLod(tC, uv0 + vec2(px.x, 0.), 0.).rgb, cw = textureLod(tC, uv0 - vec2(px.x, 0.), 0.).rgb;
          #if QUALITY > 0
          float i0 = iz(uv0), n = iz(uv0 + vec2(0., px.y)), s = iz(uv0 - vec2(0., px.y)), e = iz(uv0 + vec2(px.x, 0.)), w = iz(uv0 - vec2(px.x, 0.)), d0 = 1. / i0;
          // écart au plan tangent : nul sur toute surface plane, même rasante ; positif sur le bord avant d'un objet
          float dv = max(2. * i0 - n - s, 2. * i0 - e - w) * d0;
          float edge = smoothstep(.018, .06, dv) * .85;
          float a = min(c4.a, min(min(textureLod(tC, uv0 + vec2(0., px.y), 0.).a, textureLod(tC, uv0 - vec2(0., px.y), 0.).a), min(textureLod(tC, uv0 + vec2(px.x, 0.), 0.).a, textureLod(tC, uv0 - vec2(px.x, 0.), 0.).a)));
          edge *= smoothstep(.75, 1., a) * (1. - smoothstep(50., 115., d0)) * (1. - noInk);
          #endif
          vec3 mn = min(c, min(min(cn, cs), min(ce, cw))), mx = max(c, max(max(cn, cs), max(ce, cw)));
          vec3 k = -sqrt(clamp(min(mn, 1. - mx) / max(mx, 1e-3), 0., 1.)) * .09;
          c = clamp((c + (cn + cs + ce + cw) * k) / (1. + 4. * k), 0., 1.);
          #if QUALITY > 0
          c = mix(c, c * vec3(.42, .3, .24), edge);
          #endif
          vec2 q = uv0 - .5; c *= 1. - .2 * smoothstep(.25, .85, dot(q, q) * 2.2);
          o = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255., 1.);
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), this.post);
    this.quad.frustumCulled = false; this.quadScene.add(this.quad);
    this.shadowScene.matrixWorldAutoUpdate = false;
    this.applyQuality();
  }

  applyQuality() {
    const q = gfx.quality;
    this.post.defines.QUALITY = q; this.post.needsUpdate = true;
    this.smA?.dispose(); this.smB?.dispose();
    this.smA = shadowTarget(q === 0 ? 1024 : 2048); this.smB = shadowTarget(q === 0 ? 512 : 1024);
    U.uShadowA.value = this.smA.depthTexture; U.uShadowB.value = this.smB.depthTexture;
    const ra = q === 0 ? 90 : 105, rb = 17;
    for (const [c, r] of [[this.camA, ra], [this.camB, rb]] as const) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = c === this.camA ? 420 : 160; c.updateProjectionMatrix(); }
    U.uShadowT.value.set(1 / this.smA.width, (2 * ra) / this.smA.width, 1 / this.smB.width, (2 * rb) / this.smB.width);
    shadowDirty = this.freshB = true; this.lastA = -9; this.centerA.x = 1e9;
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight, r = this.renderer;
    const max = gfx.quality === 2 ? 1.75 : gfx.quality === 1 ? 1.25 : 1;
    r.setPixelRatio(Math.min(devicePixelRatio, max) * this.scale);
    r.setSize(w, h, false);
    const s = r.getDrawingBufferSize(new THREE.Vector2());
    this.target?.dispose();
    this.target = new THREE.WebGLRenderTarget(s.x, s.y, {
      samples: gfx.quality === 0 ? 2 : 4, depthTexture: new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType), minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    });
    this.post.uniforms.tC.value = this.target.texture; this.post.uniforms.tD.value = this.target.depthTexture; this.post.uniforms.px.value.set(1 / s.x, 1 / s.y);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  private shadowPass(kind: 'static' | 'moving', target: THREE.WebGLRenderTarget, cam: THREE.OrthographicCamera, center: THREE.Vector3, mat: THREE.Matrix4) {
    const r = this.renderer, list = casters[kind];
    cam.position.copy(center).addScaledVector(SUN_DIR, cam.far * 0.5); cam.lookAt(center); cam.updateMatrixWorld();
    mat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const kids = this.shadowScene.children;
    kids.length = 0;
    for (const c of list) {
      let v = c.mesh.visible && (!(c.mesh as THREE.InstancedMesh).isInstancedMesh || (c.mesh as THREE.InstancedMesh).count > 0);
      for (let p = c.mesh.parent; v && p; p = p.parent) v = p.visible;
      if (!v) continue;
      c.lit = c.mesh.material; c.mesh.material = c.depth;
      kids.push(c.mesh);
    }
    r.setRenderTarget(target); r.clear(true, true, false);
    r.render(this.shadowScene, cam);
    for (const c of list) if (c.mesh.material === c.depth) c.mesh.material = c.lit;
    kids.length = 0;
  }

  // focus : point d'intérêt (la joueuse) autour duquel les ombres sont précises
  render(focus: THREE.Vector3, time: number) {
    const r = this.renderer, cam = this.camera;
    r.info.reset(); this.frame++;
    this.scene.updateMatrixWorld();
    // décor : redessiné seulement s'il a changé (au plus 2 fois par seconde) ou si l'on s'éloigne
    const far = Math.hypot(focus.x - this.centerA.x, focus.z - this.centerA.z) > 30;
    if (far || (shadowDirty && time - this.lastA > 0.45)) {
      if (far) this.centerA.set(focus.x, 0, focus.z);
      this.shadowPass('static', this.smA, this.camA, this.centerA, U.uShadowMA.value);
      shadowDirty = false; this.lastA = time;
    }
    if (gfx.quality > 0 || this.frame & 1 || this.freshB) {
      this.freshB = false;
      // calé sur la grille des texels : les bords ne scintillent pas quand on avance
      const t = U.uShadowT.value.w * 8, c = new THREE.Vector3(Math.round(focus.x / t) * t, Math.round(focus.y / t) * t, Math.round(focus.z / t) * t);
      this.shadowPass('moving', this.smB, this.camB, c, U.uShadowMB.value);
    }
    r.setRenderTarget(this.target); r.clear(true, true, false);
    r.render(this.scene, cam);
    r.setRenderTarget(null);
    this.post.uniforms.nf.value.set(cam.near, cam.far);
    r.render(this.quadScene, this.quadCam);
  }
}

// ───── Bruit précalculé : 64³, 4 canaux, avec ses réductions (donc anticrénelé au loin) ─────
function noiseTexture() {
  const S = 64, d = new Uint8Array(S * S * S * 4), rnd = mulberry(20260);
  const grid = (n: number) => { const g = new Float32Array(n * n * n); for (let i = 0; i < g.length; i++) g[i] = rnd(); return g; };
  const value = (n: number, g: Float32Array, out: Float32Array, k: number) => {
    // interpolation par axe : indices et poids précalculés
    const i0 = new Int32Array(S), i1 = new Int32Array(S), w = new Float32Array(S);
    for (let q = 0; q < S; q++) { const p = (q / S) * n, i = Math.floor(p), f = p - i; i0[q] = i % n; i1[q] = (i + 1) % n; w[q] = f * f * (3 - 2 * f); }
    let o = 0;
    for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) {
      const a = (i0[z] * n + i0[y]) * n, b = (i0[z] * n + i1[y]) * n, c = (i1[z] * n + i0[y]) * n, e = (i1[z] * n + i1[y]) * n, wy = w[y], wz = w[z];
      for (let x = 0; x < S; x++) {
        const X = i0[x], X1 = i1[x], t = w[x], u = 1 - t;
        const l = (g[a + X] * u + g[a + X1] * t) * (1 - wy) + (g[b + X] * u + g[b + X1] * t) * wy, h = (g[c + X] * u + g[c + X1] * t) * (1 - wy) + (g[e + X] * u + g[e + X1] * t) * wy;
        out[o++] += k * (l * (1 - wz) + h * wz);
      }
    }
  };
  const R = new Float32Array(S ** 3), G = new Float32Array(S ** 3);
  value(16, grid(16), R, 1);
  value(4, grid(4), G, 0.5); value(8, grid(8), G, 0.28); value(16, grid(16), G, 0.14); value(32, grid(32), G, 0.08);
  // cellules : un point par case (8³), distance au plus proche
  const C = 8, pt = new Float32Array(C ** 3 * 4), step = S / C;
  for (let i = 0; i < C ** 3; i++) { pt[i * 4] = 0.2 + 0.6 * rnd(); pt[i * 4 + 1] = 0.2 + 0.6 * rnd(); pt[i * 4 + 2] = 0.2 + 0.6 * rnd(); pt[i * 4 + 3] = rnd(); }
  let o = 0;
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, o++) {
    const px = x / step, py = y / step, pz = z / step, ix = px | 0, iy = py | 0, iz = pz | 0;
    let best = 9, id = 0;
    for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const q = ((((iz + c + C) % C) * C + ((iy + b + C) % C)) * C + ((ix + a + C) % C)) * 4;
      const dx = ix + a + pt[q] - px, dy = iy + b + pt[q + 1] - py, dz = iz + c + pt[q + 2] - pz, l = dx * dx + dy * dy + dz * dz;
      if (l < best) { best = l; id = pt[q + 3]; }
    }
    d[o * 4] = R[o] * 255; d[o * 4 + 1] = G[o] * 255; d[o * 4 + 2] = Math.min(1, Math.sqrt(best)) * 255; d[o * 4 + 3] = id * 255;
  }
  const t = new THREE.Data3DTexture(d, S, S, S);
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
