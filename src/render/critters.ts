// ─────────────────────────────────────────────────────────────
// Le bourdon et la coccinelle dorée : formes, fourrure et ailes.
// Trois matières dans une seule : carapace, poils, œil. La fourrure
// est un maillage à part, affiché de près seulement.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { TAU, clamp, mulberry, smoothstep } from '../core/math';
import { gfx, surf } from './gfx';

type V = THREE.Vector3; type Paint = string | ((p: V) => THREE.Color);
const SHELL = 0, FUR = 0.5, EYE = 1, v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = (a: THREE.Color, b: THREE.Color, k: number) => a.clone().lerp(b, clamp(k, 0, 1));

class Shape {
  private readonly P: number[] = []; private readonly N: number[] = []; private readonly C: number[] = []; private readonly I: number[] = [];
  private vert(p: V, n: V, c: THREE.Color, type: number) { this.P.push(p.x, p.y, p.z); this.N.push(n.x * 127, n.y * 127, n.z * 127, 0); for (const v of [c.r, c.g, c.b]) this.C.push(255 * Math.sqrt(clamp(v, 0, 1))); this.C.push(255 * type); return this.P.length / 3 - 1; }
  add(g: THREE.BufferGeometry, paint: Paint, type: number, m = new THREE.Matrix4()) {
    const { position: p, normal: n } = g.attributes, nm = new THREE.Matrix3().getNormalMatrix(m), base = this.P.length / 3, flat = typeof paint === 'string' ? new THREE.Color(paint) : null;
    for (let i = 0; i < p.count; i++) { const q = v3(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m); this.vert(q, v3(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(nm).normalize(), flat ?? (paint as (p: V) => THREE.Color)(q), type); }
    for (let i = 0; i < (g.index?.count ?? p.count); i++) this.I.push(base + (g.index ? g.index.getX(i) : i));
    return this;
  }
  ball(c: [number, number, number], r: [number, number, number], paint: Paint, type = SHELL, seg = 24, rx = 0, rz = 0) { return this.add(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), paint, type, new THREE.Matrix4().compose(v3(...c), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), v3(...r))); }
  tube(pts: [number, number, number][], r: number, paint: Paint, seg = 10, type = SHELL) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => v3(...p))), seg, r, 6), paint, type); }
  graft(o: Shape, m: THREE.Matrix4) {
    const base = this.P.length / 3, nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < o.P.length / 3; i++) { const p = v3(o.P[i * 3], o.P[i * 3 + 1], o.P[i * 3 + 2]).applyMatrix4(m), n = v3(o.N[i * 4], o.N[i * 4 + 1], o.N[i * 4 + 2]).applyMatrix3(nm).normalize(); this.P.push(p.x, p.y, p.z); this.N.push(n.x * 127, n.y * 127, n.z * 127, 0); }
    this.C.push(...o.C); for (const i of o.I) this.I.push(base + i); return this;
  }
  // pastille épousant une surface donnée par f(u, v)
  spot(f: (u: number, v: number) => V, u: number, v: number, r: number, color: string, vMin: number) {
    const c = new THREE.Color(color), n = 20, o = f(u, v), nor = (p: V) => p.clone().normalize(), id = this.vert(o, nor(o), c, SHELL), ring: number[] = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, p = f(u + Math.cos(a) * r, Math.max(vMin, v + (Math.sin(a) * r) / Math.max(0.35, Math.sin(u)))); ring.push(this.vert(p, nor(p), c, SHELL)); }
    ring.forEach((q, i) => { this.I.push(id, q, ring[(i + 1) % n]); });
  }
  // touffes : de fines pointes plantées sur un ellipsoïde, couchées vers l'arrière
  fur(c: [number, number, number], r: [number, number, number], n: number, len: number, paint: (p: V) => THREE.Color, rnd: () => number, keep: (p: V) => boolean = () => true) {
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, s = Math.sqrt(1 - y * y), d = v3(Math.cos(a) * s, y, Math.sin(a) * s), p = v3(c[0] + d.x * r[0], c[1] + d.y * r[1], c[2] + d.z * r[2]); if (!keep(p)) continue;
      const nn = v3(d.x / r[0], d.y / r[1], d.z / r[2]).normalize(), dir = nn.clone().add(v3((rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7 - 0.12, (rnd() - 0.5) * 0.7 - 0.45)).normalize(), l = len * (0.6 + 0.8 * rnd());
      const x = v3(0.3, 0.2, 0.93).cross(dir).normalize(), z = dir.clone().cross(x), col = paint(p), root = col.clone().multiplyScalar(0.62), tip = mix(col, new THREE.Color('#ffffff'), 0.1), w = len * 0.17, b: number[] = [];
      p.addScaledVector(nn, -0.015); for (let k = 0; k < 3; k++) { const q = (k / 3) * TAU; b.push(this.vert(p.clone().addScaledVector(x, Math.cos(q) * w).addScaledVector(z, Math.sin(q) * w), nn, root, FUR)); }
      const t = this.vert(p.clone().addScaledVector(dir, l), nn, tip, FUR); for (let k = 0; k < 3; k++) this.I.push(b[k], b[(k + 1) % 3], t);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), n = this.P.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.N), 4, true)); g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(this.C), 4, true));
    g.setIndex(n < 65536 ? new THREE.Uint16BufferAttribute(this.I, 1) : new THREE.Uint32BufferAttribute(this.I, 1)); g.computeBoundingSphere(); return g;
  }
}

