// ─────────────────────────────────────────────────────────────
// Décor du pique-nique : emplacements, carte de hauteur (ouvrières,
// construction), triangles exacts (joueuse, caméra), obstacles fixes.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { BEES, BLANKET, CAKE_POS, CAKE_R, CLOCHE_R, MANAGER, NB_CAKES, NEST, NEST_DOCKS } from '../core/cfg';
import { BVH } from '../core/bvh';
import { mulberry } from '../core/math';
import { door, setPropObstacles, type P2 } from '../sim/layout';
import { PLATE_OUTER_R, props as hooks } from '../sim/terrain';
import { Builder, defMat, geo, hasGeo, trisOf } from './models';

// [nom, x, z, rotation, taille]
export const PLACED: [string, number, number, number, number?][] = [
  ['basket', 30, -248, 0.35], ['bowl', 34, -88, 0], ['fruit_salad', 131, -267, 0.4], ['napkin', -44, -78, -0.35],
  ['fork', -55, -72, -0.35 + 0.785], ['glass', -73, -25, 0.8], ['bottle', -54, -234, 0], ['crown', -165, -147, 0.3],
  ['jar', -101, -175, 0], ['cherries', 138, -112, 0.6], ['sugar', 42, -150, 0.2], ['cork', 68, 2, 0.7],
  ['cherry', -132, -12, 0], ['knife', -140, 30, 0.2], ['spoon', -78, -198, 1.6],
  ['leaf_dry', -196, -285, 0.9], ['leaf_dry', -202, -195, -0.6], ['leaf_dry', 183, -194, 2.2], ['leaf_dry', -200, -119, 1.3],
  ['desk', MANAGER.x, MANAGER.z, 0, MANAGER.s], ['chair', MANAGER.x, MANAGER.z + 2.15 * MANAGER.s, Math.PI, MANAGER.s],
];
const STREAMERS: [number, number, number, number][] = [[-96, -290, 0, 70], [-164, 6, 2.1, 45], [168, -86, 1.4, 60], [100, 22, 0, 55]];

function streamerPoint(i: number, t: number): P2 {
  const [x, z, yaw, len] = STREAMERS[i], lx = t * len + Math.sin(t * 5) * 6, lz = Math.sin(t * 3 + i) * 10, c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: x + lx * c + lz * s, z: z - lx * s + lz * c };
}
// Serpentin de papier : un ruban enroulé en ressort, aux bouts déroulés
function streamer(i: number): THREE.BufferGeometry {
  const rnd = mulberry(31 + i), W = 1.25, turns = Math.floor(STREAMERS[i][3] / 2.3), n = turns * 16, b = new Builder(), ph = rnd() * 6;
  const mat = defMat(['#e8475f', '#3fa0e0', '#f6c13a', '#5cc46a'][i], { kind: 10, scale: 0.6, rough: 0.55 });
  const ax = (t: number) => { const p = streamerPoint(i, Math.min(1, Math.max(0, t))); return new THREE.Vector3(p.x, 0, p.z); };
  const up = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k <= n; k++) {
    const t = k / n, tg = ax(t + 0.002).sub(ax(t - 0.002)).normalize(), side = tg.clone().cross(up).normalize();
    const un = THREE.MathUtils.smoothstep(t, 0, 0.08) * (1 - THREE.MathUtils.smoothstep(t, 0.9, 1));
    const R = (1.9 + 0.45 * Math.sin(t * 17 + i) + 0.25 * Math.sin(t * 41)) * un + 0.05, phi = t * turns * Math.PI * 2 + ph;
    const rad = side.multiplyScalar(Math.cos(phi)).addScaledVector(up, Math.sin(phi)), c = ax(t).addScaledVector(up, R + 0.03).addScaledVector(rad, R);
    for (const e of [-1, 1]) b.vertex(c.x + (tg.x * W * e) / 2, c.y, c.z + (tg.z * W * e) / 2, rad.x, rad.y, rad.z, mat, 0.9);
    if (k) { const q = k * 2; b.tri(q - 2, q - 1, q + 1); b.tri(q - 2, q + 1, q); }
  }
  return b.build();
}

