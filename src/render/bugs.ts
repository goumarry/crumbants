// ─────────────────────────────────────────────────────────────
// Sculpture des petites bêtes : fourmis et araignées. Le relief est dans
// la forme (plaques qui se chevauchent, arêtes, épines, touffes) et dans
// deux valeurs peintes par sommet : le creux (assombri) et l'arête
// (éclaircie). Rien à calculer pendant le jeu, donc le même style sur un
// téléphone modeste. Trois niveaux de détail pour les fourmis, deux pour
// les araignées. Tout regarde vers +Z.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { TAU, clamp, lerp } from '../core/math';

type P3 = [number, number, number];
// anneau : position, demi-largeur, hauteur au-dessus et au-dessous du centre, centre y ; creux, arête ; cassure nette après lui
interface Ring { z: number; w: number; t: number; b: number; y?: number; ao?: number; e?: number; hard?: boolean }
type Shape = (p: P3, a: number, r: Ring) => void;
const I4 = new THREE.Matrix4(), UP = new THREE.Matrix4().makeRotationX(-Math.PI / 2); // UP : couche l'axe z sur y (pattes, antennes)
const ease = (x: number) => x * x * (3 - 2 * x);

export class Sculpt {
  readonly P: number[] = []; readonly N: number[] = []; readonly K: number[] = []; readonly I: number[] = []; // K : pièce, matière, creux, arête
  part = 0; mat = 0;
  // une surface en grille ; les normales sont lissées à l'intérieur seulement, donc nettes d'une surface à l'autre
  private grid(rows: P3[][], ao: number[], e: number[], loop: boolean, m: THREE.Matrix4, flip: boolean) {
    const n = rows[0].length, base = this.P.length / 3, V = rows.flat().map(p => new THREE.Vector3(...p).applyMatrix4(m)), N = V.map(() => new THREE.Vector3()), a = new THREE.Vector3(), b = new THREE.Vector3();
    const tri = (i: number, j: number, k: number) => { if (flip) [j, k] = [k, j]; a.subVectors(V[j], V[i]).cross(b.subVectors(V[k], V[i])); if (a.lengthSq() < 1e-14) return; N[i].add(a); N[j].add(a); N[k].add(a); this.I.push(base + i, base + j, base + k); };
    for (let r = 0; r + 1 < rows.length; r++) for (let j = 0; j < (loop ? n : n - 1); j++) { const q = (j + 1) % n, A = r * n + j, B = r * n + q; tri(A, B, A + n); tri(B, B + n, A + n); }
    rows.forEach((row, r) => { if (row.length > 2 && V[r * n].distanceToSquared(V[r * n + (n >> 1)]) < 1e-9) { a.set(0, 0, 0); for (let j = 0; j < n; j++) a.add(N[r * n + j]); for (let j = 0; j < n; j++) N[r * n + j].copy(a); } }); // pointes
    V.forEach((v, i) => { const q = N[i].lengthSq() > 0 ? N[i].normalize() : N[i].set(0, 1, 0), r = Math.floor(i / n); this.P.push(v.x, v.y, v.z); this.N.push(q.x, q.y, q.z); this.K.push(this.part, this.mat, ao[r], e[r]); });
  }
  // corps le long de z
  loft(rs: Ring[], seg: number, m = I4, shape?: Shape) {
    const flip = rs[rs.length - 1].z < rs[0].z, row = (r: Ring) => Array.from({ length: seg }, (_, j) => { const a = ((j + 0.5) / seg) * TAU, s = Math.sin(a), p: P3 = [Math.cos(a) * r.w, (r.y ?? 0) + s * (s > 0 ? r.t : r.b), r.z]; shape?.(p, a, r); return p; });
    for (let i = 0; i < rs.length - 1;) { let k = i + 1; while (k < rs.length - 1 && !rs[k].hard) k++; const part = rs.slice(i, k + 1); this.grid(part.map(row), part.map(r => r.ao ?? 1), part.map(r => r.e ?? 0), true, m, flip); i = k; }
    return this;
  }
  // plaques qui se chevauchent : chacune sort de sous la précédente, s'évase, puis finit par un rebord clair
  plates(env: (u: number) => Omit<Ring, 'ao' | 'e' | 'hard'>, cuts: number[], sub: number, seg: number, lip: number, m = I4, shape?: Shape) {
    const rs: Ring[] = [], at = (u: number, f: number, ao: number, e: number, hard = false) => { const r = env(u); rs.push({ ...r, w: r.w * f, t: r.t * f, b: r.b * f, ao, e, hard }); };
    for (let i = 0; i + 1 < cuts.length; i++) {
      const last = i + 2 === cuts.length;
      for (let k = 0; k <= sub; k++) { const q = k / sub; at(lerp(cuts[i], cuts[i + 1], q), last ? lerp(1 - lip, 1, Math.min(1, q * 2)) : 1 - lip + 2 * lip * ease(q), i ? lerp(0.25, 1, Math.min(1, q * 2)) : 1, last ? 0 : q >= 1 ? 1 : q > 0.7 ? 0.35 : 0, k === sub && !last); }
      if (!last) at(cuts[i + 1], 1 - lip, 0.2, 0, true);
    }
    return this.loft(rs, seg, m, shape);
  }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, a: number, b: number, ao = 1, e = 0) {
    return this.loft(Array.from({ length: b + 1 }, (_, i) => { const t = (i / b) * Math.PI, s = Math.sin(t); return { z: z - Math.cos(t) * rz, w: rx * s, t: ry * s, b: ry * s, y, ao, e }; }), a, new THREE.Matrix4().makeTranslation(x, 0, 0));
  }
  // tube le long d'une ligne brisée ; un rayon nul fait une pointe
  tube(pts: P3[], rad: number[], seg: number, ao = 1, tip = 0, m = I4) {
    const v = pts.map(p => new THREE.Vector3(...p)), rows: P3[][] = [], d = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), ref = new THREE.Vector3(0.3, 0.2, 0.93);
    v.forEach((p, i) => {
      d.subVectors(v[Math.min(i + 1, v.length - 1)], v[Math.max(i - 1, 0)]).normalize(); if (Math.abs(d.dot(ref)) > 0.95) ref.set(0.9, 0.4, 0.1);
      x.crossVectors(ref, d).normalize(); y.crossVectors(d, x); rows.push(Array.from({ length: seg }, (_, j) => { const a = (j / seg) * TAU, c = Math.cos(a) * rad[i], s = Math.sin(a) * rad[i]; return [p.x + x.x * c + y.x * s, p.y + x.y * c + y.y * s, p.z + x.z * c + y.z * s] as P3; }));
    });
    this.grid(rows, rad.map((_, i) => (i ? 1 : ao)), rad.map((_, i) => (tip * i) / (rad.length - 1)), true, m, false); return this;
  }
  spike(p: P3, dir: P3, len: number, r: number, seg = 4, tip = 1, bend = 0) {
    const l = Math.hypot(...dir), q = (k: number): P3 => [p[0] + (dir[0] / l) * len * k, p[1] + (dir[1] / l) * len * k, p[2] + (dir[2] / l) * len * k - bend * len * k * k];
    return bend ? this.tube([q(0), q(0.5), q(1)], [r, r * 0.62, 0], seg, 0.45, tip) : this.tube([q(0), q(1)], [r, 0], seg, 0.45, tip);
  }
  // reprend des pièces d'une géométrie existante
  take(g: THREE.BufferGeometry, from: number) {
    const { position: p, normal: n, mat, extra } = g.attributes, map = new Map<number, number>();
    for (let i = 0; i < g.index!.count; i += 3) { if (extra.getW(g.index!.getX(i)) < from) continue; for (let k = 0; k < 3; k++) { const v = g.index!.getX(i + k); let q = map.get(v); if (q === undefined) { q = this.P.length / 3; map.set(v, q); this.P.push(p.getX(v), p.getY(v), p.getZ(v)); this.N.push(n.getX(v), n.getY(v), n.getZ(v)); this.K.push(extra.getW(v), mat.getX(v), mat.getY(v), 0); } this.I.push(q); } }
  }
  // données compactes : 20 octets par sommet
  geometry<G extends THREE.BufferGeometry>(g: G) {
    const n = this.P.length / 3, N = new Int8Array(n * 4), K = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) N[i * 4 + k] = Math.round(this.N[i * 3 + k] * 127); for (let k = 0; k < 4; k++) K[i * 4 + k] = k < 2 ? this.K[i * 4 + k] : Math.round(clamp(this.K[i * 4 + k], 0, 1) * 255); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('kit', new THREE.BufferAttribute(K, 4, false));
    g.setIndex(n < 65536 ? new THREE.Uint16BufferAttribute(this.I, 1) : new THREE.Uint32BufferAttribute(this.I, 1)); return g;
  }
  get tris() { return this.I.length / 3; }
}

