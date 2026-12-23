// Arbre de boîtes englobantes sur une soupe de triangles (positions monde, 9 flottants par triangle).
// Sert aux collisions exactes avec le décor, à la caméra et au précalcul d'occlusion.
export class BVH {
  readonly tris: Float32Array;         // triangles réordonnés
  private readonly box: Float32Array;  // 6 par nœud
  private readonly info: Int32Array;   // 2 par nœud : feuille → (début, nombre) ; interne → (enfant droit, 0)
  private n = 0;
  private readonly stack = new Int32Array(64);

  constructor(src: Float32Array, private readonly leaf = 4) {
    const nt = src.length / 9, idx = new Uint32Array(nt), cen = new Float32Array(nt * 3);
    for (let t = 0; t < nt; t++) { idx[t] = t; for (let a = 0; a < 3; a++) cen[t * 3 + a] = (src[t * 9 + a] + src[t * 9 + 3 + a] + src[t * 9 + 6 + a]) / 3; }
    this.box = new Float32Array(Math.max(1, nt * 2) * 6);
    this.info = new Int32Array(Math.max(1, nt * 2) * 2);
    if (nt) this.split(src, idx, cen, 0, nt);
    this.tris = new Float32Array(src.length);
    for (let t = 0; t < nt; t++) for (let q = 0; q < 9; q++) this.tris[t * 9 + q] = src[idx[t] * 9 + q];
  }

  private split(src: Float32Array, idx: Uint32Array, cen: Float32Array, a: number, b: number) {
    const id = this.n++, B = this.box, o = id * 6;
    let cx0 = Infinity, cy0 = Infinity, cz0 = Infinity, cx1 = -Infinity, cy1 = -Infinity, cz1 = -Infinity;
    B[o] = B[o + 1] = B[o + 2] = Infinity; B[o + 3] = B[o + 4] = B[o + 5] = -Infinity;
    for (let q = a; q < b; q++) {
      const t = idx[q] * 9, c = idx[q] * 3;
      for (let v = 0; v < 9; v++) { const x = src[t + v], k = v % 3; if (x < B[o + k]) B[o + k] = x; if (x > B[o + 3 + k]) B[o + 3 + k] = x; }
      if (cen[c] < cx0) cx0 = cen[c]; if (cen[c] > cx1) cx1 = cen[c];
      if (cen[c + 1] < cy0) cy0 = cen[c + 1]; if (cen[c + 1] > cy1) cy1 = cen[c + 1];
      if (cen[c + 2] < cz0) cz0 = cen[c + 2]; if (cen[c + 2] > cz1) cz1 = cen[c + 2];
    }
    if (b - a <= this.leaf) { this.info[id * 2] = a; this.info[id * 2 + 1] = b - a; return; }
    const ex = cx1 - cx0, ey = cy1 - cy0, ez = cz1 - cz0, ax = ex > ey && ex > ez ? 0 : ey > ez ? 1 : 2;
    const mid = (a + b) >> 1;
    // médiane par sélection rapide
    let lo = a, hi = b - 1;
    while (lo < hi) {
      const p = cen[idx[(lo + hi) >> 1] * 3 + ax];
      let i = lo, j = hi;
      while (i <= j) {
        while (cen[idx[i] * 3 + ax] < p) i++;
        while (cen[idx[j] * 3 + ax] > p) j--;
        if (i <= j) { const t = idx[i]; idx[i] = idx[j]; idx[j] = t; i++; j--; }
      }
      if (mid <= j) hi = j; else if (mid >= i) lo = i; else break;
    }
    this.split(src, idx, cen, a, mid);
    this.info[id * 2] = this.n; this.info[id * 2 + 1] = 0;
    this.split(src, idx, cen, mid, b);
  }

  // Triangles dont la boîte touche celle donnée ; f reçoit le décalage du triangle dans `tris`
  query(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, f: (o: number) => void) {
    if (!this.n) return;
    const B = this.box, T = this.tris, st = this.stack;
    let sp = 0; st[sp++] = 0;
    while (sp) {
      const id = st[--sp], o = id * 6;
      if (B[o] > x1 || B[o + 3] < x0 || B[o + 1] > y1 || B[o + 4] < y0 || B[o + 2] > z1 || B[o + 5] < z0) continue;
      const c = this.info[id * 2 + 1], a = this.info[id * 2];
      if (!c) { st[sp++] = id + 1; st[sp++] = a; continue; }
      for (let t = a; t < a + c; t++) {
        const q = t * 9;
        if (Math.max(T[q], T[q + 3], T[q + 6]) < x0 || Math.min(T[q], T[q + 3], T[q + 6]) > x1 || Math.max(T[q + 1], T[q + 4], T[q + 7]) < y0
          || Math.min(T[q + 1], T[q + 4], T[q + 7]) > y1 || Math.max(T[q + 2], T[q + 5], T[q + 8]) < z0 || Math.min(T[q + 2], T[q + 5], T[q + 8]) > z1) continue;
        f(q);
      }
    }
  }

  // Premier contact du rayon (deux faces) : distance, -1 si rien ; `hit` = décalage du triangle touché
  hit = -1;
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, any = false): number {
    this.hit = -1;
    if (!this.n) return -1;
    const B = this.box, st = this.stack, ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
    let best = max, sp = 0; st[sp++] = 0;
    while (sp) {
      const id = st[--sp], o = id * 6;
      const tx0 = (B[o] - ox) * ix, tx1 = (B[o + 3] - ox) * ix, ty0 = (B[o + 1] - oy) * iy, ty1 = (B[o + 4] - oy) * iy, tz0 = (B[o + 2] - oz) * iz, tz1 = (B[o + 5] - oz) * iz;
      const t0 = Math.max(Math.min(tx0, tx1), Math.min(ty0, ty1), Math.min(tz0, tz1), 0), t1 = Math.min(Math.max(tx0, tx1), Math.max(ty0, ty1), Math.max(tz0, tz1), best);
      if (!(t0 <= t1)) continue;
      const c = this.info[id * 2 + 1], a = this.info[id * 2];
      if (!c) { st[sp++] = a; st[sp++] = id + 1; continue; }
      for (let t = a; t < a + c; t++) {
        const d = rayTri(this.tris, t * 9, ox, oy, oz, dx, dy, dz);
        if (d >= 0 && d < best) { best = d; this.hit = t * 9; if (any) return d; }
      }
    }
    return this.hit < 0 ? -1 : best;
  }
}

export function rayTri(T: Float32Array, q: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number {
  const ax = T[q], ay = T[q + 1], az = T[q + 2];
  const e1x = T[q + 3] - ax, e1y = T[q + 4] - ay, e1z = T[q + 5] - az, e2x = T[q + 6] - ax, e2y = T[q + 7] - ay, e2z = T[q + 8] - az;
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
  if (det > -1e-12 && det < 1e-12) return -1;
  const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return -1;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return -1;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return t >= 0 ? t : -1;
}
