// ─────────────────────────────────────────────────────────────
// Collisions exactes : la joueuse et la caméra touchent les triangles
// AFFICHÉS (décor et gâteaux), le sol en relief, les tapis et les
// machines. Les triangles proches sont réunis une fois par image.
// ─────────────────────────────────────────────────────────────
import { ANT_R } from '../core/cfg';
import { rayTri } from '../core/bvh';
import type { V3 } from '../core/math';
import type { CakeView } from '../render/cakeview';
import { blockedFixed, propTris } from '../render/props';
import type { GameState } from '../sim/game';
import { baseGroundAt, groundAt, inMoveArea } from '../sim/terrain';

export const BELT_TOP = 0.34;
const MACHINE_H = 1.5;
// le corps : trois capsules verticales le long du cap (tête, thorax, gastre) : z, rayon, hauteur
const PARTS = [[0.36, 0.15, 0.5], [0.04, 0.14, 0.44], [-0.3, 0.17, 0.5]];
// dans une galerie : un corps ramassé, le même dans tous les sens. Il tourne et glisse sans jamais accrocher les bosses
const SLIM = [[0, 0.24, 0.42]];

export class Physics {
  private T = new Float32Array(9 * 512); private n = 0;
  private lo: V3 = { x: 0, y: 0, z: 0 }; private hi: V3 = { x: -1, y: 0, z: 0 };
  constructor(private readonly game: GameState, private readonly cakes: CakeView[]) {}

  private push = (src: Float32Array, o: number) => {
    if ((this.n + 1) * 9 > this.T.length) { const t = new Float32Array(this.T.length * 2); t.set(this.T); this.T = t; }
    const b = this.n++ * 9; for (let q = 0; q < 9; q++) this.T[b + q] = src[o + q];
  };
  // réunit les triangles autour de p (à refaire à chaque image : le gâteau change)
  gather(p: V3, r = 1.6) {
    this.n = 0;
    this.lo = { x: p.x - r, y: p.y - r, z: p.z - r }; this.hi = { x: p.x + r, y: p.y + r, z: p.z + r };
    const { lo, hi } = this;
    propTris.query(lo.x, lo.y, lo.z, hi.x, hi.y, hi.z, o => this.push(propTris.tris, o));
    for (const c of this.cakes) if (c.near(p.x, p.z, r)) c.tris(lo.x, lo.y, lo.z, hi.x, hi.y, hi.z, this.push);
  }
  private ensure(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const { lo, hi } = this;
    if (x0 < lo.x || y0 < lo.y || z0 < lo.z || x1 > hi.x || y1 > hi.y || z1 > hi.z) this.gather({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 }, 0.6 + Math.max(x1 - x0, y1 - y0, z1 - z0));
  }

  cakeDensity(x: number, y: number, z: number) {
    let d = 0;
    for (const c of this.cakes) if (c.near(x, z, 0)) d = Math.max(d, c.density(x, y, z));
    return d;
  }
  insideCake(x: number, y: number, z: number) { return this.cakeDensity(x, y, z) >= 0.5; }

