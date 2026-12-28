// ─────────────────────────────────────────────────────────────
// La vie autour de la nappe : marguerites, coquelicots, bleuets et
// pissenlits qui se balancent, champignons, galets, papillons. Tout est
// instancié et animé dans la carte graphique.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { BLANKET, CLEAR_CZ, CLEAR_R, NEST, NEST_KEEP_R } from '../core/cfg';
import { TAU, mulberry, type V3 } from '../core/math';
import { bareAt, edgeDist, grassHeightAt, inClearing } from '../sim/terrain';
import { gfx, propMat, surf } from './gfx';
import { Builder, defMat } from './models';
import { Pool, at } from './pool';
import { propHeight } from './props';

type RGB = [number, number, number];
// fleur haute de 1 : tige, feuilles, corolle ; col.a = 1 si la partie prend la teinte de la fleur
class Plant {
  P: number[] = []; C: number[] = []; I: number[] = [];
  v(x: number, y: number, z: number, c: RGB, a = 0) { this.P.push(x, y, z); this.C.push(...c, a); return this.P.length / 3 - 1; }
  tube(pts: V3[], r0: number, r1: number, n: number, c: RGB) { let p = -1; pts.forEach((q, i) => { const r = r0 + ((r1 - r0) * i) / (pts.length - 1), b = this.P.length / 3; for (let k = 0; k < n; k++) { const a = (k * TAU) / n; this.v(q.x + Math.cos(a) * r, q.y, q.z + Math.sin(a) * r, c); } if (p >= 0) for (let k = 0; k < n; k++) { const m = (k + 1) % n; this.I.push(p + k, b + k, b + m, p + k, b + m, p + m); } p = b; }); }
  // pétale ou feuille : ruban courbé de la base vers la pointe
  blade(o: V3, yaw: number, len: number, wid: number, el0: number, el1: number, n: number, c0: RGB, c1: RGB, a: number, round = 0.5) {
    let x = 0, y = 0, p = -1; const s = Math.sin(yaw), c = Math.cos(yaw);
    for (let i = 0; i <= n; i++) { const t = i / n, w = wid * Math.sin(Math.PI * Math.min(1, 0.12 + t * (1 - 0.12)) ** round) + 0.0015, col = c0.map((q, k) => q + (c1[k] - q) * t) as RGB, l = this.v(o.x + s * x + c * w, o.y + y, o.z + c * x - s * w, col, a), m = this.v(o.x + s * x, o.y + y - w * 0.22, o.z + c * x, col, a); this.v(o.x + s * x - c * w, o.y + y, o.z + c * x + s * w, col, a); if (p >= 0) for (const e of [0, 1]) this.I.push(p + e, l + e, p + e + 1, p + e + 1, l + e, l + e + 1); p = l; void m; const e = el0 + (el1 - el0) * t; x += (len / n) * Math.cos(e); y += (len / n) * Math.sin(e); }
  }
  dome(o: V3, r: number, h: number, nu: number, nv: number, c0: RGB, c1: RGB, a = 0, full = false) { let p = -1; for (let j = 0; j <= nv; j++) { const e = full ? -Math.PI / 2 + (Math.PI * j) / nv : (Math.PI / 2) * (j / nv), b = this.P.length / 3, t = j / nv; for (let k = 0; k < nu; k++) { const q = (k * TAU) / nu; this.v(o.x + Math.cos(q) * Math.cos(e) * r, o.y + Math.sin(e) * h, o.z + Math.sin(q) * Math.cos(e) * r, c0.map((z, i) => z + (c1[i] - z) * t) as RGB, a); } if (p >= 0) for (let k = 0; k < nu; k++) { const m = (k + 1) % nu; this.I.push(p + k, b + k, b + m, p + k, b + m, p + m); } p = b; } }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('col', new THREE.Float32BufferAttribute(this.C, 4)); g.setIndex(this.I); g.computeVertexNormals(); return g; }
}
const STEM: RGB = [0.1, 0.3, 0.03], LEAF: RGB = [0.13, 0.42, 0.04], W: RGB = [1, 1, 1];
const top = { x: 0.03, y: 0.95, z: 0.02 }, stem = (p: Plant, far: boolean, r = 0.011) => p.tube(Array.from({ length: far ? 4 : 8 }, (_, i, ) => { const t = i / (far ? 3 : 7); return { x: 0.03 * t * t, y: 0.95 * t, z: 0.02 * Math.sin(t * 3) * t }; }), r * 1.3, r, far ? 3 : 6, STEM);
const KINDS: Record<string, (far: boolean) => Plant> = {
  daisy: f => { const p = new Plant(); stem(p, f); const n = f ? 9 : 17; for (let i = 0; i < n; i++) p.blade(top, (i * TAU) / n + 0.1 * (i % 3), 0.15 + 0.012 * (i % 2), f ? 0.034 : 0.021, 0.28, -0.3, f ? 2 : 5, [0.9, 0.86, 0.72], W, 1); p.dome({ ...top, y: 0.945 }, 0.05, 0.035, f ? 7 : 16, f ? 2 : 5, [0.8, 0.36, 0.02], [1, 0.72, 0.05]); if (!f) for (let i = 0; i < 4; i++) p.blade({ x: 0, y: 0.08 + 0.14 * i, z: 0 }, i * 2.4, 0.2, 0.026, 0.9, -0.2, 5, STEM, LEAF, 0); return p; },
  poppy: f => { const p = new Plant(); stem(p, f, 0.009); for (let i = 0; i < 4; i++) p.blade({ ...top, y: 0.93 + 0.006 * (i % 2) }, (i * TAU) / 4 + 0.4, 0.2, 0.105, 0.95, 0.35, f ? 3 : 7, [0.28, 0.02, 0.02], W, 1, 0.8); p.dome({ ...top, y: 0.95 }, 0.026, 0.05, f ? 6 : 12, f ? 2 : 4, [0.02, 0.025, 0.02], [0.1, 0.16, 0.05]); if (!f) { for (let i = 0; i < 14; i++) { const a = i * 0.45; p.tube([top, { x: top.x + Math.cos(a) * 0.045, y: 0.99, z: top.z + Math.sin(a) * 0.045 }], 0.002, 0.005, 3, [0.02, 0.015, 0.03]); } for (let i = 0; i < 3; i++) p.blade({ x: 0, y: 0.06 + 0.1 * i, z: 0 }, i * 2.2, 0.24, 0.03, 0.8, -0.1, 5, STEM, LEAF, 0); } return p; },
  bluet: f => { const p = new Plant(); stem(p, f, 0.008); const n = f ? 7 : 12; for (let i = 0; i < n; i++) p.blade(top, (i * TAU) / n, 0.13, 0.03, 0.85, 0.15, f ? 2 : 4, [0.5, 0.5, 0.7], W, 1, 1.7); p.dome({ ...top, y: 0.9 }, 0.03, 0.05, f ? 6 : 12, f ? 2 : 5, STEM, [0.2, 0.05, 0.4], 0, true); if (!f) for (let i = 0; i < 5; i++) p.blade({ x: 0, y: 0.1 + 0.14 * i, z: 0 }, i * 2.4, 0.17, 0.011, 1.1, 0.4, 4, STEM, LEAF, 0); return p; },
  // aigrettes : une boule de fils
  clock: f => { const p = new Plant(); stem(p, f, 0.01); p.dome({ ...top, y: 0.94 }, 0.022, 0.022, 6, 4, [0.3, 0.2, 0.08], [0.4, 0.3, 0.14], 0, true); const n = f ? 26 : 90; for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.4, R = 0.105, e = { x: top.x + Math.cos(a) * r * R, y: 0.94 + y * R, z: top.z + Math.sin(a) * r * R }; p.tube([{ ...top, y: 0.94 }, e], 0.0012, 0.0012, 3, [0.8, 0.8, 0.72]); if (!f) for (let k = 0; k < 5; k++) { const q = k * 1.256 + i; p.tube([e, { x: e.x + Math.cos(q) * 0.022, y: e.y + y * 0.014 + 0.004, z: e.z + Math.sin(q) * 0.022 }], 0.0014, 0.0006, 3, W); } else p.dome(e, 0.016, 0.016, 4, 2, W, W, 0, true); } return p; },
};