let _mat: THREE.ShaderMaterial | null = null, _wing: THREE.ShaderMaterial | null = null;
export const critterMat = () => (_mat ??= surf({
  cut: true, side: THREE.DoubleSide, decl: 'VARY vec4 vT; VARY vec3 vO;', vdecl: 'in vec4 tint;', vert: 'vT = tint; vO = P;',
  frag: `s.col = vT.rgb * vT.rgb;
    if (vT.a < .25) { s.rough = .46; s.coat = .07; s.rim = .25; s.spec = .38; s.sss = .1; }
    else if (vT.a < .75) { float f = vn(vO * vec3(34., 34., 16.)); s.col *= .74 + .46 * f; s.rough = .95; s.rim = .55; s.sss = .28; N = normalize(N + (f - .5) * .5 * vec3(vn(vO * 21.) - .5, .4, vn(vO * 27. + 5.) - .5)); ink *= .35; }
    else { s.rough = .12; s.coat = .45; s.spec = .9; s.rim = .1; }`,
}));
// ailes : une membrane irisée tendue entre ses nervures
export const wingMat = () => (_wing ??= surf({
  transparent: true, side: THREE.DoubleSide, decl: 'VARY vec2 vU;', vert: 'vU = uv;',
  frag: `vec2 u = vU; float c = u.x * 2. - 1., e = min(1. - abs(c), min(u.y * 3., (1. - u.y) * 2.)), px = max(fwidth(u.x) * 3., .02);
    float fan = abs(fract((c * .5 + .5) * 4. + .18 * sin(u.y * 7.)) - .5) * .25, arc = min(abs(u.y - .42 - .10 * c * c), abs(u.y - .72 + .16 * c * c)) * .8;
    float v = max(1. - smoothstep(.006, .012 + px * .5, fan), 1. - smoothstep(.008, .014 + px * .5, arc)), rim = 1. - smoothstep(.03, .09, e);
    float nv = abs(dot(N, normalize(cameraPosition - W))); vec3 iri = .5 + .5 * cos(6.283 * (nv * .9 + u.y * .55 + vec3(0., .33, .67)));
    s.col = mix(mix(vec3(.86, .95, 1.), iri, .32), vec3(.36, .26, .20), max(v * .7, rim * .8)); s.coat = .8; s.rough = .18; alpha = mix(.34, .82, max(v * .8, rim));`,
}));
// attache à l'origine, étendue vers −z
export function wingGeo(len: number, w: number) {
  const g = new THREE.PlaneGeometry(1, 1, 6, 12), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const t = uv.getY(i), c = uv.getX(i) * 2 - 1, h = w * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t * 0.965 + 0.02, 0, 1), 0.72)), 0.75); p.setXYZ(i, c * h + 0.12 * w * Math.sin(t * 3), 0.06 * len * Math.sin(t * Math.PI) * (1 - 0.6 * c * c), -t * len); }
  g.computeVertexNormals(); return g;
}

