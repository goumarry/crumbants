// ─────────────────────────────────────────────────────────────
// Formes du terrain partagées par la simulation, la marche et le rendu :
// fourmilière, assiettes, zone de marche, hauteur de l'herbe.
// ─────────────────────────────────────────────────────────────
import { BEES, BLANKET, BURROWS, CAKE_POS, CAKE_R, CAVE, CLEAR_CZ, CLEAR_R, GLADE, MANAGER, NEST, NEST_DOCKS } from '../core/cfg';
import { smoothstep } from '../core/math';

// ───── Fourmilière : une butte de terre et d'aiguilles, irrégulière, adossée à une vieille souche ─────
export const STUMP = { x: 3.35, z: 3.55, r: 1.3, h: 5.3 }; // relative au centre du nid
const hash = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
export const noise2 = (x: number, y: number) => { const i = Math.floor(x), k = Math.floor(y), u = x - i, v = y - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = hash(i, k), g = hash(i, k + 1); return h + (hash(i + 1, k) - h) * a + (g + (hash(i + 1, k + 1) - g) * a - h - (hash(i + 1, k) - h) * a) * b; };
// buttes secondaires : x, z, rayon, hauteur
const LOBES = [[-2.35, 1.15, 2.5, 2.9], [1.75, 1.95, 2.9, 3.6], [-1.35, -2.15, 1.9, 1.6], [2.6, -1.35, 1.8, 1.35]];
// là où les tunnels des guichets entrent dans la butte : la terre descend et recouvre leur bout
const JOINTS = NEST_DOCKS.map(d => ({ ox: d.ox, oz: d.oz, s: d.ox ? d.z + 0.5 - NEST.z : d.x + 0.5 - NEST.x }));
export function nestSoil(dx: number, dz: number): number {
  const r = Math.sqrt(dx * dx + dz * dz);
  if (r > 7.4) return 0;
  const a = Math.atan2(dz, dx), n = noise2(dx * 1.3 + 7, dz * 1.3 + 3) - 0.5, f = noise2(dx * 3.7 + 1, dz * 3.7 + 9) - 0.5;
  // cône à pente d'éboulis : raide en haut, évasé au pied
  const R = 4.7 * (1 + 0.09 * Math.sin(2 * a + 0.7) + 0.06 * Math.sin(3 * a + 2.1) + 0.035 * Math.sin(7 * a)), t = Math.min(1, r / R), cone = (rr: number, h: number) => (rr >= 1 ? 0 : h * (0.72 * (1 - rr) ** 1.25 + 0.28 * (1 - rr * rr) ** 2));
  let h = cone(t, 4.7);
  for (const [x, z, q, k] of LOBES) { const v = cone(Math.hypot(dx - x, dz - z) / q, k), d = h - v; h = (h + v + Math.sqrt(d * d + 0.09)) / 2 - 0.15 * Math.max(0, 1 - (h + v)); }
  for (const j of JOINTS) {
    const k = dx * j.ox + dz * j.oz, s = (j.ox ? dz : dx) - j.s; if (k < 1 || k > 5.1 || Math.abs(s) > 2.2) continue;
    const v = 1.85 * smoothstep(5.1, 3.7, k) * smoothstep(1, 2.4, k) * (1 - (s / 2.2) ** 2) ** 1.4, d = h - v; h = (h + v + Math.sqrt(d * d + 0.09 * Math.min(1, v))) / 2 - 0.15 * Math.max(0, 1 - (h + v)) * Math.min(1, v);
  }
  // ravines creusées par les pluies, bosses
  const gully = Math.abs(Math.sin(a * 4.5 + 1.3 * Math.sin(r * 0.9) + n * 1.6)), body = Math.min(1, h * 1.4) * smoothstep(0.7, 2, r);
  h += body * (0.3 * n + 0.1 * f - 0.24 * (1 - gully) ** 3) + 0.1 * smoothstep(7.2, 4.6, r) * (0.6 + n);
  if (r < 1.25) h -= 1.25 * (1 - (r / 1.25) ** 2) ** 1.5;      // le puits du sommet
  return Math.max(0, h) * smoothstep(7.4, 6.3, r);
}
export function nestH(dx: number, dz: number): number {
  const s = Math.hypot(dx - STUMP.x, dz - STUMP.z);
  const h = nestSoil(dx, dz);
  return s < STUMP.r ? Math.max(h, STUMP.h - 0.35 * noise2(dx * 2.2, dz * 2.2)) : h;
}