export class LifeView {
  private readonly pools: Pool[] = []; private readonly fly: Pool; private readonly bugs: { x: number; z: number; r: number; h: number; p: number; s: number; c: THREE.Color }[] = []; private lod = 0;
  constructor(scene: THREE.Scene) {
    const rnd = mulberry(4242), mat = surf({
      side: THREE.DoubleSide, decl: 'VARY vec4 vC; VARY vec2 vY;', vdecl: 'in vec4 col, iT;',
      vert: `float H = length(M[1].xyz); vec3 o = M[3].xyz; vC = vec4(mix(col.rgb, col.rgb * iT.rgb, col.a), col.a); vY = vec2(P.y, H); P = (M * vec4(P, 1.)).xyz; mat3 nr = mat3(M); N = normalize(nr * N); M = mat4(1.);
        float t = vY.x * vY.x, sw = (sin(uTime * 1.05 + o.x * .13 + o.z * .11) * .5 + .5 * sin(uTime * .47 + o.x * .031)) * .055 * H; P.xz += vec2(.94, .33) * sw * t; vec2 aw = P.xz - uPlayer.xz; float d = length(aw); if (d < 2.2 && uPlayer.y < 2.) P.xz += aw / max(d, .05) * (1. - d / 2.2) * .5 * min(1., vY.x * H);`,
      frag: '{ float cd = distance(W, cameraPosition); if (cd < 4. && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5) > smoothstep(1.5, 4., cd)) discard; } s.col = vC.rgb; s.rough = .65; s.sss = .75; s.spec = .3; s.ao = mix(.45, 1., smoothstep(0., .35, vY.x)); ink = 0.; float v = vn(W * 5.); s.col *= .88 + .22 * v;',
    }), pool: Record<string, Pool> = {};
    for (const k in KINDS) this.pools.push((pool[k] = new Pool(scene, KINDS[k](false).build(), mat, { far: KINDS[k](true).build(), dist: 42, shadow: gfx.quality > 0 ? 'static' : null })));
    this.memo = new Pool(scene, KINDS.daisy(false).build(), mat, { shadow: 'moving' });
    const tints: Record<string, RGB[]> = { daisy: [[1, 1, 1], [1, 0.97, 0.9], [1, 0.72, 0.82]], poppy: [[0.86, 0.035, 0.015], [0.9, 0.09, 0.01]], bluet: [[0.09, 0.17, 0.92], [0.32, 0.12, 0.85]], clock: [[1, 1, 1]] }, names = ['daisy', 'daisy', 'daisy', 'poppy', 'poppy', 'bluet', 'clock'];
    const place = (x: number, z: number, h: number) => { const k = names[Math.floor(rnd() * names.length)], t = tints[k][Math.floor(rnd() * tints[k].length)], w = h * (0.85 + 0.3 * rnd()) * (h < 8 ? 1.35 : 1); pool[k].add(at(x, -0.1, z, rnd() * TAU, w, h, w), ...t, 1); };
    const n = [110, 230, 340][gfx.quality]; let c = 0;
    // en bouquets, dans l'herbe haute tout autour de la nappe, un peu plus grandes qu'elle
    for (let t = 0; t < 9000 && c < n; t++) {
      const bx = BLANKET.x0 - 60 + rnd() * (BLANKET.x1 - BLANKET.x0 + 120), bz = BLANKET.z0 - 60 + rnd() * (BLANKET.z1 - BLANKET.z0 + 130), e = -edgeDist(bx, bz);
      if (e < 2.5 || e > 34 || inClearing(bx, bz)) continue;
      for (let q = 0, m = 2 + Math.floor(rnd() * 5); q < m && c < n; q++) { const x = bx + (rnd() - 0.5) * 9, z = bz + (rnd() - 0.5) * 9, h = grassHeightAt(x, z); if (h <= 1 || inClearing(x, z) || (z > 44 && bareAt(x, z) > 0)) continue; place(x, z, Math.min(46, h * (1.05 + 0.35 * rnd()) + 2.5)); c++; }
    }
    for (let t = 0, m = 0; t < 900 && m < 40; t++) { const a = rnd() * TAU, r = CLEAR_R * (0.99 + 0.12 * rnd()), x = Math.sin(a) * r, z = CLEAR_CZ + Math.cos(a) * r; if (edgeDist(x, z) > -1.5 || inClearing(x, z) || propHeight(x, z) > 0.05 || bareAt(x, z) > 0) continue; place(x, z, 2.2 + 2.4 * rnd()); m++; }
    // champignons et galets
    const b = new Builder(), cap = [defMat('#d8402c', { kind: 11, rough: 0.35 }), defMat('#c98a4a', { kind: 11, rough: 0.5 })], foot = defMat('#f3e6cd', { kind: 10, rough: 0.8 }), dot = defMat('#fff6e6', { rough: 0.8 }), stones = ['#8d8578', '#a59a88', '#6f6a62'].map(c2 => defMat(c2, { kind: 9, scale: 1.4, rough: 0.9 }));
    for (let t = 0, m = 0; t < 1200 && m < 24; t++) { const a = rnd() * TAU, r = CLEAR_R * (1.01 + 0.12 * rnd()), x = Math.sin(a) * r, z = CLEAR_CZ + Math.cos(a) * r; if (edgeDist(x, z) > -3 || inClearing(x, z) || bareAt(x, z) > 0) continue; const k = m % 3 ? 1 : 0, s = 0.6 + 1.3 * rnd(); b.at(new THREE.CylinderGeometry(0.22, 0.32, 1.5, 12), foot, x, 0.7 * s, z, 0.08 * (rnd() - 0.5), 0, 0, s); b.at(new THREE.SphereGeometry(0.85, 24, 10, 0, TAU, 0, Math.PI / 2), cap[k], x, 1.3 * s, z, 0.12, rnd() * 6, 0, s, s * 0.75, s); b.at(new THREE.CylinderGeometry(0.84, 0.3, 0.12, 24), foot, x, 1.27 * s, z, 0.12, 0, 0, s); if (!k) for (let q = 0; q < 7; q++) { const u = q * 2.4, e = 0.25 + 0.16 * q, rr = 0.86 * s; b.at(new THREE.SphereGeometry(0.1, 8, 6), dot, x + Math.sin(u) * Math.sin(e) * rr, 1.3 * s + Math.cos(e) * rr * 0.75, z + Math.cos(u) * Math.sin(e) * rr, 0, 0, 0, s, s * 0.6, s); } m++; }
    for (let t = 0, m = 0; t < 1500 && m < 70; t++) { const a = rnd() * TAU, r = CLEAR_R * Math.sqrt(rnd()) * 1.1, x = Math.sin(a) * r, z = CLEAR_CZ + Math.cos(a) * r; if (edgeDist(x, z) > -1 || Math.hypot(x - NEST.x, z - NEST.z) < NEST_KEEP_R + 1 || bareAt(x, z) > 0.2) continue; const s = 0.15 + 0.5 * rnd() ** 3; b.at(new THREE.IcosahedronGeometry(1, 2), stones[m % 3], x, s * 0.2, z, rnd(), rnd() * 6, 0, s, s * 0.62, s * 0.8); m++; }
    scene.add(new THREE.Mesh(b.build(), propMat()));
    // papillons : deux ailes repliées par le shader
    const P: number[] = [], C: number[] = [], I: number[] = [], wing = (s: number) => { const pts: [number, number][] = [[0, 0.32], [0.34, 0.62], [0.72, 0.6], [0.78, 0.25], [0.45, 0.02], [0.62, -0.25], [0.45, -0.6], [0.12, -0.45], [0, -0.2]], o = P.length / 3; P.push(s * 0.02, 0, 0); C.push(0.1, 0, 0, 0); for (const [x, z] of pts) { P.push(s * x, 0, z); C.push(1, s, x, z); } for (let i = 1; i < pts.length; i++) I.push(o, o + i, o + i + 1); };
    wing(-1); wing(1); const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); bg.setAttribute('col', new THREE.Float32BufferAttribute(C, 4)); bg.setIndex(I);
    this.fly = new Pool(scene, bg, surf({ side: THREE.DoubleSide, decl: 'VARY vec4 vC; VARY vec2 vL;', vdecl: 'in vec4 col, iT;', vert: 'float f = sin(uTime * 17. + iT.a * 40.) * .95 + .25, cf = cos(f), sf = sin(f); vL = P.xz; P = vec3(P.x * cf, abs(P.x) * sf, P.z); N = vec3(-sign(position.x) * sf, cf, 0.); vC = vec4(iT.rgb, col.x);', frag: 'float e = smoothstep(.82, .97, vC.a), sp = 1. - smoothstep(.07, .1, length(vec2(abs(vL.x), vL.y) - vec2(.52, .4))); s.col = mix(vC.rgb, vec3(.03, .015, .01), max(e, step(abs(vL.x), .035))); s.col = mix(s.col, vec3(1.), sp * .9); s.sss = .8; s.rough = .7; ink = 0.;' }), { shadow: 'moving' });
    ['#ff9b1a', '#3f8bff', '#ffe04a', '#ff6fa0', '#ffffff', '#8f5bff'].flatMap(c2 => [c2, c2, c2]).slice(0, [8, 14, 18][gfx.quality]).forEach((c2, i) => this.bugs.push({ x: (rnd() - 0.5) * 150, z: 42 + rnd() * 40 - (i % 3 === 0 ? 110 : 0), r: 6 + rnd() * 16, h: 3.5 + rnd() * 9, p: rnd() * TAU, s: 0.16 + 0.16 * rnd(), c: new THREE.Color(c2) }));
  }
  // une marguerite pousse là où une guerrière est tombée
  private memo!: Pool; private readonly graves: { x: number; z: number; t: number; h: number; a: number }[] = [];
  bloom(x: number, z: number) { if (this.graves.length >= 24) this.graves.shift(); this.graves.push({ x, z, t: 0, h: 1.5 + 0.7 * Math.random(), a: Math.random() * TAU }); }
  update(dt: number, time: number, cam: THREE.Vector3) {
    if (this.graves.length) { this.memo.begin(); for (let i = this.graves.length - 1; i >= 0; i--) { const g = this.graves[i]; g.t += dt; const u = (g.t - 2.4) / 1.8, k = g.t > 150 ? 1 - (g.t - 150) / 3 : u <= 0 ? 0 : u >= 1 ? 1 : 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2; if (k <= 0 && g.t > 150) this.graves.splice(i, 1); else if (k > 0.01) this.memo.add(at(g.x, -0.02, g.z, g.a, g.h * k * 0.8, g.h * k, g.h * k * 0.8), 1, 1, 1, 1); } this.memo.flush(cam); }
    if ((this.lod -= dt) <= 0) { this.lod = 0.5; for (const p of this.pools) p.flush(cam); }
    this.fly.begin();
    for (const b of this.bugs) { const f = (t: number) => { const a = b.p + t * b.s; return [b.x + Math.sin(a) * b.r + Math.sin(a * 2.7) * 3, b.z + Math.cos(a * 0.8) * b.r + Math.sin(a * 3.3) * 2.5]; }, [x, z] = f(time), [x2, z2] = f(time + 0.1); this.fly.add(at(x, b.h + Math.sin(time * 1.3 + b.p) * 1.4 + Math.sin(time * 5 + b.p) * 0.25, z, Math.atan2(x2 - x, z2 - z), 0.85), b.c.r, b.c.g, b.c.b, b.p / 7); }
    this.fly.flush(cam);
  }
}