// ───── Le bourdon ───── nez vers +z, pattes jusqu'à y = −1,03
export function beeModel() {
  const Q = gfx.quality, rnd = mulberry(7), G = new THREE.Color('#ffb511'), K = new THREE.Color('#1d120d'), W = new THREE.Color('#fff2d8'), O = new THREE.Color('#ff8a0a'), k = (z: number, a: number) => smoothstep(a - 0.03, a + 0.03, z);
  const wave = (p: V) => p.z + 0.035 * Math.sin(p.x * 9) + 0.05 * p.y;
  // abdomen : bout blanc, noir, or, noir, or ; thorax doré barré de noir
  const belly = (p: V) => { const z = wave(p); return mix(mix(mix(mix(W, K, k(z, -0.98)), G, k(z, -0.74)), K, k(z, -0.46)), mix(G, O, 0.25), k(z, -0.2)); };
  const chest = (p: V) => mix(mix(G, O, 0.12), K, (1 - smoothstep(0.1, 0.16, Math.abs(p.z - 0.33))) * smoothstep(0.1, 0.3, p.y));
  const face = (p: V) => mix(K, G, smoothstep(0.17, 0.27, p.y) * smoothstep(0.98, 0.86, p.z));
  const AB: [number, number, number] = [0, -0.06, -0.52], AR: [number, number, number] = [0.61, 0.57, 0.72], TH: [number, number, number] = [0, 0.05, 0.31], TR: [number, number, number] = [0.5, 0.47, 0.44], HE: [number, number, number] = [0, 0.01, 0.8], HR: [number, number, number] = [0.37, 0.35, 0.32], seg = [20, 28, 36][Q];
  const b = new Shape().ball(AB, AR, belly, FUR, seg + 8).ball(TH, TR, chest, FUR, seg).ball(HE, HR, face, FUR, seg);
  b.add(new THREE.ConeGeometry(0.05, 0.2, 10), '#1d120d', SHELL, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, -0.1, -1.29));
  for (const s of [-1, 1]) {
    // de grands yeux : iris ambré, pupille, deux reflets
    b.ball([s * 0.215, 0.045, 0.985], [0.15, 0.19, 0.13], '#fffaf0', EYE, 22).ball([s * 0.2, 0.05, 1.045], [0.108, 0.145, 0.085], '#5a2a08', EYE, 18).ball([s * 0.196, 0.055, 1.085], [0.075, 0.108, 0.055], '#0a0504', EYE, 16);
    b.ball([s * 0.196 + 0.034, 0.11, 1.127], [0.03, 0.036, 0.016], '#ffffff', EYE, 10).ball([s * 0.196 - 0.028, 0.008, 1.128], [0.015, 0.017, 0.01], '#ffffff', EYE, 8);
    b.ball([s * 0.27, -0.15, 1.02], [0.062, 0.04, 0.03], '#ff7a6b', SHELL, 12); // joues
    b.tube([[s * 0.1, 0.3, 0.92], [s * 0.15, 0.5, 1.0], [s * 0.25, 0.62, 1.12], [s * 0.33, 0.62, 1.24]], 0.02, '#1d120d', 12).ball([s * 0.34, 0.62, 1.26], [0.052, 0.052, 0.052], '#ffb511', SHELL, 12);
    // pattes coudées, bottes poilues, corbeilles à pollen derrière
    for (const [z, out, zz] of [[0.52, 0.2, 0.2], [0.24, 0.32, 0], [-0.02, 0.26, -0.24]]) b.tube([[s * 0.24, -0.28, z], [s * (0.36 + out * 0.6), -0.42, z + zz * 0.5], [s * (0.34 + out * 0.7), -0.78, z + zz * 0.8], [s * (0.4 + out), -1.0, z + zz * 1.25]], 0.042, '#241610', 12).ball([s * (0.4 + out), -1.0, z + zz * 1.25], [0.055, 0.035, 0.075], '#1d120d', SHELL, 10);
    b.ball([s * 0.55, -0.68, -0.23], [0.1, 0.15, 0.11], '#ff9d1c', FUR, 14);
  }
  b.add(new THREE.TorusGeometry(0.075, 0.013, 6, 14, Math.PI), '#ff9f7a', SHELL, new THREE.Matrix4().makeRotationZ(Math.PI).setPosition(0, -0.12, 1.112)); // sourire
  // lunettes d'aviateur relevées sur le front
  const strap = new THREE.Matrix4().makeRotationX(-0.5).setPosition(0, 0.13, 0.78); b.add(new THREE.TorusGeometry(0.375, 0.028, 6, 34).rotateX(Math.PI / 2), '#7a3f1c', SHELL, strap);
  for (const s of [-1, 1]) { const m = new THREE.Matrix4().compose(v3(s * 0.12, 0.315, 1.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.75, s * 0.28, 0)), v3(1, 1, 1)); b.add(new THREE.TorusGeometry(0.098, 0.026, 8, 22), '#d99a2b', SHELL, m).add(new THREE.SphereGeometry(0.094, 16, 6, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.3), '#8fdcf2', EYE, m); }
  // l'enseigne lumineuse : socle, caisson arrondi, damier
  b.ball([0, 0.53, 0.13], [0.24, 0.05, 0.14], '#2a1a10', SHELL, 16).add(new THREE.CapsuleGeometry(0.12, 0.34, 6, 16).rotateZ(Math.PI / 2), '#ffdf52', EYE, new THREE.Matrix4().makeScale(1, 1, 0.72).setPosition(0, 0.67, 0.13));
  for (let i = 0; i < 8; i++) for (const r of [0, 1]) for (const f of [-1, 1]) if ((i + r) & 1) b.add(new THREE.BoxGeometry(0.052, 0.05, 0.012), '#1d120d', SHELL, new THREE.Matrix4().setPosition(-0.182 + i * 0.052, 0.645 + r * 0.05, 0.13 + f * 0.088));
  const n = [0, 1, 1.7][Q], fur = new Shape(), eyes = (p: V) => p.z < 0.98 && !(p.y > 0.2 && p.z > 0.8);
  if (n) fur.fur(AB, AR, 1100 * n, 0.1, belly, rnd, p => p.z < -0.12).fur(TH, TR, 950 * n, 0.14, chest, rnd, p => p.z > -0.05 && p.z < 0.66 && !(p.y > 0.46 && Math.abs(p.x) < 0.2)).fur(HE, HR, 260 * n, 0.08, face, rnd, eyes);
  return { body: b.build(), fur: n ? fur.build() : null };
}

