// ─────────────────────────────────────────────────────────────
// Garnitures en relief : rosaces et cerises (forêt-noire), fraises
// (fraisier), macarons (matcha), meringues (citron), myrtilles.
// Chacune tient à une colonne du gâteau : elle disparaît quand la
// colonne est croquée, ou quand la joueuse la gobe au passage.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { CAKE_R, CW, LAYERS, OFF } from '../core/cfg';
import { TAU, mulberry, type V3 } from '../core/math';
import { CAKE_H0, CAKE_HX } from '../sim/cake';
import type { CakeSim } from '../sim/gallery';
import { surf } from './gfx';
import { Pool, lathe, type Ring } from './pool';

type C = [number, number, number];
const mix = (a: C, b: C, t: number): C => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lin = (c: C): C => c.map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as C;
const R = (nu: number, nv: number, pos: Ring['pos'], col: (u: number, v: number) => C): Ring => ({ nu, nv, pos, col: (u, v) => [...lin(col(u, v)), 1] });

const SHAPES: Record<string, (k: number) => Ring[]> = {
  rosette: k => [R(k ? 24 : 72, k ? 6 : 14, (u, v) => { const a = u * TAU, r = 2 * (1 - v) ** 0.75 * (1 + 0.16 * Math.cos(8 * a + v * 7)) + 0.02; return [Math.cos(a) * r, v * 2.4 + 0.25 * Math.sin(Math.PI * v), Math.sin(a) * r]; },
    (u, v) => mix([1, 0.97, 0.92], [0.93, 0.88, 0.82], 0.5 + 0.5 * Math.cos(8 * u * TAU + v * 7)))],
  meringue: k => [R(k ? 12 : 42, k ? 5 : 14, (u, v) => { const a = u * TAU + v * 2.2, r = 1.75 * (1 - v) ** 0.8 * (1 + 0.12 * Math.cos(6 * a)) + 0.01; return [Math.cos(a) * r + v * v * 0.5, v * 2.6, Math.sin(a) * r]; },
    (u, v) => { const t = Math.min(1, Math.max(0, v * 1.3 - 0.3 + (0.5 + 0.5 * Math.cos(6 * (u * TAU + v * 2.2))) * 0.25)), gold: C = [0.86, 0.58, 0.28]; return t < 0.6 ? mix([1, 0.96, 0.86], gold, t / 0.6) : mix(gold, [0.45, 0.24, 0.1], (t - 0.6) / 0.4); })],
  cherry: k => [ball(k, 0.95, 0.85, [0.62, 0.02, 0.08], [0.3, 0, 0.04], 0.25)],
  berry: k => [ball(k, 0.75, 0.7, [0.28, 0.3, 0.62], [0.12, 0.1, 0.22], 0.12)],
  stem: () => [R(6, 6, (u, v) => { const a = u * TAU; return [Math.sin(v * 1.2) * 0.9 + Math.cos(a) * 0.07, v * 1.9, Math.sin(a) * 0.07]; }, (_u, v) => mix([0.35, 0.42, 0.12], [0.42, 0.28, 0.12], v))],
  strawberry: k => [R(k ? 10 : 42, k ? 7 : 30, (u, v) => {
    const a = u * TAU, vb = Math.min(v / 0.9, 1); let r = 1.15 * Math.sin(Math.PI * 0.5 * Math.min(1, vb * 1.25)) ** 0.8 * (1 - 0.25 * Math.max(0, vb - 0.8) * 5) + 0.01, y = vb * 2.6;
    if (v > 0.9) { const c = (v - 0.9) / 0.1; r *= 1 - c; y += 0.12 * Math.sin((c * Math.PI) / 2); }
    r *= 1 + 0.05 * Math.cos(a * 5); return [Math.cos(a) * r, y, Math.sin(a) * r];
  }, (u, v) => { // grains en quinconce, un sommet sur trois
    const i = Math.round(u * 42), j = Math.round(v * 30);
    if (!k && j % 3 === 1 && (i + (j % 2) * 1.5) % 3 === 0 && v > 0.08 && v < 0.85) return [0.95, 0.75, 0.3];
    return v > 0.9 ? [0.92, 0.4, 0.32] : mix([0.82, 0.05, 0.09], [0.95, 0.35, 0.3], Math.max(0, v - 0.75) * 3);
  })],
  sepals: k => [R(k ? 10 : 40, k ? 1 : 3, (u, v) => { const a = u * TAU, s = Math.abs(Math.cos(a * 2.5)) ** 3, r = 0.25 + v * (0.5 + 0.75 * s); return [Math.cos(a) * r, -v * v * 0.35 * s + 0.05 * (1 - v), Math.sin(a) * r]; }, (_u, v) => mix([0.2, 0.5, 0.12], [0.35, 0.65, 0.2], v))],
  // macaron : deux coques bombées, leur collerette et la ganache
  macaron: k => {
    const nu = k ? 14 : 40, ring = (y0: number, y1: number, nv: number, c: C, rad: (a: number, v: number) => number) => R(nu, k ? Math.min(nv, 3) : nv, (u, v) => { const a = u * TAU, r = rad(a, v); return [Math.cos(a) * r, y0 + (y1 - y0) * v, Math.sin(a) * r]; }, () => c);
    return [
      ring(0, 0.35, 2, [0.9, 0.9, 0.88], a => 1.6 + 0.08 * Math.sin(a * 23)), ring(0.35, 0.75, 2, [1, 1, 1], (_a, v) => 1.65 - 0.05 * v), ring(0.75, 1.15, 1, [1, 0.95, 0.85], () => 1.45),
      ring(1.15, 1.5, 2, [0.9, 0.9, 0.88], a => 1.6 + 0.08 * Math.sin(a * 23 + 1)), ring(1.5, 2.3, 8, [1, 1, 1], (_a, v) => 1.65 * Math.sqrt(Math.max(0, 1 - v * v)) + 0.01),
    ];
  },
};
function ball(k: number, rx: number, ry: number, c: C, top: C, dimple: number): Ring {
  return R(k ? 9 : 24, k ? 6 : 14, (u, v) => { const a = u * TAU, p = v * Math.PI, s = Math.sin(p); return [Math.cos(a) * s * rx, -Math.cos(p) * ry - dimple * Math.exp(-((Math.PI - p) ** 2) * 6) + ry, Math.sin(a) * s * rx]; }, (_u, v) => mix(c, top, v ** 6));
}
// rugosité, vernis, translucidité, couleur des éclats
const LOOK: Record<string, [number, number, number, string]> = {
  rosette: [0.55, 0, 0.35, '#ffffff'], meringue: [0.5, 0, 0.4, '#fff2d9'], cherry: [0.15, 1, 0.2, '#990d1a'], berry: [0.5, 0.1, 0.15, '#4d4db3'], stem: [0.6, 0, 0, '#664d1a'],
  strawberry: [0.2, 1, 0.3, '#d91a26'], sepals: [0.6, 0, 0.4, '#4d9933'], macaron: [0.6, 0, 0.15, '#99cc66'],
};
const geos = new Map<string, THREE.BufferGeometry>();
const shape = (n: string, far: number) => { const k = n + far; let g = geos.get(k); if (!g) geos.set(k, (g = lathe(SHAPES[n](far)))); return g; };

