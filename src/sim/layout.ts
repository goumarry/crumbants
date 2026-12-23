// ─────────────────────────────────────────────────────────────
// Portes des gâteaux et trajets des ouvrières sur la couverture :
// tout droit, en contournant gâteaux et objets du décor.
// ─────────────────────────────────────────────────────────────
import { CAKE_POS, CAKE_R, NB_CAKES, NEST } from '../core/cfg';
import { clamp, dist3, v3, wrapPi, type V3 } from '../core/math';

export const RING_R = CAKE_R + 3;

export interface P2 { x: number; z: number }
const doors: P2[] = CAKE_POS.map((c, k) => {
  if (k === 0) return { x: NEST.x, z: NEST.z };
  const dx = NEST.x - c.x, dz = NEST.z - c.z, l = Math.hypot(dx, dz);
  return { x: c.x + (dx / l) * RING_R, z: c.z + (dz / l) * RING_R };
});
// Porte du gâteau k : le point de son anneau tourné vers la fourmilière
export const door = (k: number) => doors[k];

interface Obs { x: number; z: number; r: number }
const obstacles: Obs[] = CAKE_POS.map(c => ({ x: c.x, z: c.z, r: RING_R - 0.5 }));
const routes: (V3[] | null)[] = CAKE_POS.map(() => null);
const routeLen: number[] = [];
export function setPropObstacles(list: Obs[]) {
  obstacles.length = NB_CAKES;
  obstacles.push(...list);
  routes.fill(null);
}

function segDist(ax: number, az: number, bx: number, bz: number, px: number, pz: number) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
  const t = L > 0 ? clamp(((px - ax) * dx + (pz - az) * dz) / L, 0, 1) : 0;
  return Math.hypot(ax + dx * t - px, az + dz * t - pz);
}

export function direct(from: P2, to: P2, ignore = -1): V3[] {
  const pts: V3[] = [];
  walk(from.x, from.z, to.x, to.z, ignore, pts, 0);
  pts.push(v3(to.x, 0, to.z));
  return pts;
}

function walk(ax: number, az: number, bx: number, bz: number, ignore: number, pts: V3[], depth: number) {
  if (depth > 6) return;
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
  if (L < 1e-3) return;
  let hit: Obs | null = null, bestT = Infinity;
  for (let i = 0; i < obstacles.length; i++) {
    if (i === ignore) continue;
    const o = obstacles[i];
    if (Math.hypot(ax - o.x, az - o.z) < o.r + 0.2 || Math.hypot(bx - o.x, bz - o.z) < o.r + 0.2) continue; // départ ou arrivée contre l'obstacle
    if (segDist(ax, az, bx, bz, o.x, o.z) >= o.r) continue;
    const t = ((o.x - ax) * dx + (o.z - az) * dz) / L;
    if (t < bestT) { bestT = t; hit = o; }
  }
  if (!hit) return;
  // arc autour de l'obstacle, du côté le plus court, entre les points tangents
  const { x: cx, z: cz } = hit, R = hit.r + 1.2;
  const a0 = Math.atan2(ax - cx, az - cz), a1 = Math.atan2(bx - cx, bz - cz);
  const sg = Math.sign(wrapPi(a1 - a0));
  const ta = Math.acos(clamp(R / Math.max(R, Math.hypot(ax - cx, az - cz)), -1, 1));
  const tb = Math.acos(clamp(R / Math.max(R, Math.hypot(bx - cx, bz - cz)), -1, 1));
  const s0 = a0 + sg * ta, s1 = a1 - sg * tb;
  let span = wrapPi(s1 - s0);
  if (Math.sign(span) !== sg && Math.abs(span) > 0.01) span = 0;
  walk(ax, az, cx + Math.sin(s0) * R, cz + Math.cos(s0) * R, ignore, pts, depth + 1);
  const n = Math.max(1, Math.ceil(Math.abs(span) / 0.25));
  for (let i = 0; i <= n; i++) { const a = s0 + (span * i) / n; pts.push(v3(cx + Math.sin(a) * R, 0, cz + Math.cos(a) * R)); }
  walk(cx + Math.sin(s0 + span) * R, cz + Math.cos(s0 + span) * R, bx, bz, ignore, pts, depth + 1);
}

export function pathLength(pts: V3[]) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += dist3(pts[i], pts[i - 1]);
  return d;
}
// Du nid jusqu'à la porte du gâteau k (mémorisé : les obstacles ne bougent pas)
export function routeFromNest(k: number): V3[] {
  let r = routes[k];
  if (!r) {
    r = routes[k] = [v3(NEST.x, 0, NEST.z), ...direct(NEST, door(k), k)];
    routeLen[k] = pathLength(r);
  }
  return r;
}
export const routeLength = (k: number) => (routeFromNest(k), routeLen[k]);