// ───── La coccinelle dorée ───── en vol : élytres ouverts, ailes déployées
export function ladyModel() {
  const Q = gfx.quality, seg = [14, 20, 26][Q], b = new Shape(), ink = '#1c0f08', gold = (p: V) => mix(new THREE.Color('#e04a00'), new THREE.Color('#ffa408'), smoothstep(-0.05, 0.4, p.y));
  b.ball([0, 0.1, -0.04], [0.33, 0.17, 0.44], ink, SHELL, seg).ball([0, 0.17, -0.1], [0.27, 0.16, 0.36], '#5a2a0c', SHELL, seg); // ventre et dos
  // corselet noir aux deux taches claires, tête ronde
  b.ball([0, 0.2, 0.37], [0.29, 0.2, 0.17], ink, SHELL, seg).ball([0, 0.16, 0.55], [0.2, 0.17, 0.15], ink, SHELL, seg);
  for (const s of [-1, 1]) {
    b.ball([s * 0.17, 0.315, 0.37], [0.07, 0.05, 0.07], '#ffcf6a', SHELL, 14);
    b.ball([s * 0.115, 0.2, 0.655], [0.072, 0.088, 0.055], '#fffaf0', EYE, 16).ball([s * 0.108, 0.202, 0.694], [0.044, 0.058, 0.026], '#0a0504', EYE, 14).ball([s * 0.108 + 0.018, 0.228, 0.716], [0.015, 0.017, 0.008], '#ffffff', EYE, 8);
    b.tube([[s * 0.06, 0.3, 0.6], [s * 0.1, 0.42, 0.67], [s * 0.18, 0.46, 0.76]], 0.012, ink, 8).ball([s * 0.185, 0.462, 0.77], [0.03, 0.03, 0.03], '#ffc21f', SHELL, 10);
    for (const [z, q] of [[0.24, 0.1], [0.02, 0], [-0.22, -0.1]]) b.tube([[s * 0.24, 0.02, z], [s * 0.4, -0.04, z + q], [s * 0.42, -0.18, z + q * 1.6]], 0.022, ink, 8);
    // élytre : un quart d'ellipsoïde, charnière près du corselet
    const f = (u: number, v: number, k = 1) => v3(s * Math.sin(u) * Math.sin(v) * 0.42 * k, Math.sin(u) * Math.cos(v) * 0.38 * k, Math.cos(u) * 0.5 * k), nu = seg, nv = Math.round(seg * 0.6), shell = new THREE.PlaneGeometry(1, 1, nv, nu), P = shell.attributes.position, N = shell.attributes.normal, uv = shell.attributes.uv;
    for (let i = 0; i < P.count; i++) { const p = f(0.12 + uv.getY(i) * (Math.PI - 0.12), uv.getX(i) * 1.62), n = v3(p.x / 0.176, p.y / 0.144, p.z / 0.25).normalize(); P.setXYZ(i, p.x, p.y, p.z); N.setXYZ(i, n.x, n.y, n.z); }
    const half = new Shape().add(shell, gold, SHELL); for (const [u, v, r] of [[0.95, 0.62, 0.2], [1.55, 1.12, 0.21], [1.72, 0.42, 0.19], [2.35, 0.95, 0.19]]) half.spot((a, c) => f(a, c, 1.012), u, v, r, ink, 0.03);
    b.graft(half, new THREE.Matrix4().compose(v3(s * 0.05, 0.12, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, s * -0.42, s * -0.34, 'YXZ')), v3(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.42)).premultiply(new THREE.Matrix4().makeTranslation(0, 0, 0.36)));
  }
  b.add(new THREE.TorusGeometry(0.045, 0.009, 6, 12, Math.PI), '#ffb08a', SHELL, new THREE.Matrix4().makeRotationZ(Math.PI).setPosition(0, 0.105, 0.7));
  return b.build();
}