// ───── Carte de hauteur ─────
const CELL = 0.25, X0 = BLANKET.x0 - 12, Z0 = BLANKET.z0 - 12, NX = Math.ceil((BLANKET.x1 + 12 - X0) / CELL) + 1, NZ = Math.ceil((BLANKET.z1 + 16 - Z0) / CELL) + 1;
const H = new Float32Array(NX * NZ);
function raster(T: number[]) {
  const put = (i: number, k: number, y: number) => { if (i >= 0 && k >= 0 && i < NX && k < NZ) { const o = k * NX + i; if (y > H[o]) H[o] = y; } };
  for (let q = 0; q < T.length; q += 9) {
    const ax = (T[q] - X0) / CELL, ay = T[q + 1], az = (T[q + 2] - Z0) / CELL, bx = (T[q + 3] - X0) / CELL, by = T[q + 4], bz = (T[q + 5] - Z0) / CELL, cx = (T[q + 6] - X0) / CELL, cy = T[q + 7], cz = (T[q + 8] - Z0) / CELL;
    const d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(d) < 1e-5) { // vu par la tranche
      put(Math.round(ax), Math.round(az), ay); put(Math.round(bx), Math.round(bz), by); put(Math.round(cx), Math.round(cz), cy);
      continue;
    }
    const i0 = Math.floor(Math.min(ax, bx, cx)), i1 = Math.ceil(Math.max(ax, bx, cx)), k0 = Math.floor(Math.min(az, bz, cz)), k1 = Math.ceil(Math.max(az, bz, cz));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const l1 = ((bx - i) * (cz - k) - (cx - i) * (bz - k)) / d, l2 = ((cx - i) * (az - k) - (ax - i) * (cz - k)) / d, l3 = 1 - l1 - l2;
      if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
      put(i, k, l1 * ay + l2 * by + l3 * cy);
    }
  }
}
export function propHeight(x: number, z: number): number {
  const fx = (x - X0) / CELL, fz = (z - Z0) / CELL, i = Math.floor(fx), k = Math.floor(fz);
  if (i < 0 || k < 0 || i >= NX - 1 || k >= NZ - 1) return 0;
  const o = k * NX + i, tx = fx - i, tz = fz - k;
  return (H[o] * (1 - tx) + H[o + 1] * tx) * (1 - tz) + (H[o + NX] * (1 - tx) + H[o + NX + 1] * tx) * tz;
}
function heightDisc(x: number, z: number, r: number) {
  let m = propHeight(x, z);
  for (let k = 0; k < 8; k++) m = Math.max(m, propHeight(x + Math.cos((k * Math.PI) / 4) * r, z + Math.sin((k * Math.PI) / 4) * r));
  return m;
}

// ───── Obstacles fixes (panneaux, bourdons, tunnels des guichets, poteaux du portique) ─────
const circles: [number, number, number][] = [], rects: [number, number, number, number, number][] = [];
export function signOf(k: number) {
  const c = CAKE_POS[k], d = k === 0 ? NEST : door(k), dx = d.x - c.x, dz = d.z - c.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
  const rr = k === 0 ? CAKE_R + 3.2 : CLOCHE_R + 3, sd = k === 0 ? 9 : 6;
  return { x: c.x + ux * rr - uz * sd, z: c.z + uz * rr + ux * sd, yaw: Math.atan2(ux, uz) };
}
for (let k = 0; k < NB_CAKES; k++) { const s = signOf(k); rects.push([s.x, s.z, 1.9, 0.4, s.yaw]); }
for (const d of NEST_DOCKS) for (const e of [1.3, 2.3]) circles.push([d.x + 0.5 - d.ox * e, d.z + 0.5 - d.oz * e, 0.9]);
for (const b of BEES) circles.push([b.x, b.z, 0.8]);
circles.push([NEST.x - 4.2, NEST.z - 4.2, 0.35], [NEST.x + 4.2, NEST.z - 4.2, 0.35]);
export function blockedFixed(x: number, z: number, r: number): boolean {
  for (const [cx, cz, cr] of circles) if ((x - cx) ** 2 + (z - cz) ** 2 < (cr + r) ** 2) return true;
  for (const [bx, bz, hx, hz, rot] of rects) {
    const dx = x - bx, dz = z - bz;
    if (Math.abs(dx) > hx + hz + r || Math.abs(dz) > hx + hz + r) continue;
    const c = Math.cos(rot), s = Math.sin(rot);
    if (Math.abs(dx * c - dz * s) < hx + r && Math.abs(dx * s + dz * c) < hz + r) return true;
  }
  return false;
}

