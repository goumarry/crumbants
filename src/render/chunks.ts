// Morceaux de gâteau : gros éboulis qui dégringolent et miettes libres qui
// roulent. Formes irrégulières, mie alvéolée, une face encore dorée.
import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import type { GameState } from '../sim/game';
import { tint } from './ants';
import { layerColor } from './effects';
import { surf } from './gfx';
import { Pool, at } from './pool';

const hash = (x: number, y: number, z: number, s: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 53.3) * 43758.5453; return v - Math.floor(v); };
function noise(x: number, y: number, z: number, s: number) { // bruit lissé
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z); let r = 0;
  for (let c = 0; c < 8; c++) { const a = c & 1, b = (c >> 1) & 1, d = c >> 2; r += (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w) * hash(X + a, Y + b, Z + d, s); }
  return r;
}
// pavé très arrondi et bosselé, inscrit dans un cube de côté 1
export function chunkGeo(seed: number, detail: number, box = 4): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3(), P: number[] = [], I: number[] = [], ids = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`; let id = ids.get(key);
    if (id === undefined) {
      const r = (Math.abs(v.x) ** box + Math.abs(v.y) ** box + Math.abs(v.z) ** box) ** (-1 / box) * 0.5 * (0.74 + 0.34 * noise(v.x * 1.7 + 9, v.y * 1.7 + 9, v.z * 1.7 + 9, seed) + 0.2 * noise(v.x * 4 + 20, v.y * 4 + 20, v.z * 4 + 20, seed + 3));
      ids.set(key, (id = P.length / 3)); P.push(v.x * r, v.y * r, v.z * r);
    }
    I.push(id);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setIndex(I); o.computeVertexNormals(); o.computeBoundingSphere();
  return o;
}
// iT : couleur, et part de croûte (la face du haut garde sa dorure)
let _m: THREE.ShaderMaterial | null = null;
export const chunkMat = () => (_m ??= surf({
  decl: 'VARY vec3 vO; flat VARY vec4 vT; flat VARY float vZ;', vdecl: 'in vec4 iT;', vert: 'vO = P; vT = iT; vZ = length(M[0].xyz);',
  frag: `float top = smoothstep(.2, .3, vO.y + .08 * vn(vO * 9.)) * step(.5, vT.a), k = max(vZ, .35); vec3 q = vO * k;
    s.col = vT.rgb; s.rough = .86; s.sss = .22; s.rim = .15; s.ao = .72 + .28 * smoothstep(-.4, .3, G.y);
    #if QUALITY > 0
    float g = vn(q * 13.), f = vn(q * 31.), hole = 1. - smoothstep(.12, .3, cells(q * 4.6).x);
    s.col *= (.84 + .3 * g) * (1. - .42 * hole * (1. - top)); N = bump(N, W, (g * .05 + f * .02 - hole * .07 * (1. - top)) * min(1., k));
    #endif
    s.col = mix(s.col, vec3(.42, .15, .022) * (.8 + .5 * vn(q * 6.)), top); s.rough = mix(s.rough, .4, top);`,
}));

export class ChunksView {
  private readonly big: Pool[]; private readonly small: Pool[]; private readonly M = new THREE.Matrix4(); private readonly R = new THREE.Matrix4(); private readonly ax = new THREE.Vector3();
  constructor(private readonly game: GameState, scene: THREE.Scene) {
    const m = chunkMat(); this.big = [1, 2].map(s => new Pool(scene, chunkGeo(s, 3), m, { far: chunkGeo(s, 1), dist: 22, shadow: 'moving' })); this.small = [5, 6, 7].map(s => new Pool(scene, chunkGeo(s, 2, 2.6), m, { far: chunkGeo(s, 0, 2.6), dist: 9, shadow: 'moving' }));
  }
  update(alpha: number, cam: THREE.Vector3) {
    const g = this.game, a = clamp(alpha, 0, 1), { M, R, ax } = this;
    for (const p of this.big) p.begin(); for (const p of this.small) p.begin();
    for (const K of g.cakes) for (const f of K.falling) {
      // chaque bloc bascule un peu en tombant
      const h = (f.i * 7 + f.k * 13 + f.y0 * 5) % 17, t = Math.min(1.1, Math.max(0, f.y0 - f.y) * 0.28), c = layerColor(K, f.y0);
      M.copy(at(K.cx + f.i - 38.5, f.y + 0.5, K.cz + f.k - 38.5, h * 0.37, 1.12)).multiply(R.makeRotationAxis(ax.set(Math.sin(h), 0, Math.cos(h)), t * (h % 2 ? 1 : -1)));
      this.big[h & 1].add(M, c.r, c.g, c.b, f.crust ? 1 : 0);
    }
    for (const c of g.loose.list) {
      const K = g.cakes[c.cake], th = K.theme, col = tint(c.seed < 0.55 ? th.fill : c.seed < 0.85 ? th.crust : th.accent), y = lerp(c.py, c.y, a), end = clamp((75 - c.t) * 0.7, 0, 1), s = c.r * 2.15 * (0.25 + 0.75 * end) * Math.min(1, 0.4 + c.t * 4);
      M.copy(at(lerp(c.px, c.x, a), y, lerp(c.pz, c.z, a), 0, s)); M.multiply(R.makeRotationAxis(ax.set(c.ax, 0, c.az), lerp(c.proll, c.roll, a))).multiply(R.makeRotationY(c.seed * 6));
      this.small[Math.floor(c.seed * 97) % 3].add(M, col.r, col.g, col.b, c.seed > 0.3 && c.seed < 0.6 ? 1 : 0);
    }
    for (const p of this.big) p.flush(cam); for (const p of this.small) p.flush(cam);
  }
}
