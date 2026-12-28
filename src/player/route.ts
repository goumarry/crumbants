// ─────────────────────────────────────────────────────────────
// La route du taxi bourdon : il monte droit, survole tout ce qui se
// dresse sur le chemin (gâteaux, cloches, tasses, hautes herbes…) ou le
// contourne si c'est plus court, puis redescend à la verticale.
// ─────────────────────────────────────────────────────────────
import { CAKE_R, CLOCHE_R, NEST } from '../core/cfg';
import { clamp, type V3 } from '../core/math';
import { signOf } from '../render/props';
import type { GameState } from '../sim/game';
import { baseGroundAt, caveTop, grassHeightAt, props } from '../sim/terrain';

const BEE = 1.7, OVER = 3.4;       // demi-envergure ; marge au-dessus des obstacles (la fourmi pend sous le bourdon)
const SLOPE = 1.5, STEP = 1.5;     // pente la plus raide ; pas de la route
export const BEE_Y = 1.3;          // hauteur du bourdon au-dessus de la fourmi

// dessus de tout ce qui existe en (x, z)
export function topAt(g: GameState, x: number, z: number): number {
  let h = Math.max(baseGroundAt(x, z), caveTop(x, z), props.height(x, z), grassHeightAt(x, z) * 1.3);
  for (const K of g.cakes) {
    const r = Math.hypot(x - K.cx, z - K.cz); if (r > CLOCHE_R + 1) continue;
    if (!K.unlocked) h = Math.max(h, r < 4 ? 43 : 17 + 20.5 * Math.sqrt(Math.max(0, 1 - (r / (CLOCHE_R + 1)) ** 2.4)));
    else if (r < CAKE_R + 0.5) h = Math.max(h, 16.5); // gâteau et garnitures
  }
  if (Math.abs(x - NEST.x) < 5.6 && Math.abs(z - NEST.z + 4.2) < 1) h = Math.max(h, 5.6); // portique
  const b = g.factory.at(Math.floor(x), Math.floor(z)); if (b) h = Math.max(h, b.type === 'harv' ? 5 : b.type === 'belt' ? 0.4 : 3.4);
  return h;
}
let signs: { x: number; z: number }[] | null = null;
function top(g: GameState, x: number, z: number, r = BEE) {
  let h = topAt(g, x, z); for (let k = 0; k < 8; k++) h = Math.max(h, topAt(g, x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r));
  signs ??= g.cakes.map(K => signOf(K.index)); for (const s of signs) if (Math.hypot(x - s.x, z - s.z) < 2 + r) h = Math.max(h, 5);
  return h;
}
// la colonne au-dessus d'ici est-elle libre pour décoller ou se poser ?
const clear = (g: GameState, x: number, z: number, y: number) => top(g, x, z, 1.2) < y + 0.9;
// l'endroit dégagé le plus proche (au pied d'un mur, le bourdon s'écarte d'abord)
function pad(g: GameState, p: V3): V3 | null {
  if (clear(g, p.x, p.z, p.y)) return { ...p };
  for (let r = 0.5; r <= 7; r += 0.5) for (let k = 0; k < 16; k++) { const x = p.x + Math.cos(k * 0.3927) * r, z = p.z + Math.sin(k * 0.3927) * r; if (clear(g, x, z, p.y)) return { x, y: Math.max(p.y, baseGroundAt(x, z)), z }; }
  return null;
}

export interface Route { pts: V3[]; len: number[]; total: number }
// null : on ne peut pas décoller d'ici
export function route(g: GameState, a: V3, b: V3): Route | null {
  const pa = pad(g, a), pb = pad(g, b) ?? { ...b }; if (!pa) return null;
  const dx = pb.x - pa.x, dz = pb.z - pa.z, d = Math.hypot(dx, dz), n = Math.max(6, Math.ceil(d / STEP)), nx = d ? -dz / d : 0, nz = d ? dx / d : 0;
  let best: V3[] = [], cost = Infinity;
  // tout droit, ou en arrondi d'un côté ou de l'autre
  for (const bow of d > 40 ? [0, 0.18, -0.18, 0.36, -0.36] : [0]) {
    const P: V3[] = [], w: number[] = [], cruise = clamp(d * 0.12, 5, 15); let hi = 0;
    for (let i = 0; i <= n; i++) { const t = i / n, s = bow * d * Math.sin(Math.PI * t); P.push({ x: pa.x + dx * t + nx * s, y: 0, z: pa.z + dz * t + nz * s }); }
    for (let i = 0; i <= n; i++) w.push(i && i < n ? Math.max(cruise, top(g, P[i].x, P[i].z) + OVER) : (i ? pb : pa).y + 2.5);
    // enveloppe : jamais sous un obstacle, jamais plus raide que SLOPE, puis adoucie (élargie d'autant avant)
    const seg = (d * (1 + 1.2 * bow * bow)) / n, R = 3, dil = (l: number[], r: number) => l.map((_, i) => { let m = l[i]; for (let q = Math.max(1, i - r); q <= Math.min(n - 1, i + r); q++) m = Math.max(m, l[q]); return m; });
    let h = dil(w, R);
    for (let i = 1; i <= n; i++) h[i] = Math.max(h[i], h[i - 1] - SLOPE * seg);
    for (let i = n - 1; i >= 0; i--) h[i] = Math.max(h[i], h[i + 1] - SLOPE * seg);
    for (let k = 0; k < R; k++) h = h.map((v, i) => (i && i < n ? (h[i - 1] + 2 * v + h[i + 1]) / 4 : v));
    P.forEach((p, i) => { p.y = Math.max(h[i], w[i]); hi = Math.max(hi, p.y); });
    let L = 0; for (let i = 1; i <= n; i++) L += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y, P[i].z - P[i - 1].z);
    const c = L + 1.1 * (P[0].y + P[n].y) + 1.4 * Math.max(0, hi - 22); if (c < cost) { cost = c; best = P; }
  }
  // décollage et atterrissage à la verticale
  const up = (p: V3, y: number): V3[] => { const o: V3[] = [], m = Math.max(2, Math.ceil((y - p.y) / 1.2)); for (let i = 0; i < m; i++) o.push({ x: p.x, y: p.y + ((y - p.y) * i) / m, z: p.z }); return o; };
  const lift = { ...pa, y: pa.y + 0.4 }, drop = { ...pb, y: pb.y + 0.4 }, pts = [{ ...a }, ...up(lift, best[0].y), ...best, ...up(drop, best[n].y).reverse(), { ...b }], len = [0]; let total = 0;
  for (let i = 1; i < pts.length; i++) len.push((total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z)));
  return { pts, len, total };
}
// position à la distance s, courbe arrondie dans les angles
export function along(r: Route, s: number): V3 {
  const at = (q: number): V3 => { q = clamp(q, 0, r.total); let lo = 0, hi = r.len.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.len[m] <= q) lo = m; else hi = m; } const a = r.pts[lo], b = r.pts[hi], t = clamp((q - r.len[lo]) / Math.max(1e-6, r.len[hi] - r.len[lo]), 0, 1); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }; };
  const w = Math.min(1.3, s, r.total - s), o = { x: 0, y: 0, z: 0 }; for (const [k, m] of [[-1, 0.25], [0, 0.5], [1, 0.25]]) { const p = at(s + k * w); o.x += p.x * m; o.y += p.y * m; o.z += p.z * m; } return o;
}