export interface PlacedProp { name: string; matrix: THREE.Matrix4 }
export let propTris: BVH;
export const placedProps: PlacedProp[] = [];
export const streamerGeos: THREE.BufferGeometry[] = [];

export function buildProps() {
  const soup: number[] = [], obs: { x: number; z: number; r: number }[] = [], up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
  for (const [name, x, z, rot, size = 1] of PLACED) {
    const m = new THREE.Matrix4().makeRotationAxis(up, rot).scale(new THREE.Vector3(size, size, size)).setPosition(x, 0, z), T: number[] = [], parts = [name, name + '~glass'].filter(hasGeo);
    for (const p of parts) trisOf(geo(p), m, T);
    if (name === 'fork') {
      // posée sur la serviette : elle descend jusqu'à toucher
      let lift = 0;
      for (let q = 0; q < T.length; q += 3) lift = Math.max(lift, propHeight(T[q], T[q + 2]) - T[q + 1]);
      for (let q = 1; q < T.length; q += 3) T[q] += lift;
      m.setPosition(x, lift, z);
    }
    raster(T);
    for (const t of T) soup.push(t);
    placedProps.push({ name, matrix: m });
    if (name !== 'desk' && name !== 'chair') {
      const bb = geo(parts[0]).boundingBox!.clone();
      if (parts[1]) bb.union(geo(parts[1]).boundingBox!);
      bb.getCenter(v).applyMatrix4(m);
      obs.push({ x: v.x, z: v.z, r: Math.hypot(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.46 });
    }
  }
  const id = new THREE.Matrix4();
  for (let i = 0; i < STREAMERS.length; i++) {
    const g = streamer(i), T: number[] = [];
    trisOf(g, id, T); raster(T);
    for (const t of T) soup.push(t);
    streamerGeos.push(g);
  }
  propTris = new BVH(new Float32Array(soup));
  hooks.height = propHeight;
  hooks.blocked = (x, z, r) => heightDisc(x, z, r) > 0.45 || blockedFixed(x, z, r);
  setPropObstacles(obs);
}

// Confettis en petits nuages autour des serpentins : matrices et couleurs
export function confetti(max: number) {
  const rnd = mulberry(77), cols = ['#e8475f', '#3fa0e0', '#f6c13a', '#5cc46a', '#b06ad9', '#f08a3a', '#ffffff'], out: { m: THREE.Matrix4; c: THREE.Color; round: boolean }[] = [];
  for (let tries = 0; out.length < max && tries < 20000; tries++) {
    const x = BLANKET.x0 + 3 + rnd() * (BLANKET.x1 - BLANKET.x0 - 6), z = BLANKET.z0 + 3 + rnd() * (BLANKET.z1 - BLANKET.z0 - 6);
    let near = false;
    for (let i = 0; i < STREAMERS.length && !near; i++) for (let t = 0; t <= 1; t += 0.05) { const p = streamerPoint(i, t); if ((p.x - x) ** 2 + (p.z - z) ** 2 < 324) { near = true; break; } }
    if ((!near && rnd() > 0.08) || CAKE_POS.some(c => Math.hypot(x - c.x, z - c.z) < PLATE_OUTER_R + 5) || propHeight(x, z) > 0.05) continue;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.25, rnd() * 6.28, 0, 'YXZ'));
    out.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, 0.05, z), q, new THREE.Vector3(1, 1, 1)), c: new THREE.Color(cols[Math.floor(rnd() * cols.length)]), round: rnd() < 0.5 });
  }
  return out;
}
export const heightGrid = { H, NX, NZ, X0, Z0, CELL };
