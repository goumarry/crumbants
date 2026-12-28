// ─────────────────────────────────────────────────────────────
// Du gâteau en blocs à une surface LISSE (« surface nets »), par
// tranches de 16 × 16 colonnes. Code pur, exécuté dans un Web Worker :
// l'image ne saccade pas quand les ouvrières creusent.
// Les triangles sont rangés par colonne : ils servent aussi aux
// collisions exactes de la joueuse et de la caméra.
// ─────────────────────────────────────────────────────────────
import { AREA, BLOCKS, CAKE_R, CW, LAYERS, OFF } from '../core/cfg';
import { clamp } from '../core/math';
import { CAKE_H0, CAKE_HX } from '../sim/cake';

export const CHUNK = 16, NCH = Math.ceil(CW / CHUNK), LEVELS = 6;
// densité par palier de grignotage. Bloc vide : un peu de matière résiduelle, les galeries paraissent plus serrées.
const DENS = [0.28, ...Array.from({ length: LEVELS + 1 }, (_, l) => 0.56 + (0.44 * l) / LEVELS)];
export const levelOf = (v: number, cpv: number) => (v === 0 ? 0 : 1 + Math.min(LEVELS, Math.round((LEVELS * v) / cpv)));

export interface ChunkMesh {
  pos: Float32Array;        // repère du gâteau
  nor: Int8Array;           // × 4
  sh: Uint8Array;           // × 4 : occlusion, « sous terre », surface d'origine
  idx: Uint16Array | Uint32Array;
  cells: Uint32Array;       // début des triangles de chaque colonne (18 × 18 + 1)
}
export const CELLS = CHUNK + 2;

// Densité au centre du bloc (i, y, k)
export function density(level: Uint8Array, i: number, y: number, k: number): number {
  const inGrid = i >= 0 && k >= 0 && i < CW && k < CW, ox = i - OFF + 0.5, oz = k - OFF + 0.5;
  if (!inGrid) return y < LAYERS ? clamp(0.5 + 0.5 * (CAKE_R - Math.sqrt(ox * ox + oz * oz)), 0, 0.48) : 0;
  const c = i + k * CW, h = CAKE_H0[c];
  if (y >= LAYERS) return h > 0 ? clamp(0.5 + 0.5 * (CAKE_HX[c] - (y + 0.5)), 0, 0.48) : 0;
  if (y < 0) y = 0; // le gâteau continue jusqu'à l'assiette
  const l = level[c + y * AREA];
  if (l > 0 && l < LEVELS + 1) return DENS[l];
  // près de la surface d'origine, la densité devient la distance à la vraie forme : pente lisse, sans marches
  const rc2 = ox * ox + oz * oz;
  if ((h > 0 && y >= h - 2) || rc2 > (CAKE_R - 2.5) * (CAKE_R - 2.5)) {
    const f = 0.5 + 0.5 * Math.min((h > 0 ? CAKE_HX[c] : LAYERS) - (y + 0.5), CAKE_R - Math.sqrt(rc2));
    if (l === LEVELS + 1) return clamp(f, 0.52, 1.5);
    if (h === 0 || y >= h) return clamp(f, 0, 0.48);
  }
  return DENS[l];
}

