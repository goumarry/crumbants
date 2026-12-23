// ─────────────────────────────────────────────────────────────
// Formes du terrain partagées par la simulation, la marche et le rendu :
// fourmilière, assiettes, zone de marche, hauteur de l'herbe.
// ─────────────────────────────────────────────────────────────
import { BLANKET, CAKE_POS, CAKE_R, CLEAR_CZ, CLEAR_R, NEST } from '../core/cfg';
import { smoothstep } from '../core/math';

export const NEST_DOME_R = 4.4, NEST_DOME_H = 2.4;

export function nestH(dx: number, dz: number): number {
  const r2 = dx * dx + dz * dz;
  if (r2 > 81) return 0;
  const r = Math.sqrt(r2);
  let h = 0;
  if (r < NEST_DOME_R) h = NEST_DOME_H * (1 - (r / NEST_DOME_R) ** 2) ** 0.75;
  const ring = 0.35 * Math.exp(-(((r - NEST_DOME_R - 0.4) / 0.7) ** 2)); // anneau de terre rejetée
  const hole = r < 1.1 ? -0.9 * (1 - r / 1.1) ** 2 : 0;                   // l'entonnoir du sommet
  return Math.max(0, h + ring + hole);
}

// Assiette de porcelaine : profil (rayon, hauteur) commun au rendu et à la marche
export const BOARD_H = 0.16;
const PW = 0.6;
export const ringOf = (k: number) => CAKE_R + k * PW;
export const PLATE_TOP: [number, number][] = [
  [CAKE_R - 1, BOARD_H - 0.01], [ringOf(0.6), BOARD_H - 0.01], [ringOf(1.2), 0.22], [ringOf(1.8), 0.36],
  [ringOf(2.4), 0.56], [ringOf(2.9), 0.76], [ringOf(3.25), 0.88], [ringOf(3.55), 0.93], [ringOf(3.85), 0.9],
  [ringOf(4.1), 0.78], [ringOf(4.3), 0.6], [ringOf(4.42), 0.38], [ringOf(4.46), 0.17], [ringOf(4.42), 0],
];
export const PLATE_OUTER_R = PLATE_TOP[PLATE_TOP.length - 2][0];

export function plateH(r: number): number {
  if (r <= PLATE_TOP[0][0]) return BOARD_H;
  for (let i = 1; i < PLATE_TOP.length - 1; i++) {
    const [r0, y0] = PLATE_TOP[i - 1], [r1, y1] = PLATE_TOP[i];
    if (r <= r1) return y0 + ((y1 - y0) * (r - r0)) / Math.max(1e-4, r1 - r0);
  }
  return 0;
}

// Relief des objets du décor : renseigné par props/field.ts une fois les modèles chargés
export const props = {
  height: (_x: number, _z: number) => 0,
  blocked: (_x: number, _z: number, _r: number) => false,
};

export function baseGroundAt(x: number, z: number): number {
  let g = nestH(x - NEST.x, z - NEST.z);
  for (const p of CAKE_POS) {
    const dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz;
    if (d2 < (CAKE_R + 4.6) ** 2) { const h = plateH(Math.sqrt(d2)); if (h > g) g = h; }
  }
  return g;
}
export const groundAt = (x: number, z: number) => Math.max(baseGroundAt(x, z), props.height(x, z));

export const edgeDist = (x: number, z: number) => Math.min(x - BLANKET.x0, BLANKET.x1 - x, z - BLANKET.z0, BLANKET.z1 - z);
export const clearDist = (x: number, z: number) => Math.hypot(x, z - CLEAR_CZ);
export const inClearing = (x: number, z: number) => clearDist(x, z) <= CLEAR_R;
export const inMoveArea = (x: number, z: number) => edgeDist(x, z) >= 0.6 || inClearing(x, z);

// Herbe rase dans la clairière du nid, puis un mur qui cache l'horizon
export function grassHeightAt(x: number, z: number): number {
  const e = -edgeDist(x, z);
  if (e <= 0) return 0;
  const rc = clearDist(x, z);
  if (rc <= CLEAR_R) return 0.6 + 1.6 * smoothstep(CLEAR_R - 12, CLEAR_R, rc);
  return Math.min(75, 2.2 + Math.max(0, Math.min(e, rc - CLEAR_R)) ** 1.3 * 0.62);
}