// ───── La fourmi ─────
// pièces : 0 thorax, 1 gastre, 2 tête, 3-4 mandibules, 5-6 scapes, 7-8 flagelles, 9-14 fémurs, 15-20 tibias, 23 arcades (21 miette et 22 casque : modèles Blender)
export interface AntMats { shell: number; dark: number; eye: number; shine: number }
// une mandibule, charnière à l'origine (x : son côté) ; sert aussi à la vue « yeux de la fourmi »
export function mandible(s: Sculpt, x: number, lod: number) {
  s.tube([[0, 0, -0.015], [-0.012 * x, 0, 0.03], [0.004 * x, -0.002, 0.07], [0.04 * x, -0.004, 0.1], [0.084 * x, -0.006, 0.104]], [0.022, 0.027, 0.024, 0.017, 0], [8, 5, 3][lod], 0.5, 0.9);
  if (!lod) for (const [a, c, l] of [[0.006, 0.048, 0.03], [0.022, 0.07, 0.03], [0.044, 0.084, 0.024]]) s.spike([a * x, -0.003, c], [x * 0.8, 0, -0.35], l, 0.009, 4, 1);
  return s;
}
export function sculptAnt(lod: number, M: AntMats): Sculpt {
  const s = new Sculpt(), L = <T>(a: T, b: T, c: T) => [a, b, c][lod], hi = lod === 0, on = lod < 2;
  // thorax : trois plaques bossues, deux épines à l'arrière
  s.part = 0; s.mat = M.dark; if (on) s.loft([{ z: 0.12, w: 0.05, t: 0.05, b: 0.05, ao: 0.35 }, { z: 0.2, w: 0.045, t: 0.045, b: 0.045, ao: 0.5 }], L(8, 5, 4));
  s.mat = M.shell;
  const T = [[0.175, 0.05, 0.05, 0.05, 0.02], [0.12, 0.095, 0.09, 0.07, 0.015], [0.05, 0.106, 0.106, 0.08, 0.005], [0, 0.092, 0.088, 0.078, 0], [-0.06, 0.092, 0.092, 0.078, -0.005], [-0.12, 0.078, 0.085, 0.066, -0.01], [-0.165, 0.045, 0.045, 0.04, -0.01]];
  s.plates(u => { const x = u * 6, i = Math.min(5, Math.floor(x)), f = x - i, m = (k: number) => lerp(T[i][k], T[i + 1][k], f); return { z: m(0), w: m(1), t: m(2), b: m(3), y: m(4) }; }, [0, 0.42, 0.68, 1], L(3, 2, 1), L(14, 8, 5), 0.09);
  if (on) for (const x of [-1, 1]) s.spike([x * 0.045, 0.055, -0.115], [x * 0.35, 0.75, -0.8], 0.085, 0.018, L(5, 3, 3), 1);
  s.mat = M.dark; if (hi) for (const x of [-1, 1]) for (const [a, b, c] of [[0.07, -0.03, 0.11], [0.08, -0.035, 0.03], [0.075, -0.035, -0.04]]) s.ball(x * a, b, c, 0.034, 0.036, 0.03, 7, 4, 0.55);
  // gastre : pétiole en écaille, puis cinq plaques qui s'emboîtent jusqu'à la pointe
  s.part = 1; if (on) { s.loft([{ z: 0.07, w: 0.02, t: 0.02, b: 0.02, ao: 0.4 }, { z: 0.03, w: 0.05, t: 0.075, b: 0.035, ao: 0.7, e: 1, hard: true }, { z: 0.0, w: 0.035, t: 0.035, b: 0.03, ao: 0.4 }, { z: -0.05, w: 0.04, t: 0.035, b: 0.035, ao: 0.25 }], L(8, 5, 4)); }
  s.mat = M.shell; const belly = (u: number) => Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.74)) ** 0.72;
  s.plates(u => ({ z: 0.005 - 0.455 * u, w: 0.186 * belly(u), t: 0.166 * belly(u), b: 0.15 * belly(u), y: 0.012 * Math.sin(u * 5) - 0.02 * u }), L([0, 0.34, 0.56, 0.74, 0.88, 1], [0, 0.36, 0.62, 0.84, 1], [0, 0.45, 0.75, 1]), L(4, 2, 1), L(20, 10, 6), 0.055);
  if (hi) for (let i = 0; i < 14; i++) { const u = [0.32, 0.53, 0.71][i % 3], a = 0.35 + (i / 13) * 2.45, w = belly(u); s.spike([Math.cos(a) * 0.186 * w, Math.sin(a) * 0.166 * w, 0.005 - 0.455 * u], [Math.cos(a), Math.sin(a), -0.9], 0.055, 0.0055, 3, 1); }
  // tête en cœur : nuque recouverte par un masque, sillon au milieu, joues
  s.part = 2; s.mat = M.shell; const heart: Shape = (p, a, r) => { if (r.w < 0.03) return; const up = Math.max(0, Math.sin(a)), mid = Math.exp(-((p[0] / 0.032) ** 2)), back = clamp((0.16 - p[2]) / 0.12, 0, 1); p[1] -= 0.03 * mid * up * back; p[2] += 0.028 * mid * up * back; };
  s.loft([{ z: -0.03, w: 0, t: 0, b: 0, y: 0.03, ao: 0.4 }, { z: -0.02, w: 0.075, t: 0.07, b: 0.06, y: 0.035, ao: 0.6 }, { z: 0.012, w: 0.128, t: 0.12, b: 0.095, y: 0.035 }, { z: 0.045, w: 0.15, t: 0.14, b: 0.108, y: 0.03, ao: 0.6 }], L(18, 9, 6), I4, heart);
  s.loft([{ z: 0.03, w: 0.148, t: 0.136, b: 0.106, y: 0.03, ao: 0.25 }, { z: 0.034, w: 0.168, t: 0.158, b: 0.12, y: 0.03, e: 1, hard: true }, ...(hi ? [{ z: 0.055, w: 0.172, t: 0.163, b: 0.124, y: 0.03, e: 0.25 }] : []), { z: 0.11, w: 0.172, t: 0.155, b: 0.125, y: 0.03 }, ...(on ? [{ z: 0.18, w: 0.152, t: 0.128, b: 0.115, y: 0.025 }] : []), { z: 0.235, w: 0.118, t: 0.092, b: 0.095, y: 0.012 }, { z: 0.275, w: 0.062, t: 0.045, b: 0.055, y: -0.005 }, { z: 0.288, w: 0, t: 0, b: 0, y: -0.01 }], L(18, 9, 6), I4, heart);
  if (on) { s.mat = M.dark; s.loft([{ z: 0.225, w: 0.082, t: 0.06, b: 0.05, y: -0.04, ao: 0.4 }, { z: 0.262, w: 0.078, t: 0.052, b: 0.045, y: -0.042, e: 0.8, hard: true }, { z: 0.3, w: 0.05, t: 0.03, b: 0.03, y: -0.05 }, { z: 0.31, w: 0, t: 0, b: 0, y: -0.05 }], L(12, 6, 4)); }
  for (const x of [-1, 1]) {
    s.part = 24; s.mat = M.eye; s.ball(x * 0.126, 0.075, 0.212, 0.07, 0.1, 0.09, L(18, 9, 5), L(12, 6, 3));
    if (!on) { s.part = 2; continue; }
    s.mat = M.shine; s.ball(x * 0.148, 0.118, 0.276, lod ? 0.032 : 0.028, lod ? 0.04 : 0.037, 0.024, L(10, 5, 4), L(7, 3, 2)); if (hi) s.ball(x * 0.124, 0.038, 0.296, 0.012, 0.016, 0.01, 7, 5);
    // arcade et poils du front : pièce 23, cachée sous un casque
    s.part = 23; s.mat = M.shell; const n = L(7, 4, 3); s.tube(Array.from({ length: n }, (_, i) => { const a = lerp(0.18, 2.75, i / (n - 1)), q = Math.sin((i / (n - 1)) * Math.PI); return [x * (0.142 + 0.012 * q), 0.075 + Math.sin(a) * 0.112, 0.205 + Math.cos(a) * 0.1] as P3; }), Array.from({ length: n }, (_, i) => 0.004 + 0.021 * Math.sin((i / (n - 1)) * Math.PI) ** 0.7), L(7, 4, 3), 1, 0.6);
    if (hi) for (const [a, b, c] of [[0.05, 0.17, 0.08], [0.09, 0.15, 0.13], [0.035, 0.145, 0.17]]) s.spike([x * a, b, c], [x * 0.35, 0.8, 0.25], 0.045, 0.005, 3, 1);
    s.part = 2;
  }
  // mandibules : faucilles dentées
  s.mat = M.dark;
  for (const x of [1, -1]) { s.part = x > 0 ? 3 : 4; mandible(s, x, lod); }
  // antennes : un bras, puis un chapelet de perles qui grossit vers le bout
  for (const k of [0, 1]) {
    s.part = 5 + k; s.loft([{ z: -0.01, w: 0.012, t: 0.012, b: 0.012, ao: 0.4 }, { z: 0.01, w: 0.018, t: 0.018, b: 0.018 }, { z: 0.15, w: 0.013, t: 0.013, b: 0.013 }, { z: 0.178, w: 0.02, t: 0.02, b: 0.02, e: 0.8 }], L(7, 4, 3), UP);
    s.part = 7 + k; const n = L(7, 3, 1), r = (u: number) => 0.012 + 0.012 * u * u;
    if (on) s.plates(u => ({ z: 0.285 * u, w: r(u), t: r(u), b: r(u) }), Array.from({ length: n + 1 }, (_, i) => i / n), 1, L(7, 4, 3), 0.24, UP); else s.tube([[0, 0, 0], [0, 0.285, 0]], [0.012, 0.022], 3);
    if (on) s.loft([{ z: 0.285, w: 0.024, t: 0.024, b: 0.024 }, { z: 0.31, w: 0, t: 0, b: 0, e: 0.6 }], L(7, 4, 3), UP);
  }
  // pattes : cuisse musclée et genouillère, tibia à piquants, tarse fin, deux griffes
  for (let k = 0; k < 6; k++) {
    s.part = 9 + k; const o = (z: number, r: number, ao = 1, e = 0, hard = false): Ring => ({ z, w: r, t: r, b: r, ao, e, hard });
    s.loft(L([o(-0.01, 0.016, 0.4), o(0.03, 0.028, 0.7), o(0.1, 0.037), o(0.19, 0.027), o(0.225, 0.02, 0.5, 0, true), o(0.228, 0.032, 1, 1), o(0.27, 0.034, 1, 0.5), o(0.288, 0.012)], [o(-0.01, 0.018, 0.5), o(0.1, 0.037), o(0.225, 0.021, 0.5), o(0.24, 0.033, 1, 0.8), o(0.285, 0.014)], [o(0, 0.024), o(0.1, 0.034), o(0.28, 0.02)]), L(8, 5, 3), UP);
    s.part = 15 + k; s.loft(L([o(-0.012, 0.012), o(0.012, 0.027, 0.8), o(0.05, 0.018, 0.7), o(0.15, 0.024), o(0.2, 0.029, 1, 0.9, true), o(0.203, 0.014, 0.35), o(0.31, 0.011), o(0.325, 0.017, 1, 0.4), o(0.342, 0.004)], [o(-0.01, 0.014), o(0.02, 0.026, 0.8), o(0.2, 0.027, 1, 0.8, true), o(0.203, 0.014, 0.4), o(0.342, 0.01)], [o(0, 0.022), o(0.2, 0.02), o(0.342, 0.006)]), L(7, 4, 3), UP);
    if (hi) for (const x of [-1, 1]) { s.spike([x * 0.017, 0.1, 0], [x, 0.7, 0], 0.036, 0.007, 3); s.spike([x * 0.02, 0.165, 0], [x, 0.7, 0], 0.042, 0.008, 3); s.spike([x * 0.008, 0.325, 0.004], [x * 0.8, 0.35, 0.8], 0.036, 0.008, 3); }
  }
  return s;
}

