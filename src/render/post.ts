// ─────────────────────────────────────────────────────────────
// Finition de l'image : contour d'encre, netteté, flou d'arrière-plan
// (l'effet « macro » : on est minuscule, le lointain est doux), halo
// des parties brillantes, teinte chaude. Le flou et le halo sont calculés
// au quart de la définition ; en qualité rapide, ils n'existent pas.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';

const VS = 'out vec2 uv0; void main() { uv0 = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const HEAD = 'precision highp float; in vec2 uv0; out vec4 o; uniform vec2 px;\n';
// flou voulu à cette distance : rien autour de la fourmi, tout au fond du jardin
const COC = 'uniform highp sampler2D tD; uniform vec4 nf; float dist(vec2 uv) { float z = textureLod(tD, uv, 0.).r; return nf.x * nf.y / (nf.y - z * (nf.y - nf.x)); } float coc(float d) { return smoothstep(nf.z, nf.w, d); }\n';
type Uni = Record<string, THREE.IUniform>;
const rt = (w: number, h: number) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });

export class Post {
  readonly noInk = { value: 0 };
  glow = 0;                                    // force du halo : à peine en plein jour, franc le soir et sous terre
  private readonly scene = new THREE.Scene(); private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
  private readonly nf = { value: new THREE.Vector4() }; private readonly tC: THREE.IUniform = { value: null }; private readonly tD: THREE.IUniform = { value: null }; private readonly px = { value: new THREE.Vector2() };
  private readonly farM: THREE.ShaderMaterial; private readonly discM: THREE.ShaderMaterial; private readonly brightM: THREE.ShaderMaterial; private readonly downM: THREE.ShaderMaterial; private readonly upM: THREE.ShaderMaterial; private readonly last: THREE.ShaderMaterial;
  private far: THREE.WebGLRenderTarget[] = []; private halo: THREE.WebGLRenderTarget[] = []; private quality = 0;