// Densité interpolée en un point du repère du gâteau
export function densityAt(level: Uint8Array, x: number, y: number, z: number): number {
  const gi = x + OFF - 0.5, gy = y - 0.5, gk = z + OFF - 0.5, i = Math.floor(gi), j = Math.floor(gy), k = Math.floor(gk), fx = gi - i, fy = gy - j, fz = gk - k;
  let d = 0;
  for (let c = 0; c < 8; c++) {
    const a = c & 1, b = (c >> 1) & 1, e = c >> 2;
    d += (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (e ? fz : 1 - fz) * density(level, i + a, j + b, k + e);
  }
  return d;
}

const hash3 = (x: number, y: number, z: number, s: number) => { let h = (Math.imul(x + 97, 374761393) ^ Math.imul(y + 13, 668265263) ^ Math.imul(z + 53, 1274126177) ^ Math.imul(s, 982451653)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1103515245) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// hauteur exacte du dessus au rayon r
const shape = (r: number) => {
  let h = LAYERS * (1 + 0.05 * (1 - (r / CAKE_R) ** 2));
  if (r > CAKE_R - 4) h *= 1 - 0.45 * ((r - (CAKE_R - 4)) / 4);
  return Math.min(LAYERS, h);
};
const LW = CHUNK + 8, LH = LAYERS + 6, SX = 1, SZ = LW, SY = LW * LW, SIZE = SY * LH, PAD = 4, PY = 3;
const D = new Float32Array(SIZE), GR = new Float32Array(SIZE * 3), GOK = new Uint8Array(SIZE), VM = new Int32Array(SIZE);
let pos = new Float32Array(30000), nor = new Int8Array(40000), sh = new Uint8Array(40000), idx = new Uint32Array(60000);
let nv = 0, ni = 0;

function grad(o: number) {
  if (GOK[o]) return;
  GOK[o] = 1;
  let gx = 0, gy = 0, gz = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const w = (2 - Math.abs(a)) * (2 - Math.abs(b));
    let q = o + a * SY + b * SZ; gx += w * (D[q + SX] - D[q - SX]);
    q = o + a * SX + b * SZ; gy += w * (D[q + SY] - D[q - SY]);
    q = o + a * SX + b * SY; gz += w * (D[q + SZ] - D[q - SZ]);
  }
  GR[o * 3] = gx; GR[o * 3 + 1] = gy; GR[o * 3 + 2] = gz;
}

export function buildChunk(level: Uint8Array, n: number): ChunkMesh {
  const ci0 = (n % NCH) * CHUNK, ck0 = Math.floor(n / NCH) * CHUNK, ci1 = Math.min(CW, ci0 + CHUNK), ck1 = Math.min(CW, ck0 + CHUNK);
  const ox = ci0 - PAD, oz = ck0 - PAD;
  for (let y = 0; y < LH; y++) for (let z = 0; z < LW; z++) for (let x = 0; x < LW; x++) D[x + z * LW + y * SY] = density(level, x + ox, y - PY, z + oz);
  GOK.fill(0); VM.fill(-1);
  nv = 0; ni = 0;
  const colTop = (i: number, k: number) => { // plus haut bloc plein
    const c = i + k * CW; let t = LAYERS - 1;
    while (t >= 0 && level[c + t * AREA] === 0) t--;
    return t;
  };
  const cd = new Float32Array(8), OFFS = [0, SX, SY, SX + SY, SZ, SX + SZ, SY + SZ, SX + SY + SZ];

  const vertex = (ci: number, cy: number, ck: number): number => {
    const o = ci - ox + (ck - oz) * SZ + (cy + PY) * SY;
    if (VM[o] >= 0) return VM[o];
    for (let c = 0; c < 8; c++) cd[c] = D[o + OFFS[c]];
    let px = 0, py = 0, pz = 0, fy = 0, cnt = 0, fn = 0, low = false, high = false;
    for (let c = 0; c < 8; c++) for (let bit = 1; bit <= 4; bit <<= 1) {
      if (c & bit) continue;
      const c2 = c | bit, a = cd[c], b = cd[c2];
      if (a >= 0.5 === b >= 0.5) continue;
      const t = (0.5 - a) / (b - a), ay = (c >> 1) & 1;
      px += (c & 1) + (bit === 1 ? t : 0); py += ay + (bit === 2 ? t : 0); pz += (c >> 2) + (bit === 4 ? t : 0);
      cnt++;
      if (bit === 2) { if (a >= 0.5) { fy += ay + t; fn++; } }  // un sol : plein dessous, vide dessus
      else {
        const sc = a >= 0.5 ? c : c2, ec = a >= 0.5 ? c2 : c;
        if (sc & 2) { if (cd[sc & ~2] >= 0.5 && cd[ec & ~2] >= 0.5 && D[o + (sc & 1) * SX + 2 * SY + (sc >> 2) * SZ] < 0.5) low = true; }
        else if (cd[sc | 2] < 0.5) high = true;
      }
    }
    px /= cnt; py /= cnt; pz /= cnt;
    // sous un plafond, le sol est posé à sa vraie hauteur ; les marches de rampe sont adoucies
    if (fn > 0) {
      let cov = false;
      for (let q = 0; q < 4 && !cov; q++) { const i = ci + (q & 1), k = ck + (q >> 1); if (i >= 0 && k >= 0 && i < CW && k < CW && colTop(i, k) > cy + 1) cov = true; }
      if (cov) { py = fy / fn; if (low && !high) py += 0.5; else if (high && !low) py -= 0.5; }
    }
    const wx = ci + px - OFF + 0.5, wz = ck + pz - OFF + 0.5, wy = Math.max(0, cy + py + 0.5);
    let nx = 0, ny = 0, nz = 0;
    const cpy = clamp(py, 0, 1);
    for (let c = 0; c < 8; c++) {
      const w = (c & 1 ? px : 1 - px) * (c & 2 ? cpy : 1 - cpy) * (c & 4 ? pz : 1 - pz), g = o + OFFS[c];
      grad(g);
      nx -= GR[g * 3] * w; ny -= GR[g * 3 + 1] * w; nz -= GR[g * 3 + 2] * w;
    }
    let l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-6) { nx = 0; ny = 1; nz = 0; l = 1; }
    nx /= l; ny /= l; nz /= l;
    // occlusion : part de matière dans le voisinage 4 × 4 × 4
    let s = 0;
    for (let a = -1; a <= 2; a++) for (let b = -1; b <= 2; b++) { const q = o + a * SY + b * SZ; for (let c = -1; c <= 2; c++) if (D[q + c] > 0.5) s++; }
    const ao = 1 - clamp((s / 64 - 0.42) / 0.4, 0, 1) * 0.62;
    // « sous terre » : y a-t-il du gâteau au-dessus ?
    let cov = 0;
    const sx = wx + nx * 0.7 + OFF, sy = wy + ny * 0.7, sz = wz + nz * 0.7 + OFF;
    for (let q = 0; q < 4; q++) {
      const i = Math.floor(sx + (q & 1 ? 0.45 : -0.45)), k = Math.floor(sz + (q & 2 ? 0.45 : -0.45));
      if (i >= 0 && k >= 0 && i < CW && k < CW && colTop(i, k) + 1 > sy + 0.3) cov++;
    }
    // surface d'origine (jamais croquée) : dorure et décor ; sinon l'intérieur du gâteau
    let top = 255;
    for (let c = 0; c < 8; c++) {
      const i = ci + (c & 1), y = cy + ((c >> 1) & 1), k = ck + (c >> 2);
      if (i < 0 || k < 0 || i >= CW || k >= CW || y < 0 || y >= LAYERS) continue;
      const q = i + k * CW;
      if (CAKE_H0[q] > y && level[q + y * AREA] < LEVELS + 1) { top = 0; break; }
    }
    // surface intacte : on la pose sur la forme exacte (révolution), sans les ondulations de la grille
    let vx = wx, vy = wy, vz = wz;
    if (top) {
      const r = Math.sqrt(wx * wx + wz * wz), ux = wx / r, uz = wz / r, e = 0.05, hr = shape(r), dTop = Math.abs(hr - wy), dSide = Math.abs(CAKE_R - r);
      const sl = (shape(r + e) - shape(r - e)) / (2 * e), sn = Math.sqrt(1 + sl * sl), k = clamp((dTop - dSide) / 1.2 + 0.5, 0, 1);
      if (r > 2 && wy > 0.6) {
        if (dSide < dTop && dSide < 0.8 && wy < hr) { vx = ux * CAKE_R; vz = uz * CAKE_R; } else if (dTop < 0.8) vy = Math.min(hr, 12);
      } else if (dSide < 0.8 && wy <= 0.6) { vx = ux * CAKE_R; vz = uz * CAKE_R; }
      if (r > 2) {
        nx = (ux * k) + (-sl * ux / sn) * (1 - k); ny = (1 - k) / sn; nz = (uz * k) + (-sl * uz / sn) * (1 - k);
        l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
      }
    }
    // mie croquée : la surface est irrégulière, comme arrachée (le sol des galeries reste marchable)
    if (!top) {
      const h1 = hash3(ci, cy, ck, 1) - 0.5, h2 = hash3(ci, cy, ck, 2) - 0.5, h3 = hash3(ci, cy, ck, 3) - 0.5, floor = ny > 0.6 ? 1 : 0;
      vx += h1 * 0.34; vz += h2 * 0.34; if (vy > 0.1) vy += h3 * (floor ? 0.09 : 0.32);
      nx += h1 * 0.5; nz += h2 * 0.5; ny += h3 * 0.3; l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
    }
    if ((nv + 1) * 4 > nor.length) {
      const p = new Float32Array(pos.length * 2), a = new Int8Array(nor.length * 2), b = new Uint8Array(sh.length * 2);
      p.set(pos); a.set(nor); b.set(sh); pos = p; nor = a; sh = b;
    }
    if ((nv + 1) * 3 > pos.length) { const p = new Float32Array(pos.length * 2); p.set(pos); pos = p; }
    pos[nv * 3] = vx; pos[nv * 3 + 1] = vy; pos[nv * 3 + 2] = vz;
    nor[nv * 4] = nx * 127; nor[nv * 4 + 1] = ny * 127; nor[nv * 4 + 2] = nz * 127;
    sh[nv * 4] = ao * 255; sh[nv * 4 + 1] = cov * 63.75; sh[nv * 4 + 2] = top; sh[nv * 4 + 3] = 255;
    return (VM[o] = nv++);
  };
  const quad = (a: number, b: number, c: number, d: number, solidFirst: boolean) => {
    if (ni + 6 > idx.length) { const t = new Uint32Array(idx.length * 2); t.set(idx); idx = t; }
    if (solidFirst) { idx[ni++] = a; idx[ni++] = b; idx[ni++] = c; idx[ni++] = a; idx[ni++] = c; idx[ni++] = d; }
    else { idx[ni++] = a; idx[ni++] = c; idx[ni++] = b; idx[ni++] = a; idx[ni++] = d; idx[ni++] = c; }
  };
  const iLo = ci0 === 0 ? -1 : ci0, kLo = ck0 === 0 ? -1 : ck0, cells = new Uint32Array(CELLS * CELLS + 1);
  let q = 0;
  for (let kk = 0; kk < CELLS; kk++) for (let ii = 0; ii < CELLS; ii++) {
    cells[q++] = ni;
    const i = ci0 - 1 + ii, k = ck0 - 1 + kk;
    if (i < iLo || k < kLo || i >= ci1 || k >= ck1) continue;
    for (let y = -1; y < LAYERS; y++) {
      const o = i - ox + (k - oz) * SZ + (y + PY) * SY, in0 = D[o] >= 0.5;
      if (y >= 0 && in0 !== D[o + SX] >= 0.5) quad(vertex(i, y - 1, k - 1), vertex(i, y, k - 1), vertex(i, y, k), vertex(i, y - 1, k), in0);
      if (in0 !== D[o + SY] >= 0.5) quad(vertex(i - 1, y, k - 1), vertex(i - 1, y, k), vertex(i, y, k), vertex(i, y, k - 1), in0);
      if (y >= 0 && in0 !== D[o + SZ] >= 0.5) quad(vertex(i - 1, y - 1, k), vertex(i, y - 1, k), vertex(i, y, k), vertex(i - 1, y, k), in0);
    }
  }
  cells[q] = ni;
  return { pos: pos.slice(0, nv * 3), nor: nor.slice(0, nv * 4), sh: sh.slice(0, nv * 4), idx: nv < 65536 ? new Uint16Array(idx.subarray(0, ni)) : idx.slice(0, ni), cells };
}
export { BLOCKS };