// ───── L'araignée ─────
// pièces : 0 tête et thorax, 1 abdomen, 2-3 crochets, 4-11 cuisses, 12-19 pattes, 20 couronne, 21 fourrure, 22 cornes de la tisseuse, 23 épines de la brute, 24 dards d'Arachna
// matières : 0 carapace · 1 œil · 2 crochet · 3 abdomen · 4 or · 5 cuisse · 6 patte
export function sculptSpider(lod: number): Sculpt {
  const s = new Sculpt(), hi = lod === 0, L = <T>(a: T, b: T) => (hi ? a : b);
  // carapace : bourrelets rayonnants, tête relevée, arcade froncée au-dessus des yeux
  s.part = 0; s.mat = 0; const rays: Shape = (p, a, r) => { const f = 1 - 0.075 * Math.abs(Math.sin(a * 3)) ** 5 * clamp((0.2 - r.z) / 0.2, 0, 1); p[0] *= f; p[1] *= f; };
  s.loft([{ z: -0.24, w: 0.05, t: 0.05, b: 0.05, ao: 0.3 }, { z: -0.2, w: 0.13, t: 0.09, b: 0.09, ao: 0.6 }, { z: -0.08, w: 0.215, t: 0.15, b: 0.14 }, { z: 0.05, w: 0.232, t: 0.172, b: 0.155 }, { z: 0.14, w: 0.205, t: 0.158, b: 0.145, ao: 0.6, e: 0.5, hard: true }, { z: 0.145, w: 0.178, t: 0.15, b: 0.13, ao: 0.35 }, { z: 0.21, w: 0.175, t: 0.182, b: 0.12, y: 0.01 }, { z: 0.29, w: 0.15, t: 0.165, b: 0.1, y: 0.01 }, { z: 0.335, w: 0.09, t: 0.1, b: 0.07, y: 0.01, ao: 0.7 }, { z: 0.35, w: 0, t: 0, b: 0, y: 0.01, ao: 0.6 }], L(24, 10), I4, rays);
  for (const x of [-1, 1]) {
    s.mat = 0; s.part = 0; s.tube([[x * 0.185, 0.1, 0.235], [x * 0.15, 0.158, 0.3], [x * 0.085, 0.16, 0.36], [x * 0.012, 0.115, 0.385]], [0.008, 0.028, 0.03, 0.012], L(7, 4), 1, 0.9);
    // palpes : deux petites pattes toujours en avant
    s.mat = 5; s.tube([[x * 0.1, -0.05, 0.25], [x * 0.145, 0.0, 0.38], [x * 0.14, -0.05, 0.46], [x * 0.115, -0.17, 0.49]], [0.024, 0.032, 0.03, 0.02], L(7, 4), 0.4); if (hi) s.ball(x * 0.113, -0.18, 0.49, 0.03, 0.035, 0.03, 7, 5, 0.8);
    s.mat = 1; s.ball(x * 0.07, 0.078, 0.325, 0.056, 0.056, 0.05, L(14, 7), L(9, 5)); s.ball(x * 0.142, 0.095, 0.275, 0.036, 0.036, 0.036, L(9, 5), L(6, 3)); if (hi) { s.ball(x * 0.045, 0.19, 0.27, 0.022, 0.022, 0.022, 7, 5); s.ball(x * 0.105, 0.187, 0.225, 0.02, 0.02, 0.02, 7, 5); }
    // crochets : mâchoire renflée, dague courbe
    s.part = x < 0 ? 2 : 3; s.mat = 0; s.tube([[0, 0.05, 0.02], [0, 0.0, 0.045], [0, -0.07, 0.045], [0, -0.1, 0.035]], [0.034, 0.062, 0.052, 0.03], L(9, 5), 0.4, 0.4); s.mat = 2; s.tube([[0, -0.085, 0.04], [0, -0.15, 0.055], [0, -0.225, 0.015]], [0.03, 0.021, 0], L(7, 4), 0.6);
  }
  // abdomen : replis en travers, fossettes par paires, filières à l'arrière
  s.part = 1; s.mat = 3; const n = L(17, 8), top = (z: number) => { const q = clamp((z + 0.34) / 0.42, -1, 1), e = Math.sqrt(1 - q * q) * (1 - 0.1 * q); return e; };
  s.loft(Array.from({ length: n + 1 }, (_, i) => { const u = i / n, z = -0.34 - 0.42 * Math.cos(u * Math.PI), e = top(z), k = 0.5 + 0.5 * Math.cos((z + 0.76) * 44.9), f = 1 - 0.045 * (1 - k) ** 2 * (hi ? 1 : 0); return { z, w: 0.345 * e * f, t: 0.325 * e * f, b: 0.27 * e, y: 0.09, ao: hi ? 0.62 + 0.38 * k : 1, e: hi ? 0.3 * k * k : 0 }; }), L(24, 11), I4,
    (p, a) => { if (!hi || Math.sin(a) < 0.3) return; for (const z of [-0.18, -0.34, -0.5]) { const d = ((Math.abs(p[0]) - 0.12) ** 2 + (p[2] - z) ** 2) / 0.0021; p[1] -= 0.028 * Math.exp(-d); } });
  s.mat = 0; for (const [x, y] of L([[-0.05, 0.03], [0.05, 0.03], [0, 0.1]], [[0, 0.05]])) s.spike([x, y, -0.72], [x * 2, y - 0.04, -1], 0.11, 0.035, L(6, 4), 0.6);
  // sur l'abdomen : point et direction de sa surface
  const on = (z: number, a: number): [P3, P3] => { const e = top(z); return [[Math.cos(a) * 0.34 * e, 0.09 + Math.sin(a) * 0.315 * e, z], [Math.cos(a), Math.sin(a), ((z + 0.34) / 0.42) * 1.1]]; };
  s.part = 21; s.mat = 3; const rows = L(7, 4);
  for (let r = 0; r < rows; r++) { const z = lerp(-0.06, -0.66, r / (rows - 1)), c = L(11, 6); for (let i = 0; i < c; i++) { const a = lerp(-0.25, Math.PI + 0.25, (i + (r % 2) * 0.5) / (c - 0.5)), [p, d] = on(z, a), j = Math.sin(r * 7.1 + i * 3.7); s.spike([p[0] * 0.97, p[1], p[2]], [d[0], d[1] + 0.1, d[2] - 1.05], L(0.13, 0.15) * (1 + 0.25 * j), L(0.026, 0.042), 3, 0.7); } }
  s.part = 22; for (const x of [-1, 1]) { s.spike([x * 0.17, 0.3, -0.2], [x * 0.55, 1, 0.15], 0.2, 0.1, L(8, 5), 1); if (hi) s.spike([x * 0.13, 0.34, -0.46], [x * 0.5, 1, -0.4], 0.1, 0.05, 6, 1); }
  s.part = 23; for (const x of [-1, 1]) for (const [z, a, l] of [[-0.14, 1.05, 0.17], [-0.33, 0.95, 0.2], [-0.52, 0.95, 0.16], [-0.34, 0.3, 0.13]]) { const [p, d] = on(z, x > 0 ? a : Math.PI - a); s.spike(p, d, l, 0.055, L(6, 4), 1, 0.25); }
  s.part = 24; for (const [z, l] of [[-0.02, 0.15], [-0.17, 0.22], [-0.52, 0.22], [-0.66, 0.16]]) for (const x of [-1, 1]) { const [p, d] = on(z, Math.PI / 2 - x * 0.42); s.spike(p, d, l, 0.04, L(6, 4), 1, 0.45); } for (const x of [-1, 1]) for (const z of [-0.2, -0.42]) { const [p, d] = on(z, x > 0 ? 0.12 : Math.PI - 0.12); s.spike(p, d, 0.17, 0.045, L(6, 4), 1, 0.3); }
  // pattes : manchons de poils évasés, au bord en dents de scie, puis une griffe
  const fringe: Shape = (p, _a, r) => { if (!r.e) return; const k = Math.floor((Math.atan2(p[1], p[0]) / TAU + 1) * L(10, 6)) % 2 ? 1.18 : 0.8; p[0] *= k; p[1] *= k; if (k > 1) p[2] += 0.03; };
  for (let l = 0; l < 8; l++) {
    s.part = 4 + l; s.mat = 5; s.plates(u => { const r = 0.05 - 0.012 * u; return { z: 0.52 * u - 0.01, w: r, t: r, b: r }; }, L([0, 0.36, 0.7, 1], [0, 0.5, 1]), L(2, 1), L(10, 6), 0.22, UP, fringe);
    s.part = 12 + l; s.ball(0, 0, 0, 0.046, 0.046, 0.046, L(8, 5), L(5, 3), 0.85, 0.5);
    s.mat = 6; s.plates(u => { const r = 0.042 * (1 - u) + 0.013 * u; return { z: 0.74 * u, w: r, t: r, b: r }; }, L([0, 0.26, 0.5, 0.72, 1], [0, 0.4, 1]), L(2, 1), L(10, 6), 0.24, UP, fringe);
    s.mat = 2; s.tube([[0, 0.73, 0], [0, 0.8, 0.004]], [0.013, 0], L(5, 3));
  }
  // la couronne d'Arachna
  s.part = 20; s.mat = 4; s.loft([{ z: -0.015, w: 0.118, t: 0.118, b: 0.118, ao: 0.5 }, { z: -0.01, w: 0.126, t: 0.126, b: 0.126, e: 1, hard: true }, { z: 0.01, w: 0.12, t: 0.12, b: 0.12 }, { z: 0.045, w: 0.124, t: 0.124, b: 0.124, e: 1, hard: true }, { z: 0.045, w: 0.09, t: 0.09, b: 0.09, ao: 0.3 }], L(20, 10), UP);
  for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6, x = Math.cos(a), z = Math.sin(a); s.mat = 4; s.spike([x * 0.112, 0.035, z * 0.112], [x * 0.25, 1, z * 0.25], 0.13, 0.04, 4, 1); if (hi) { s.mat = 1; s.ball(x * 0.144, 0.165, z * 0.144, 0.018, 0.018, 0.018, 6, 4); } }
  return s;
}