  constructor(dusk: THREE.IUniform) {
    const mat = (fs: string, uniforms: Uni, add = false) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms, vertexShader: VS, fragmentShader: HEAD + fs, ...(add ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true } : {}) });
    const src = (): Uni => ({ tS: { value: null }, px: { value: new THREE.Vector2() } });
    // le lointain seul, chaque pixel pesant selon son flou : la fourmi ne bave pas sur le décor
    this.farM = mat(COC + `uniform sampler2D tC; void main() { vec4 s = vec4(0.); for (int i = 0; i < 4; i++) { vec2 q = uv0 + vec2(i & 1, i >> 1) * 2. * px - px; float k = coc(dist(q)); s += vec4(textureLod(tC, q, 0.).rgb * k, k); } o = s * .25; }`, { tC: this.tC, tD: this.tD, nf: this.nf, px: this.px });
    this.discM = mat(`uniform sampler2D tS; uniform float r; void main() { vec4 s = textureLod(tS, uv0, 0.); for (int i = 1; i < 14; i++) { float a = float(i) * 2.39996; s += textureLod(tS, uv0 + vec2(cos(a), sin(a)) * sqrt(float(i) / 13.) * r * px, 0.); } o = s / 14.; }`, { ...src(), r: { value: 1 } });
    // halo : ce qui brille vraiment (reflets, or, lanternes), pas la nappe blanche
    this.brightM = mat(`uniform sampler2D tC; void main() { vec3 s = vec3(0.); float w = 0.; for (int i = 0; i < 4; i++) { vec3 c = textureLod(tC, uv0 + vec2(i & 1, i >> 1) * 2. * px - px, 0.).rgb; float m = max(c.r, max(c.g, c.b)), sat = (m - min(c.r, min(c.g, c.b))) / max(m, .01), k = smoothstep(.8, 1., m) * (.28 + .72 * sat); s += c * k; w += 1.; } o = vec4(s / w, 1.); }`, { tC: this.tC, px: this.px });
    this.downM = mat(`uniform sampler2D tS; void main() { vec3 s = textureLod(tS, uv0, 0.).rgb * 4.; for (int i = 0; i < 4; i++) s += textureLod(tS, uv0 + (vec2(i & 1, i >> 1) * 2. - 1.) * px, 0.).rgb; o = vec4(s * .125, 1.); }`, src());
    this.upM = mat(`uniform sampler2D tS; void main() { vec3 s = vec3(0.); for (int i = 0; i < 4; i++) { s += textureLod(tS, uv0 + (vec2(i & 1, i >> 1) * 2. - 1.) * px * .5, 0.).rgb * 2.; float a = float(i) * 1.5708; s += textureLod(tS, uv0 + vec2(cos(a), sin(a)) * px, 0.).rgb; } o = vec4(s / 12., 1.); }`, src(), true);
    this.last = mat(COC + /* glsl */`uniform sampler2D tC, tF, tG; uniform float noInk, glow, uDusk;
      float iz(vec2 uv) { return 1. / dist(uv); } // 1 / distance : linéaire sur un plan
      void main() {
        vec4 c4 = textureLod(tC, uv0, 0.), n4 = textureLod(tC, uv0 + vec2(0., px.y), 0.), s4 = textureLod(tC, uv0 - vec2(0., px.y), 0.), e4 = textureLod(tC, uv0 + vec2(px.x, 0.), 0.), w4 = textureLod(tC, uv0 - vec2(px.x, 0.), 0.);
        vec3 c = c4.rgb, cn = n4.rgb, cs = s4.rgb, ce = e4.rgb, cw = w4.rgb;
        // netteté
        vec3 mn = min(c, min(min(cn, cs), min(ce, cw))), mx = max(c, max(max(cn, cs), max(ce, cw)));
        vec3 k = -sqrt(clamp(min(mn, 1. - mx) / max(mx, 1e-3), 0., 1.)) * .09;
        c = clamp((c + (cn + cs + ce + cw) * k) / (1. + 4. * k), 0., 1.);
        #if QUALITY > 0
        float i0 = iz(uv0), n = iz(uv0 + vec2(0., px.y)), s = iz(uv0 - vec2(0., px.y)), e = iz(uv0 + vec2(px.x, 0.)), w = iz(uv0 - vec2(px.x, 0.)), d0 = 1. / i0;
        // contour : écart au plan tangent, nul sur toute surface plane, même rasante ; positif sur le bord avant d'un objet
        float dv = max(2. * i0 - n - s, 2. * i0 - e - w) * d0, edge = smoothstep(.018, .06, dv) * .85;
        float a = min(c4.a, min(min(n4.a, s4.a), min(e4.a, w4.a)));
        edge *= smoothstep(.75, 1., a) * (1. - smoothstep(50., 115., d0)) * (1. - noInk);
        c = mix(c, c * vec3(.42, .3, .24), edge);
        vec4 f = textureLod(tF, uv0, 0.); c = mix(c, f.rgb / max(f.a, .01), coc(d0) * smoothstep(.02, .15, f.a));
        vec3 g = textureLod(tG, uv0, 0.).rgb * glow; c = 1. - (1. - c) * (1. - min(g, .9));
        #endif
        // lumières dorées, ombres un rien bleutées
        float l = dot(c, vec3(.2126, .7152, .0722)); c *= mix(vec3(.965, .985, 1.045), vec3(1.02, 1.003, .965), smoothstep(.08, .8, l)); c = mix(vec3(l), c, 1.07);
        vec2 q = uv0 - .5; c *= 1. - (.2 + .1 * uDusk) * smoothstep(.25, .85, dot(q, q) * 2.2);
        o = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255., 1.);
      }`, { tC: this.tC, tD: this.tD, nf: this.nf, px: this.px, tF: { value: null }, tG: { value: null }, noInk: this.noInk, glow: { value: 0 }, uDusk: dusk });
    this.last.defines = { QUALITY: 0 };
    this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  // nouvelle définition ou nouvelle qualité
  resize(w: number, h: number, quality: number, color: THREE.Texture, depth: THREE.Texture) {
    for (const t of [...this.far, ...this.halo]) t.dispose(); this.far = []; this.halo = [];
    this.tC.value = color; this.tD.value = depth; this.px.value.set(1 / w, 1 / h);
    if (quality !== this.quality) { this.quality = quality; this.last.defines.QUALITY = quality; this.last.needsUpdate = true; }
    if (!quality) return;
    this.far = [rt(w / 4, h / 4), rt(w / 4, h / 4)]; this.halo = [4, 8, 16, 32].map(k => rt(w / k, h / k));
    this.last.uniforms.tF.value = this.far[0].texture; this.last.uniforms.tG.value = this.halo[0].texture;
  }
  // tous les programmes, pour les préparer pendant le chargement
  warm(r: THREE.WebGLRenderer) { for (const m of [this.farM, this.discM, this.brightM, this.downM, this.upM, this.last]) { this.quad.material = m; r.compile(this.scene, this.cam); } }
  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, from?: THREE.WebGLRenderTarget, radius = 0) {
    if (from) { m.uniforms.tS.value = from.texture; (m.uniforms.px.value as THREE.Vector2).set(1 / from.width, 1 / from.height); if (radius) m.uniforms.r.value = radius; }
    this.quad.material = m; r.setRenderTarget(to); r.render(this.scene, this.cam);
  }
  // focus : distance de la caméra à la fourmi
  render(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, focus: number) {
    const z = 45 + 1.6 * focus; this.nf.value.set(cam.near, cam.far, z, z + 190);
    if (this.quality) {
      const [A, B] = this.far, H = this.halo, k = A.height / 180;
      this.pass(r, this.farM, A); this.pass(r, this.discM, B, A, 2.6 * k); this.pass(r, this.discM, A, B, 1.1 * k);
      this.pass(r, this.brightM, H[0]); for (let i = 1; i < 4; i++) this.pass(r, this.downM, H[i], H[i - 1]);
      for (let i = 3; i > 0; i--) this.pass(r, this.upM, H[i - 1], H[i]);
      this.last.uniforms.glow.value = this.glow;
    }
    this.pass(r, this.last, null);
  }
}