// ───── Terriers : une butte creusée d'un porche, tourné vers la fourmilière ─────
export const burrows = BURROWS.map(b => {
  const dx = NEST.x - b.x, dz = NEST.z - b.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
  return { ...b, ux, uz, yaw: Math.atan2(ux, uz), mx: b.x + ux * 5.4, mz: b.z + uz * 5.4 }; // (mx, mz) : le seuil
});
export const BURROW_R = 5, BURROW_MOUTH = 1.4; // rayon de la butte ; distance du porche au centre
// f : vers le nid, s : de côté
export function burrowLocal(f: number, s: number): number {
  const r = Math.hypot(f, s); if (r >= BURROW_R) return 0;
  const n = noise2(f * 1.1 + 11, s * 1.1 + 5) - 0.5, m = noise2(f * 3.1 + 2, s * 3.1 + 8) - 0.5, k = 1 - (r / BURROW_R) ** 2;
  return Math.max(0, 3.3 * k ** 1.35 + (0.75 * n + 0.22 * m) * Math.min(1, k * 2.5)) * Math.max(smoothstep(1.45, 2.5, Math.abs(s)), smoothstep(BURROW_MOUTH, BURROW_MOUTH - 0.6, f));
}
export function burrowH(x: number, z: number): number {
  if (z < 46) return 0;
  for (const b of burrows) { const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz < BURROW_R * BURROW_R) return burrowLocal(dx * b.ux + dz * b.uz, dx * b.uz - dz * b.ux); }
  return 0;
}
export const nearestBurrow = (x: number, z: number) => burrows.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));

// ───── La grotte d'Arachna : une grande butte rocheuse, percée d'une galerie où l'on peut entrer ─────
// f : vers le nid (-z), s : de côté (+x). Entrée en f = CAVE_MOUTH, fond noir en f = CAVE_END.
export const CAVE_RF = 10, CAVE_RS = 15, CAVE_MOUTH = 4.5, CAVE_END = -5, CAVE_W = 5.4, CAVE_H = 8;
// dessus de la butte, toit de la galerie compris ; devant l'entrée, le passage est ouvert
export function caveShell(f: number, s: number): number {
  const k = 1 - (f / CAVE_RF) ** 2 - (s / CAVE_RS) ** 2; if (k <= 0) return 0;
  const n = noise2(f * 0.42 + 31, s * 0.42 + 17) - 0.5, m = Math.abs(noise2(f * 1.05 + 4, s * 1.05 + 23) - 0.5), q = noise2(f * 2.7 + 9, s * 2.7 + 1) - 0.5;
  return Math.max(0, 12.4 * k ** 0.72 + (3.4 * n - 2.4 * m + 0.5 * q) * Math.min(1, k * 3)) * Math.max(smoothstep(CAVE_W, CAVE_W + 1.7, Math.abs(s)), smoothstep(CAVE_MOUTH + 0.2, CAVE_MOUTH - 1, f));
}
export const caveTop = (x: number, z: number) => (z < CAVE.z - CAVE_RF ? 0 : caveShell(CAVE.z - z, x - CAVE.x));
// ce que la caméra ne perce jamais : le nid, les terriers, la grotte (sauf vue de l'entrée, où l'on regarde dedans)
// les petits tunnels des guichets, du seuil jusqu'à la butte
const dockTop = (x: number, z: number) => { for (const d of NEST_DOCKS) { const a = (d.x + 0.5 - x) * d.ox + (d.z + 0.5 - z) * d.oz, s = Math.abs((x - d.x - 0.5) * d.oz) + Math.abs((z - d.z - 0.5) * d.ox); if (a > 0.5 && a < 4 && s < 1.2) return 1.5; } return 0; };
export const moundTop = (x: number, z: number, den: boolean) => (z < 46 ? 0 : Math.max(dockTop(x, z), nestH(x - NEST.x, z - NEST.z), burrowH(x, z), den ? 0 : caveTop(x, z)));
export const atCave = (x: number, z: number) => Math.abs(x - CAVE.x) < CAVE_W - 0.8 && z > CAVE.z - CAVE_RF - 2;
// le sol où l'on marche : plat dans la galerie
const caveH = (x: number, z: number) => (Math.abs(x - CAVE.x) < CAVE_W - 0.2 && z < CAVE.z - CAVE_END ? 0 : caveTop(x, z));
const inCave = (x: number, z: number) => Math.abs(x - CAVE.x) < CAVE_W - 1 && z > CAVE.z - CAVE_RF && z < CAVE.z - CAVE_END - 1.6;