  // capsule verticale, pieds en (x, y, z)
  capsule(x: number, y: number, z: number, r: number, h: number): boolean {
    this.ensure(x - r, y, z - r, x + r, y + h, z + r);
    const T = this.T, a = y + r, b = y + h - r;
    for (let i = 0; i < this.n; i++) if (segTri(T, i * 9, x, a, b, z, r)) return true;
    return false;
  }
  sphere(x: number, y: number, z: number, r: number): boolean {
    let hit = false;
    const f = (T: Float32Array, o: number) => { if (!hit && pointTri2(T, o, x, y, z) < r * r) hit = true; };
    propTris.query(x - r, y - r, z - r, x + r, y + r, z + r, o => f(propTris.tris, o));
    if (!hit) for (const c of this.cakes) if (c.near(x, z, r)) c.tris(x - r, y - r, z - r, x + r, y + r, z + r, f);
    return hit;
  }
  collides(x: number, y: number, z: number, yaw: number, slim = false): boolean {
    if (y < -0.01) return true;
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    for (const [pz, r, h] of slim ? SLIM : PARTS) {
      const bx = x + sy * pz, by = y + 0.01, bz = z + cy * pz, k = r * 0.7;
      const g = Math.max(baseGroundAt(bx, bz), baseGroundAt(bx + k, bz), baseGroundAt(bx - k, bz), baseGroundAt(bx, bz + k), baseGroundAt(bx, bz - k));
      if (by < g - 0.02) return true;
      if (this.capsule(bx, by, bz, r, h) || this.belt(bx, by, bz, r)) return true;
      // filet de sécurité : le corps en pleine pâte (un éboulis vient de tomber dessus)
      if (this.cakeDensity(bx, by + h / 2, bz) >= 0.6) return true;
    }
    return false;
  }
  // tapis roulants : un caisson plein jusqu'à la bande (on monte dessus)
  private belt(x: number, y: number, z: number, r: number): boolean {
    const f = this.game.factory, cx = Math.floor(x), cz = Math.floor(z);
    if (!f.machines) return false;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const c = f.at(cx + dx, cz + dz);
      if (c?.type !== 'belt' || y >= groundAt(c.x + 0.5, c.z + 0.5) + BELT_TOP - 0.005) continue;
      const qx = Math.min(c.x + 0.98, Math.max(c.x + 0.02, x)) - x, qz = Math.min(c.z + 0.98, Math.max(c.z + 0.02, z)) - z;
      if (qx * qx + qz * qz < r * r) return true;
    }
    return false;
  }
  beltTop(x: number, z: number) { return this.game.factory.at(Math.floor(x), Math.floor(z))?.type === 'belt' ? groundAt(x, z) + BELT_TOP : -Infinity; }
  // zone permise : hors des cloches, des obstacles fixes et des machines (tout le corps compris)
  canWalk(x: number, z: number, y: number, yaw: number): boolean {
    if (!inMoveArea(x, z) || this.game.insideCloche(x, z, ANT_R) || blockedFixed(x, z, ANT_R)) return false;
    const f = this.game.factory;
    if (!f.machines || y > MACHINE_H + 2) return true;
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    for (const [pz, r] of PARTS) for (let k = 0; k < 4; k++) {
      const b = f.at(Math.floor(x + sy * pz + (k & 1 ? r : -r) * 0.7), Math.floor(z + cy * pz + (k & 2 ? r : -r) * 0.7));
      if (b && b.type !== 'belt') return false;
    }
    return true;
  }

  // premier triangle touché par un rayon court ; normale tournée vers l'origine
  hitN: V3 = { x: 0, y: 1, z: 0 };
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): number {
    this.ensure(Math.min(ox, ox + dx * len), Math.min(oy, oy + dy * len), Math.min(oz, oz + dz * len), Math.max(ox, ox + dx * len), Math.max(oy, oy + dy * len), Math.max(oz, oz + dz * len));
    const T = this.T; let best = len, hit = -1;
    for (let i = 0; i < this.n; i++) { const d = rayTri(T, i * 9, ox, oy, oz, dx, dy, dz); if (d >= 0 && d < best) { best = d; hit = i * 9; } }
    if (hit < 0) return -1;
    const ax = T[hit + 3] - T[hit], ay = T[hit + 4] - T[hit + 1], az = T[hit + 5] - T[hit + 2], bx = T[hit + 6] - T[hit], by = T[hit + 7] - T[hit + 1], bz = T[hit + 8] - T[hit + 2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = (nx * dx + ny * dy + nz * dz > 0 ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1);
    this.hitN = { x: (nx *= l), y: (ny *= l), z: (nz *= l) };
    return best;
  }
  // idem, sol en relief compris
  surfaceHit(o: V3, d: V3, len: number): number {
    const t0 = this.ray(o.x, o.y, o.z, d.x, d.y, d.z, len), best = t0 < 0 ? len : t0, n = this.hitN;
    for (let t = 0.03; t < best; t += 0.04) {
      const x = o.x + d.x * t, z = o.z + d.z * t;
      if (o.y + d.y * t >= baseGroundAt(x, z)) continue;
      const e = 0.12, hx = (baseGroundAt(x + e, z) - baseGroundAt(x - e, z)) / (2 * e), hz = (baseGroundAt(x, z + e) - baseGroundAt(x, z - e)) / (2 * e), l = 1 / Math.hypot(hx, 1, hz);
      this.hitN = { x: -hx * l, y: l, z: -hz * l };
      return t;
    }
    this.hitN = n;
    return t0;
  }
  // dessus de la surface sous (x, z), entre y + 0,45 et y − 0,7
  surfaceY(x: number, z: number, y: number): number {
    const top = y + 0.45; let best = Math.max(baseGroundAt(x, z), this.beltTop(x, z));
    if (best > top) best = -Infinity;
    const t = this.ray(x, top, z, 0, -1, 0, 1.15);
    if (t >= 0) best = Math.max(best, top - t);
    return best === -Infinity ? y : best;
  }
}