interface Kind { pool: Pool; burst: THREE.Color; items: { x: number; y: number; z: number; col: number; r: number; top: number; gone: boolean; m: THREE.Matrix4; c: THREE.Color }[] }

export class Toppings {
  private readonly kinds = new Map<string, Kind>();
  private check = 0;
  constructor(private readonly K: CakeSim, private readonly scene: THREE.Scene, private readonly onEat: (p: V3, c: THREE.Color) => void) {
    const rnd = mulberry(K.index * 977 + 5), W = new THREE.Color(1, 1, 1), up = new THREE.Vector3(0, 1, 0), q = (yaw: number, tilt = 0) => new THREE.Quaternion().setFromAxisAngle(up, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, -1), tilt));
    const put = (n: string, x: number, z: number, rot: THREE.Quaternion, s: number, r: number, lift = 0, c = W, off?: THREE.Vector3) => this.place(n, x, z, rot, s, r, lift, c, off);
    const ring = (n: number, r: number, f: (x: number, z: number, i: number, a: number) => void) => { for (let i = 0; i < n; i++) { const a = (i * TAU) / n; f(Math.cos(a) * r, Math.sin(a) * r, i, a); } }, yaw = () => rnd() * TAU;
    switch (K.index) {
      case 1: ring(16, 31, (x, z) => { if (put('rosette', x, z, q(yaw()), 0.95 + 0.1 * rnd(), 2)) { put('cherry', x, z, q(yaw()), 1, 1, 2.15); put('stem', x, z, q(yaw(), 0.2), 1, 0.3, 3.6); } }); break;
      case 2: {
        const berry = (x: number, z: number, b: THREE.Quaternion, s: number, lift: number) => { put('strawberry', x, z, b, s, 1.2, lift); put('sepals', x, z, b, s, 1.2, lift, W, new THREE.Vector3(0, 2.55 * s, 0).applyQuaternion(b)); };
        ring(20, 30, (x, z, _i, a) => { if (put('rosette', x, z, q(yaw()), 0.75, 1.5)) berry(x, z, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).cross(up).normalize(), -1.1), 1.1 + 0.15 * rnd(), 1.5); });
        for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + 0.3; berry(Math.cos(a) * 3.2, Math.sin(a) * 3.2, q(yaw()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.3)), 1.3, 0); }
        put('rosette', 0, 0, q(0), 1.3, 2);
        break;
      }
      case 3: {
        const [g, c, p] = [[0.55, 0.78, 0.35], [1, 0.9, 0.62], [1, 0.55, 0.65]].map(v => new THREE.Color(...lin(v as C)));
        ring(14, 30.5, (x, z, i) => put('macaron', x, z, q(yaw(), 0.08), 1, 1.7, 0, i % 2 ? c : g)); ring(5, 3.2, (x, z, i) => put('macaron', x, z, q(yaw(), 0.35), 1.05, 1.7, 0, i % 2 ? g : p));
        break;
      }
      case 4: for (let r = 0; r < 35.5; r += 3.3) { const n = Math.max(1, Math.floor((TAU * r) / 3.3)), o = yaw(); for (let i = 0; i < n; i++) { const a = o + (i * TAU) / n; put('meringue', Math.cos(a) * r, Math.sin(a) * r, q(yaw()), 0.85 + 0.3 * rnd(), 1.4); } } break;
      case 5:
        ring(22, 31.5, (x, z) => { for (let b = 0; b < 3; b++) { const a = b * 2.1 + rnd(); put('berry', x + Math.cos(a) * 0.85, z + Math.sin(a) * 0.85, q(yaw()), 0.9 + 0.25 * rnd(), 0.8); } });
        for (let i = 0; i < 40; i++) { const a = yaw(), r = 4 + rnd() * 24; put('berry', Math.cos(a) * r, Math.sin(a) * r, q(yaw()), 0.8 + 0.3 * rnd(), 0.8); }
    }
  }
  private place(n: string, lx: number, lz: number, rot: THREE.Quaternion, s: number, r: number, lift: number, c: THREE.Color, off?: THREE.Vector3): boolean {
    const i = Math.floor(lx + OFF), k = Math.floor(lz + OFF), col = i + k * CW;
    if (i < 0 || k < 0 || i >= CW || k >= CW || CAKE_H0[col] === 0) return false;
    let kd = this.kinds.get(n);
    if (!kd) {
      const L = LOOK[n];
      this.kinds.set(n, (kd = {
        pool: new Pool(this.scene, shape(n, 0), topMat(n), { far: shape(n, 1), dist: 34, shadow: 'static' }), burst: new THREE.Color(L[3]), items: [],
      }));
    }
    const p = new THREE.Vector3(this.K.cx + lx, CAKE_HX[col] - 0.05 + lift, this.K.cz + lz);
    if (off) p.add(off);
    const m = new THREE.Matrix4().compose(p, rot, new THREE.Vector3(s, s, s)); kd.pool.add(m, c.r, c.g, c.b);
    kd.items.push({ x: p.x, y: p.y, z: p.z, col, r: r * s, top: CAKE_HX[col] - 0.05 + lift, gone: this.K.colTop[col] < CAKE_H0[col] - 1, m, c });
    if (kd.items.at(-1)!.gone) kd.pool.remove(kd.items.length - 1);
    return true;
  }
  // nouvelle partie : tout est de nouveau en place
  reset() { for (const k of this.kinds.values()) { k.pool.begin(); for (const i of k.items) { i.gone = false; k.pool.add(i.m, i.c.r, i.c.g, i.c.b); } } this.check = 0; }
  update(dt: number, ant: V3, cam: THREE.Vector3) {
    if (!this.kinds.size) return;
    const full = (this.check -= dt) <= 0, dx = ant.x - this.K.cx, dz = ant.z - this.K.cz, near = dx * dx + dz * dz < (CAKE_R + 2) ** 2 && ant.y > LAYERS - 3;
    if (full) this.check = 0.3;
    if (!full && !near) return;
    for (const k of this.kinds.values()) {
      k.items.forEach((it, i) => {
        if (it.gone) return;
        if (full && this.K.colTop[it.col] < CAKE_H0[it.col] - 1) it.gone = true;
        else if (near && (ant.x - it.x) ** 2 + (ant.z - it.z) ** 2 < (it.r + 0.25) ** 2 && ant.y > it.top - 1 && ant.y < it.top + 4) { it.gone = true; this.onEat({ x: it.x, y: it.y + 0.8, z: it.z }, k.burst); }
        if (it.gone) k.pool.remove(i);
      });
      if (full) k.pool.flush(cam);
    }
  }
}
const topMat = (n: string) => surf({
  cut: true,
  uniforms: { look: { value: new THREE.Vector3(...(LOOK[n].slice(0, 3) as [number, number, number])) } }, fdecl: 'uniform vec3 look;', side: THREE.DoubleSide,
  decl: 'VARY vec3 vCol; VARY vec3 vO;', vdecl: 'in vec4 col; in vec4 iT;', vert: 'vCol = col.rgb * iT.rgb; vO = P;',
  frag: `s.col = vCol; s.rough = look.x; s.coat = look.y; s.sss = look.z; s.rim = .25; s.ao = mix(.55, 1., smoothstep(0., .7, vO.y));
    #if QUALITY > 0
    float g = vn(vO * 7.); s.col *= .94 + .1 * g; s.rough += (g - .5) * .1; N = bump(N, W, g * .03 * (1. - look.y));
    #endif`,
});