// Terre battue : la cour du nid, ses deux sentiers, et le parvis des terriers (0 = herbe, 1 = terre).
// Le même calcul existe dans le sol affiché (render/zones.ts).
export const YARD_R = 9.6;
export const PATHS = [[NEST.x, NEST.z - 6, NEST.x, BLANKET.z1, 1.7], [NEST.x + 5, NEST.z - 5, MANAGER.x, MANAGER.z - 0.6, 2.7], [NEST.x - 5, NEST.z - 5, BEES[0].x, BEES[0].z - 0.4, 2.7], [NEST.x, NEST.z + 7, CAVE.x, CAVE.z - 6, 3.2]];
export function bareAt(x: number, z: number): number {
  let d = Math.hypot(x - NEST.x, z - NEST.z) - YARD_R;
  for (const [ax, az, bx, bz, w] of PATHS) { const ux = bx - ax, uz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz))); d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t) - w); }
  for (const b of burrows) {
    const dx = x - b.x, dz = z - b.z, f = dx * b.ux + dz * b.uz, s = Math.abs(dx * b.uz - dz * b.ux);
    d = Math.min(d, Math.hypot(dx, dz) - 6.2, Math.max(s - 1.9 + 0.11 * f, -f, f - 15)); // parvis, puis la piste qui file vers le nid
  }
  d = Math.min(d, (Math.hypot((x - CAVE.x) / (CAVE_RS + 1.2), (z - CAVE.z) / (CAVE_RF + 1.2)) - 1) * CAVE_RF);
  return smoothstep(0.7, -0.5, d + (noise2(x * 0.9, z * 0.9) - 0.5) * 1.6);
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
  let g = nestH(x - NEST.x, z - NEST.z) || burrowH(x, z) || caveH(x, z);
  for (const p of CAKE_POS) {
    const dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz;
    if (d2 < (CAKE_R + 4.6) ** 2) { const h = plateH(Math.sqrt(d2)); if (h > g) g = h; }
  }
  return g;
}
export const groundAt = (x: number, z: number) => Math.max(baseGroundAt(x, z), props.height(x, z));

export const edgeDist = (x: number, z: number) => Math.min(x - BLANKET.x0, BLANKET.x1 - x, z - BLANKET.z0, BLANKET.z1 - z);
export const clearDist = (x: number, z: number) => Math.min(Math.hypot(x, z - CLEAR_CZ), Math.hypot(x - GLADE.x, z - GLADE.z) + CLEAR_R - GLADE.r); // au bord des deux clairières : CLEAR_R
export const inClearing = (x: number, z: number) => clearDist(x, z) <= CLEAR_R;
export const inMoveArea = (x: number, z: number) => edgeDist(x, z) >= 0.6 || (inClearing(x, z) ? z < CAVE.z - CAVE_RF || caveH(x, z) < 1 : inCave(x, z));

// Herbe rase dans la clairière du nid, puis un mur qui cache l'horizon
export function grassHeightAt(x: number, z: number): number {
  const e = -edgeDist(x, z);
  if (e <= 0) return 0;
  const rc = clearDist(x, z);
  if (rc <= CLEAR_R) return 0.6 + 1.6 * smoothstep(CLEAR_R - 12, CLEAR_R, rc);
  return Math.min(75, 2.2 + Math.max(0, Math.min(e, rc - CLEAR_R)) ** 1.3 * 0.62);
}