// ───── Géométrie ─────
function pointTri2(T: Float32Array, o: number, px: number, py: number, pz: number): number {
  const ax = T[o], ay = T[o + 1], az = T[o + 2], abx = T[o + 3] - ax, aby = T[o + 4] - ay, abz = T[o + 5] - az, acx = T[o + 6] - ax, acy = T[o + 7] - ay, acz = T[o + 8] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let v = 0, w = 0;
  if (d1 > 0 || d2 > 0) {
    const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) v = 1;
    else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3);
      else {
        const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) w = 1;
        else {
          const vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6);
          else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6); v = 1 - w; }
          else { const k = 1 / (va + vb + vc); v = vb * k; w = vc * k; }
        }
      }
    }
  }
  const x = apx - abx * v - acx * w, y = apy - aby * v - acy * w, z = apz - abz * v - acz * w;
  return x * x + y * y + z * z;
}
// segment vertical (x, y0…y1, z) à moins de r du triangle ?
function segTri(T: Float32Array, o: number, x: number, y0: number, y1: number, z: number, r: number): boolean {
  const mnx = Math.min(T[o], T[o + 3], T[o + 6]), mxx = Math.max(T[o], T[o + 3], T[o + 6]), mnz = Math.min(T[o + 2], T[o + 5], T[o + 8]), mxz = Math.max(T[o + 2], T[o + 5], T[o + 8]), mny = Math.min(T[o + 1], T[o + 4], T[o + 7]), mxy = Math.max(T[o + 1], T[o + 4], T[o + 7]);
  if (mnx > x + r || mxx < x - r || mnz > z + r || mxz < z - r || mny > y1 + r || mxy < y0 - r) return false;
  const r2 = r * r;
  if (pointTri2(T, o, x, y0, z) < r2 || pointTri2(T, o, x, y1, z) < r2) return true;
  const t = rayTri(T, o, x, y0, z, 0, 1, 0);
  if (t >= 0 && t <= y1 - y0) return true;
  for (let e = 0; e < 3; e++) {
    // distance entre le segment vertical et une arête
    const a = o + e * 3, b = o + ((e + 1) % 3) * 3, ax = T[a] - x, ay = T[a + 1], az = T[a + 2] - z, dx = T[b] - T[a], dy = T[b + 1] - ay, dz = T[b + 2] - T[a + 2], h = dx * dx + dz * dz;
    let s = h > 1e-12 ? -(ax * dx + az * dz) / h : 0; s = s < 0 ? 0 : s > 1 ? 1 : s;
    let y = ay + dy * s; const yc = y < y0 ? y0 : y > y1 ? y1 : y;
    if (yc !== y) { const L = h + dy * dy; s = L > 1e-12 ? -(ax * dx + (ay - yc) * dy + az * dz) / L : 0; s = s < 0 ? 0 : s > 1 ? 1 : s; y = ay + dy * s; }
    const qx = ax + dx * s, qy = y - (y < y0 ? y0 : y > y1 ? y1 : y), qz = az + dz * s;
    if (qx * qx + qy * qy + qz * qz < r2) return true;
  }
  return false;
}
