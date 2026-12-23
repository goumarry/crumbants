// ─────────────────────────────────────────────────────────────
// Galeries des ouvrières : un réseau 3D de « macro-cases » de
// 2 × 2 colonnes et 2 couches. Macro-case m = I + K·MW + y·MA
// (y = couche du sol). Les fourmis marchent en leur centre.
// Règles : pas de salle, la croûte n'est jamais percée, pas de
// fenêtre sur les flancs au-dessus de la couche 2, et rien ne doit
// s'écrouler. Si plus rien n'est creusable, les règles
// s'assouplissent jusqu'à l'« enragement » du gâteau.
// ─────────────────────────────────────────────────────────────
import { AREA, BLOCKS, CAKE_R, CW, LAYERS, SUPPORT } from '../core/cfg';
import { TAU, clamp, dist3, v3, wrapPi, type V3 } from '../core/math';
import { CAKE_H0, CakeBase, idxI, idxK, idxY, spread } from './cake';
import { door, type P2 } from './layout';
import { BOARD_H } from './terrain';
import type { Worker } from './workers';

export interface DigStep {
  from: number; to: number; dir: number;
  cake: number;            // gâteau auquel appartiennent les indices
  r: number[];             // blocs à vider, dans l'ordre
  via?: number[];          // (évasion) cases vides à traverser avant d'atteindre from
}

export const MW = CW / 2, MA = MW * MW, MN = MA * LAYERS;
const DI = [1, -1, 0, 0], DK = [0, 0, 1, -1];

// Tables : 4 colonnes par macro-colonne, 8 blocs par macro-case (-1 : hors du gâteau), cases d'assiette, entrées
const COLS = new Int32Array(MA * 4), BLK = new Int32Array(MN * 8), PLATE = new Uint8Array(MA), EDGES: number[] = [];
for (let m = 0; m < MN; m++) {
  const r = m % MA, I = r % MW, K = (r / MW) | 0, y = (m / MA) | 0;
  for (let q = 0; q < 4; q++) {
    const c = 2 * I + (q & 1) + (2 * K + (q >> 1)) * CW;
    if (m < MA) COLS[m * 4 + q] = c;
    BLK[m * 8 + q] = c + y * AREA;
    BLK[m * 8 + 4 + q] = y + 1 < LAYERS ? c + (y + 1) * AREA : -1;
  }
}
for (let m = 0; m < MA; m++) PLATE[m] = [0, 1, 2, 3].every(q => CAKE_H0[COLS[m * 4 + q]] === 0) ? 1 : 0;
for (let m = 0; m < MA; m++) {
  if (!PLATE[m]) continue;
  const I = m % MW, K = (m / MW) | 0;
  for (let d = 0; d < 4; d++) {
    const i = I + DI[d], k = K + DK[d];
    if (i >= 0 && k >= 0 && i < MW && k < MW && !PLATE[i + k * MW]) { EDGES.push(m); break; }
  }
}
const isPlate = (m: number) => m < MA && PLATE[m] === 1;
const mI = (m: number) => (m % MA) % MW, mK = (m: number) => ((m % MA) / MW) | 0, mY = (m: number) => (m / MA) | 0;

// Tas binaire (clé flottante, valeur entière) réutilisé pour toutes les cartes
let hk = new Float32Array(4096), hv = new Int32Array(4096), hn = 0;
function push(k: number, v: number) {
  if (hn === hk.length) { const a = new Float32Array(hn * 2), b = new Int32Array(hn * 2); a.set(hk); b.set(hv); hk = a; hv = b; }
  let i = hn++;
  while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; }
  hk[i] = k; hv[i] = v;
}
let popK = 0;
function pop(): number {
  const v = hv[0]; popK = hk[0];
  const k = hk[--hn], w = hv[hn];
  let i = 0;
  for (;;) {
    let c = 2 * i + 1;
    if (c >= hn) break;
    if (c + 1 < hn && hk[c + 1] < hk[c]) c++;
    if (hk[c] >= k) break;
    hk[i] = hk[c]; hv[i] = hv[c]; i = c;
  }
  hk[i] = k; hv[i] = w;
  return v;
}

// Voisins praticables (remplis par movesM)
const mvN = new Int32Array(12), mvC = new Float32Array(12);
const stCache = new Uint8Array(MN); // 0 inconnu, 1 praticable, 2 non (le temps d'un calcul de carte)

class GalleryMap {
  time = -10; gen = -1;
  readonly dist = new Float32Array(MN).fill(Infinity);
  readonly par = new Int32Array(MN).fill(-1);
  readonly root = new Int32Array(MN);      // entrée par laquelle on arrive
  readonly order = new Int32Array(MN);
  count = 0;
  readonly seen = new Uint8Array(MA);      // entrée visible en ligne droite depuis le point de départ
}

type Kind = 'F' | 'U' | 'D';

export class CakeSim extends CakeBase {
  private gal: GalleryMap | null = null;
  private galDirty = true;
  private galGen = 0;
  private galFrom = new Map<number, GalleryMap>();
  private reserved = new Set<number>();
  private dead = new Map<number, number>();
  private failSince = -1;
  private rubble: { from: number; d: number; kind: Kind }[] = [];
  private rubbleT = -1;

  get enraged() { return this.relax >= 2; }
  protected markGal() { this.galDirty = true; this.galGen = (this.galGen ?? 0) + 1; }
  reset() {
    this.relax = 0; this.found = this.feveHint = false; this.unlocked = this.index === 0;
    this.gal = null; this.galFrom.clear(); this.reserved.clear(); this.dead.clear(); this.failSince = this.rubbleT = -1; this.rubble.length = 0;
    this.cake.fill(0); this.init();
  }
  invalidateGalleries() { this.markGal(); }

  mpos(m: number): V3 {
    const y = mY(m);
    return v3(2 * mI(m) - this.ix + 1, y === 0 ? BOARD_H : y, 2 * mK(m) - this.iz + 1);
  }
  mAt(p: V3): number {
    const I = Math.floor((p.x + this.ix) / 2), K = Math.floor((p.z + this.iz) / 2), y = Math.round(p.y < 0.5 ? 0 : p.y);
    if (I < 0 || K < 0 || I >= MW || K >= MW || y < 0 || y >= LAYERS) return -1;
    return I + K * MW + y * MA;
  }

  // une fourmi peut-elle se tenir dans cette macro-case ?
  standable(m: number): boolean {
    const y = mY(m), cake = this.cake;
    if (y + 1 >= LAYERS) return false;
    // la fève ne gêne pas : les ouvrières la traversent
    for (let q = m * 8, e = q + 8; q < e; q++) { const b = BLK[q]; if (cake[b] !== 0 && b !== this.feve) return false; }
    let foot = 0;
    for (let q = (m % MA) * 4, e = q + 4; q < e; q++) {
      const c = COLS[q];
      if (CAKE_H0[c] === 0) continue;
      foot++;
      const t = this.colTop[c];
      // fond de cuvette à ciel ouvert ; « par le dessus » : aussi le dessus entamé du gâteau
      if (t < y) { if (y > 0 && !(this.relax >= 2 && cake[c + (y - 1) * AREA] !== 0)) return false; continue; }
      if (t <= y + 1) return false;                               // sinon : couverte
      if (y > 0 && cake[c + (y - 1) * AREA] === 0) return false;  // sol plein
    }
    if (foot === 0) return y === 0;
    return !(y > 0 && foot < 4);
  }
  private stand(m: number) {
    let s = stCache[m];
    if (s === 0) stCache[m] = s = this.standable(m) ? 1 : 2;
    return s === 1;
  }

  // cached : seulement pendant buildMap (le gâteau ne change pas entre-temps)
  private moves(m: number, cached = false): number {
    const y = mY(m), I = mI(m), K = mK(m), plate = isPlate(m);
    let n = 0;
    for (let d = 0; d < 4; d++) {
      const i = I + DI[d], k = K + DK[d];
      if (i < 0 || k < 0 || i >= MW || k >= MW) continue;
      const t = i + k * MW + y * MA;
      const ok = (q: number) => (cached ? this.stand(q) : this.standable(q));
      if (ok(t) && !(plate && isPlate(t))) { mvN[n] = t; mvC[n++] = 2; }
      if (y + 1 < LAYERS && ok(t + MA)) { mvN[n] = t + MA; mvC[n++] = 2.3; }
      if (y >= 1 && ok(t - MA)) { mvN[n] = t - MA; mvC[n++] = 2.3; }
    }
    return n;
  }

  // ───── Approche ─────
  // De la couverture jusqu'à une entrée : tout droit si elle est visible, sinon en longeant le gâteau.
  private direct(fx: number, fz: number, lx: number, lz: number) {
    const dx = lx - fx, dz = lz - fz, L = dx * dx + dz * dz;
    const t = L > 0 ? clamp(-(fx * dx + fz * dz) / L, 0, 1) : 0;
    return (fx + dx * t) ** 2 + (fz + dz * t) ** 2 >= (CAKE_R + 0.6) ** 2;
  }
  approach(from: P2, m: number): V3[] {
    const p = this.mpos(m), hx = from.x - this.cx, hz = from.z - this.cz, lx = p.x - this.cx, lz = p.z - this.cz;
    if (this.direct(hx, hz, lx, lz)) return [];
    const R = CAKE_R + 2.5, a0 = Math.atan2(hx, hz), da = wrapPi(Math.atan2(lx, lz) - a0);
    const n = Math.max(2, Math.ceil(Math.abs(da) / 0.25)), pts: V3[] = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (da * i) / n; pts.push(v3(this.cx + Math.sin(a) * R, 0, this.cz + Math.cos(a) * R)); }
    return pts;
  }

  // ───── Cartes des chemins (Dijkstra depuis les entrées) ─────
  galleries(): GalleryMap {
    if (this.gal && (!this.galDirty || this.game.playTime - this.gal.time < 1)) return this.gal;
    this.galDirty = false;
    return (this.gal = this.buildMap(this.gal, door(this.index)));
  }
  // Depuis un autre point de la couverture (un entrepôt) : on entre par l'entrée la plus proche de CE point.
  galleriesFrom(from: P2): GalleryMap {
    const d = door(this.index);
    if (Math.hypot(from.x - d.x, from.z - d.z) < 1.5) return this.galleries();
    const key = Math.round(from.x) * 4096 + Math.round(from.z);
    let G = this.galFrom.get(key);
    if (G && (G.gen === this.galGen || this.game.playTime - G.time < 1)) return G;
    if (!G && this.galFrom.size >= 12) this.galFrom.delete(this.galFrom.keys().next().value!);
    G = this.buildMap(G ?? null, from);
    this.galFrom.set(key, G);
    return G;
  }

  private buildMap(G: GalleryMap | null, from: P2): GalleryMap {
    G ??= new GalleryMap();
    const { dist, par, root, order, seen } = G;
    dist.fill(Infinity); par.fill(-1); stCache.fill(0);
    G.time = this.game.playTime; G.gen = this.galGen; G.count = 0;
    hn = 0;
    const hx = from.x - this.cx, hz = from.z - this.cz, R = CAKE_R + 2.5, a0 = Math.atan2(hx, hz);
    const sx = Math.sin(a0) * R - hx, sz = Math.cos(a0) * R - hz, toRing = Math.hypot(sx, sz);
    for (const m of EDGES) {
      const lx = 2 * mI(m) - CW / 2 + 1, lz = 2 * mK(m) - CW / 2 + 1;
      const see = this.direct(hx, hz, lx, lz);
      seen[m] = see ? 1 : 0;
      let d: number;
      if (see) d = Math.hypot(lx - hx, lz - hz);
      else {
        const a1 = Math.atan2(lx, lz);
        d = toRing + Math.abs(wrapPi(a1 - a0)) * R + Math.hypot(lx - Math.sin(a1) * R, lz - Math.cos(a1) * R);
      }
      dist[m] = d; root[m] = m;
      push(dist[m], m);
    }
    while (hn > 0) {
      const m = pop(), d = popK;
      if (d > dist[m]) continue;
      order[G.count++] = m;
      const n = this.moves(m, true);
      for (let q = 0; q < n; q++) {
        const t = mvN[q], nd = Math.fround(d + mvC[q]);
        if (nd < dist[t]) { dist[t] = nd; par[t] = m; root[t] = root[m]; push(nd, t); }
      }
    }
    return G;
  }

  // Du point de départ jusqu'à la macro-case m
  pathTo(m: number, from: P2): V3[] {
    const G = this.galleriesFrom(from), chain: V3[] = [];
    let root = m;
    for (let c = m; c >= 0; c = G.par[c]) { chain.push(this.mpos(c)); root = c; }
    return [...this.approach(from, root), ...chain.reverse()];
  }

  // De m vers la sortie, sans l'approche ; null si emmurée (il faut se dégager : escapeStep)
  pathOut(m: number, toward?: P2): V3[] | null {
    const G = toward ? this.galleriesFrom(toward) : this.galleries();
    const chain: V3[] = [];
    let start = m;
    if (G.dist[m] === Infinity) {
      // case isolée du réseau : on rejoint à pied la case reliée la plus proche, jamais à travers la pâte
      const par = new Map<number, number>([[m, -1]]), q = [m];
      let found = -1;
      for (let h = 0; h < q.length && par.size < 400; h++) {
        const c = q[h];
        if (G.dist[c] !== Infinity) { found = c; break; }
        const n = this.moves(c);
        for (let j = 0; j < n; j++) if (!par.has(mvN[j])) { par.set(mvN[j], c); q.push(mvN[j]); }
        for (const t of [c - MA, c + MA]) if (t >= 0 && t < MN && !par.has(t) && this.standable(t)) { par.set(t, c); q.push(t); }
      }
      if (found < 0) return null;
      const pre: V3[] = [];
      for (let c = par.get(found)!; c >= 0; c = par.get(c)!) pre.push(this.mpos(c));
      chain.push(...pre.reverse());
      start = found;
    }
    for (let c = start; c >= 0; c = G.par[c]) chain.push(this.mpos(c));
    return chain;
  }

  // Entre deux macro-cases, par les galeries
  localPath(a: number, b: number): V3[] | null {
    if (a === b) return [this.mpos(b)];
    const prev = new Map<number, number>([[a, -1]]), q = [a];
    for (let h = 0; h < q.length && h < 4000; h++) {
      const m = q[h];
      if (m === b) break;
      const n = this.moves(m);
      for (let j = 0; j < n; j++) if (!prev.has(mvN[j])) { prev.set(mvN[j], m); q.push(mvN[j]); }
    }
    if (!prev.has(b)) return null;
    const path: V3[] = [];
    for (let c = b; c >= 0; c = prev.get(c)!) path.push(this.mpos(c));
    return path.reverse();
  }

  // ───── Creusement ─────
  private makeStep(P: number, d: number, kind: Kind): DigStep | null {
    const y = mY(P), i = mI(P) + DI[d], k = mK(P) + DK[d];
    if (i < 0 || k < 0 || i >= MW || k >= MW) return null;
    const ty = kind === 'U' ? y + 1 : kind === 'D' ? y - 1 : y;
    if (ty < 0 || ty + (this.relax >= 2 ? 1 : 3) >= LAYERS) return null; // 2 blocs pleins au-dessus (sauf par le dessus)
    const T = i + k * MW + ty * MA;
    for (let q = 0; q < 4; q++) {
      const c = COLS[(T % MA) * 4 + q];
      if (CAKE_H0[c] === 0) { if (ty > 0) return null; continue; }
      if (ty > 0 && this.cake[c + (ty - 1) * AREA] === 0) return null; // sol plein
    }
    const r = this.solidBlocks(T);
    if (!r.length) return null;
    const px = 2 * mI(P) + 1, pz = 2 * mK(P) + 1, vert = kind === 'D' ? -1 : 1;
    const key = (b: number) => { const dd = Math.hypot(idxI(b) + 0.5 - px, idxK(b) + 0.5 - pz); return Math.round(dd) * 1000 + idxY(b) * vert * 100 + dd; };
    r.sort((a, b) => key(a) - key(b));
    return { from: P, to: T, dir: d, cake: this.index, r };
  }
  private solidBlocks(m: number) {
    const r: number[] = [];
    for (let q = m * 8, e = q + 8; q < e; q++) { const b = BLK[q]; if (b >= 0 && this.cake[b] !== 0) r.push(b); }
    return r;
  }
  contains(m: number, b: number) {
    for (let q = m * 8, e = q + 8; q < e; q++) if (BLK[q] === b) return true;
    return false;
  }

  private diggable(b: number, entrance: boolean, T: number): boolean {
    const c = b % AREA, y = idxY(b), cake = this.cake;
    if (this.relax >= 2) return CAKE_H0[c] !== 0 && cake[b] !== 0; // tout se mange, croûte comprise
    if (CAKE_H0[c] === 0 || cake[b] === 0 || this.crust[b] !== 0) return false;
    if (!this.contains(T, b + AREA) && (y + 2 >= LAYERS || cake[b + AREA] === 0 || cake[b + 2 * AREA] === 0)) return false;
    if (y >= 2 && !entrance) {
      const i = c % CW, k = (c / CW) | 0;
      for (let d = 0; d < 4; d++) {
        const i2 = i + DI[d], k2 = k + DK[d];
        if (i2 < 0 || k2 < 0 || i2 >= CW || k2 >= CW) return false;
        const n = i2 + k2 * CW;
        if (CAKE_H0[n] === 0 || this.colTop[n] < y + 1) return false;
      }
    }
    return true;
  }

  private open(m: number): boolean {
    if (m < 0 || m >= MN) return false;
    if (this.reserved.size) for (let q = m * 8, e = q + 8; q < e; q++) if (this.reserved.has(BLK[q])) return true;
    if (isPlate(m) || !this.standable(m)) return false;
    const y = mY(m);
    for (let q = 0; q < 4; q++) { const c = COLS[(m % MA) * 4 + q]; if (CAKE_H0[c] !== 0 && this.colTop[c] > y + 1) return true; }
    return false;
  }

  // Pas de salle : la section touche au plus une autre galerie, sans la coller ni l'empiler.
  private shapeOk(s: DigStep): boolean {
    const T = s.to, P = s.from, ty = mY(T), r = T % MA, I = mI(T), K = mK(T), pr = P % MA, PI2 = mI(P), PK = mK(P), py = mY(P);
    let touching = 0;
    for (let d = 0; d < 4; d++) {
      const i = I + DI[d], k = K + DK[d];
      if (i < 0 || k < 0 || i >= MW || k >= MW) continue;
      const c = i + k * MW;
      if (c === pr) continue;
      const nearP = Math.abs(i - PI2) <= 1 && Math.abs(k - PK) <= 1;
      let open = false;
      for (let dy = -1; dy <= 1 && !open; dy++) {
        const yy = ty + dy;
        if (yy < 0 || yy >= LAYERS - 1 || (nearP && yy === py && ty !== py)) continue;
        if (this.open(c + yy * MA)) open = true;
      }
      if (!open) continue;
      if (nearP || ++touching > 1) return false;
    }
    for (const dy of [-2, 2]) {
      const yy = ty + dy;
      if (yy < 0 || yy >= LAYERS - 1) continue;
      if (r !== pr && this.open(r + yy * MA)) return false;
    }
    return true;
  }

  private budget = 0;
  private check(s: DigStep): boolean {
    const entrance = isPlate(s.from);
    // entrées espacées : pas d'arcade d'ouvertures côte à côte au bord du gâteau (sauf enragées)
    if (entrance && this.relax < 2) {
      const I = mI(s.to), K = mK(s.to);
      for (let dk = -2; dk <= 2; dk++) for (let di = -2; di <= 2; di++) {
        const i = I + di, k = K + dk;
        if ((di === 0 && dk === 0) || i < 0 || k < 0 || i >= MW || k >= MW) continue;
        const c = i + k * MW;
        if (c === s.from || PLATE[c]) continue;
        if (this.open(c) || this.open(c + MA)) return false;
      }
    }
    for (const b of s.r) if (!this.diggable(b, entrance, s.to)) return false;
    if (this.relax < 2 && !this.shapeOk(s)) return false;
    if (this.budget-- <= 0) return false;
    // niveau 0 : les plafonds gardent une marge ; niveau 1 : sans marge ; niveau 2 : on mange par le dessus
    return !(this.relax < 2 && this.wouldCollapse(s.r, this.relax === 0));
  }

  // sections réservées : celles en cours ET celles qu'une ouvrière reviendra finir
  reserveFaces(workers: Worker[], except: Worker) {
    const R = this.reserved;
    R.clear();
    for (const w of workers) {
      if (w === except) continue;
      if (w.step && ((w.at === this.index && w.state === 'dig') || (w.cake === this.index && w.state === 'travel'))) for (const b of w.step.r) R.add(b);
      if (w.siteCake === this.index && w.resume) for (const b of w.resume.r) R.add(b);
    }
  }
  anyReserved(r: number[]) { return r.some(b => this.reserved.has(b)); }

  // Vider ces blocs ferait-il s'écrouler quelque chose ? (simulation à blanc)
  // margin : on refuse aussi de laisser un plafond sous une solidité de 2.
  private static dry = new Uint8Array(BLOCKS);
  wouldCollapse(list: number[], margin: boolean): boolean {
    if (!list.length) return false;
    const cake = this.cake, st = this.stab, dry = CakeSim.dry;
    let iMin = CW, iMax = -1, kMin = CW, kMax = -1, y0 = LAYERS;
    for (const b of list) {
      const i = idxI(b), k = idxK(b), y = idxY(b);
      if (i < iMin) iMin = i; if (i > iMax) iMax = i; if (k < kMin) kMin = k; if (k > kMax) kMax = k; if (y < y0) y0 = y;
    }
    const i0 = Math.max(0, iMin - SUPPORT), i1 = Math.min(CW - 1, iMax + SUPPORT), k0 = Math.max(0, kMin - SUPPORT), k1 = Math.min(CW - 1, kMax + SUPPORT);
    const vals = list.map(b => cake[b]);
    for (const b of list) cake[b] = 0;
    let falls = false, yEnd = y0;
    let n = 0;
    for (let y = y0; y < LAYERS && !falls; y++) {
      const L = y * AREA;
      yEnd = y + 1;
      let weak = false;
      for (let k = k0; k <= k1; k++) for (let b = i0 + k * CW + L, e = i1 + k * CW + L; b <= e; b++) {
        dry[n++] = st[b];
        const s = cake[b] === 0 ? 0 : y === 0 ? SUPPORT : cake[b - AREA] !== 0 ? st[b - AREA] : 0;
        st[b] = s;
        if (s < SUPPORT) weak = true;
      }
      if (!weak) continue;
      spread(cake, st, i0, i1, k0, k1, L);
      for (let k = k0; k <= k1 && !falls; k++) for (let b = i0 + k * CW + L, e = i1 + k * CW + L; b <= e; b++) if (cake[b] !== 0 && st[b] === 0) { falls = true; break; }
    }
    if (margin && !falls) for (const b of list) {
      const up = b + AREA;
      if (up < BLOCKS && cake[up] !== 0 && st[up] < 2) { falls = true; break; }
    }
    for (let q = 0; q < list.length; q++) cake[list[q]] = vals[q];
    n = 0;
    for (let y = y0; y < yEnd; y++) for (let k = k0; k <= k1; k++) for (let b = i0 + k * CW + y * AREA, e = i1 + k * CW + y * AREA; b <= e; b++) st[b] = dry[n++];
    return falls;
  }

  private prefOf(w: Worker) { return this.relax >= 2 ? LAYERS - 2 : w.prefY; }
  // d'où revient l'ouvrière : l'entrepôt où elle dépose, sinon la porte côté nid
  private baseOf(w: Worker): P2 { return w.base && w.baseCake === this.index ? w.base : door(this.index); }

  // Choix d'un chantier : on prolonge d'abord SA galerie, sinon un front dans SA direction et à SA
  // hauteur, loin de la foule, avec beaucoup de hasard (dispersion).
  planFor(w: Worker, all: Worker[]): DigStep | null {
    this.reserveFaces(all, w);
    this.budget = 30;
    const rand = this.game.rand, clear = this.clearRubble(w);
    if (clear) return clear;
    const base = this.baseOf(w), pref = this.prefOf(w);
    const P0 = w.p >= 0 ? w.p : w.siteCake === this.index ? w.site : -1;
    if (P0 >= 0 && (this.standable(P0) || isPlate(P0)) && this.galleries().dist[P0] !== Infinity && (this.relax >= 2 || !this.needsDetour(P0, base))) {
      const kinds = stepKinds(mY(P0), pref, rand), p = this.mpos(P0), rx = p.x - this.cx, rz = p.z - this.cz;
      // près du bord, la galerie file vers le cœur ; à l'intérieur elle garde son cap
      let inward = 0, best = Infinity;
      for (let d = 0; d < 4; d++) { const t = DI[d] * rx + DK[d] * rz; if (t < best) { best = t; inward = d; } }
      const straight = Math.hypot(rx, rz) > 27 || w.lastDir < 0 ? inward : w.lastDir;
      const dirs = [straight];
      if (rand() < 0.25) dirs.unshift(turnOf(straight, rand)); // virages : les galeries serpentent
      for (const d of dirsFrom(rx, rz, rand)) if (!dirs.includes(d)) dirs.push(d);
      for (const d of dirs) for (const k of kinds) {
        const s = this.makeStep(P0, d, k);
        if (s && this.check(s)) return s;
      }
    }
    const G = this.galleriesFrom(base), busy: V3[] = [];
    for (const o of all) {
      if (o === w) continue;
      if (o.step && (o.at === this.index || o.cake === this.index)) busy.push(this.mpos(o.step.to));
      else if (o.resume && o.siteCake === this.index) busy.push(this.mpos(o.resume.to));
    }
    // la direction de prédilection est un écart (±75°) autour de la porte
    const home = Math.atan2(base.x - this.cx, base.z - this.cz) + (w.sector / TAU - 0.5) * 2.6;
    const now = this.game.playTime, near = w.load > 0 && w.at === this.index;
    const cand: { m: number; s: number }[] = [];
    for (let q = 0; q < G.count; q++) {
      const m = G.order[q];
      // jamais de détour par l'assiette : l'autre côté se rejoint par l'intérieur (sauf enragées)
      if (this.relax < 2 && !G.seen[G.root[m]]) continue;
      if ((this.dead.get(m) ?? 0) > now) continue;
      const y = mY(m), px = 2 * mI(m) - this.ix + 1, pz = 2 * mK(m) - this.iz + 1, py = y === 0 ? BOARD_H : y;
      const da = Math.abs(wrapPi(Math.atan2(px - this.cx, pz - this.cz) - home));
      let crowd = 0;
      for (const b of busy) { const dd = Math.abs(b.x - px) + Math.abs(b.z - pz) + Math.abs(b.y - py); if (dd < 10) crowd += 10 - dd; }
      const d = G.dist[m];
      let s = (w.explorer ? -d * 0.15 : d * 0.35) + Math.abs(y - pref) * (this.relax >= 2 ? 6 : 2) + da * 9 + crowd * 4 + rand() * 12 + (isPlate(m) ? 30 : 0);
      // sac entamé : elle enchaîne sur un chantier proche d'elle
      if (near) s += Math.hypot(px - w.pos.x, py - w.pos.y, pz - w.pos.z) * 2.5;
      cand.push({ m, s });
    }
    cand.sort((a, b) => a.s - b.s);
    let tried = 0;
    for (const { m } of cand) {
      if (this.budget <= 0 || tried++ > 80) break;
      const kinds = stepKinds(mY(m), pref, rand), p = this.mpos(m);
      let hit = false;
      for (const d of dirsFrom(p.x - this.cx, p.z - this.cz, rand)) for (const k of kinds) {
        if (this.budget <= 0) { hit = true; break; }
        const s = this.makeStep(m, d, k);
        if (s && this.check(s)) return s;
      }
      // cul-de-sac : on l'oublie un moment (le gâteau change lentement)
      if (!hit) this.dead.set(m, now + 45 + rand() * 30);
    }
    return null;
  }

  // Aucun chantier trouvé pendant 25 s : on assouplit les règles d'un cran. Le palier 2 est
  // l'« enragement », propre à CE gâteau et jusqu'à sa dernière miette.
  notePlan(ok: boolean) {
    const now = this.game.playTime;
    if (ok) { this.failSince = -1; return; }
    if (this.failSince < 0) { this.failSince = now; return; }
    if (now - this.failSince < 25 || this.relax >= 2) return;
    this.relax++;
    this.failSince = now;
    this.dead.clear();
    this.markGal(); this.rubbleT = -1;
    if (this.relax === 2) this.game.emit({ type: 'enraged', cake: this.index });
  }

  // Emmurée par un éboulement : la première section à creuser vers le réseau
  escapeStep(m: number): DigStep | null {
    const G = this.galleries(), par = new Map<number, number>([[m, -1]]), q = [m];
    let found = -1;
    for (let h = 0; h < q.length && par.size < 3000; h++) {
      const c = q[h];
      if (c !== m && G.dist[c] !== Infinity) { found = c; break; }
      const y = mY(c), I = mI(c), K = mK(c);
      for (let d = 0; d < 4; d++) {
        const i = I + DI[d], k = K + DK[d];
        if (i < 0 || k < 0 || i >= MW || k >= MW) continue;
        for (const yy of [y, y - 1]) {
          if (yy < 0 || yy + 2 >= LAYERS) continue;
          const n = i + k * MW + yy * MA;
          if (!par.has(n)) { par.set(n, c); q.push(n); }
        }
      }
    }
    if (found < 0) return null;
    // on creuse la PREMIÈRE case encore pleine ; les cases déjà vides se traversent à pied
    const chain: number[] = [];
    for (let c = found; c !== m; c = par.get(c)!) chain.push(c);
    chain.reverse();
    let prev = m;
    for (let n = 0; n < chain.length; n++) {
      const first = chain[n], r = this.solidBlocks(first);
      if (!r.length) { prev = first; continue; }
      r.sort((a, b) => idxY(b) - idxY(a));
      let dir = 0;
      for (let d = 0; d < 4; d++) if (mI(first) - mI(prev) === DI[d] && mK(first) - mK(prev) === DK[d]) dir = d;
      return { from: prev, to: first, dir, cake: this.index, r, via: n > 0 ? chain.slice(0, n) : undefined };
    }
    return null;
  }

  // ───── Éboulis ─────
  // Case de galerie bouchée par des blocs tombés ou entamés : il suffit de la déblayer.
  private rubbleOnly(n: number): boolean {
    const y = mY(n);
    if (y + 3 >= LAYERS) return false;
    let any = false;
    for (let q = n * 8, e = q + 8; q < e; q++) {
      const b = BLK[q], v = this.cake[b];
      if (v === 0 || b === this.feve) continue;
      if (v >= this.cpv) return false;
      any = true;
    }
    if (!any) return false;
    for (let q = 0; q < 4; q++) {
      const c = COLS[(n % MA) * 4 + q];
      if (CAKE_H0[c] === 0) { if (y > 0) return false; continue; }
      if (y > 0 && this.cake[c + (y - 1) * AREA] === 0) return false;
      if (this.relax < 2 && this.colTop[c] <= y + 1) return false; // plus de plafond : un cratère, on passe par-dessus
    }
    return true;
  }
  private rubbleFronts() {
    const G = this.galleries();
    if (this.rubbleT === G.time) return this.rubble;
    this.rubbleT = G.time;
    this.rubble = [];
    const seen = new Set<number>();
    for (let q = 0; q < G.count; q++) {
      const m = G.order[q], y = mY(m), I = mI(m), K = mK(m);
      for (let d = 0; d < 4; d++) {
        const i = I + DI[d], k = K + DK[d];
        if (i < 0 || k < 0 || i >= MW || k >= MW || PLATE[i + k * MW]) continue;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= LAYERS) continue;
          const n = i + k * MW + yy * MA;
          if (G.dist[n] !== Infinity || seen.has(n) || !this.rubbleOnly(n)) continue;
          seen.add(n);
          this.rubble.push({ from: m, d, kind: dy === 0 ? 'F' : dy > 0 ? 'U' : 'D' });
        }
      }
    }
    return this.rubble;
  }
  private clearRubble(w: Worker): DigStep | null {
    const fronts = this.rubbleFronts();
    if (!fronts.length) return null;
    const G = this.galleries();
    const me = this.mpos(w.siteCake === this.index && w.site >= 0 ? w.site : w.at === this.index && w.p >= 0 ? w.p : fronts[0].from);
    let best: DigStep | null = null, bestS = Infinity;
    for (const { from, d, kind } of fronts) {
      const score = dist3(this.mpos(from), me) + G.dist[from] * 0.05 + this.game.rand() * 4;
      if (score >= bestS) continue;
      const s = this.makeStep(from, d, kind);
      if (!s || this.anyReserved(s.r) || this.wouldCollapse(s.r, false)) continue;
      best = s; bestS = score;
    }
    return best;
  }
  private needsDetour(m: number, from: P2) {
    const G = this.galleriesFrom(from);
    if (G.dist[m] === Infinity) return false;
    return !G.seen[G.root[m]];
  }

  // Grue : le sommet de colonne qui minimise distance horizontale + profondeur sous le haut
  private static ranges = new Map<number, { di: number; dk: number; d: number }[]>();
  pickTopTarget(bx: number, bz: number, range: number): number {
    let cols = CakeSim.ranges.get(range);
    if (!cols) {
      cols = [];
      const R = Math.ceil(range);
      for (let di = -R; di <= R; di++) for (let dk = -R; dk <= R; dk++) { const d2 = di * di + dk * dk; if (d2 <= range * range) cols.push({ di, dk, d: Math.sqrt(d2) }); }
      cols.sort((a, b) => a.d - b.d);
      CakeSim.ranges.set(range, cols);
    }
    const gi = bx + this.ix, gk = bz + this.iz;
    let best = -1, bestTop = -1, bestS = Infinity;
    for (const { di, dk, d } of cols) {
      if (d >= bestS) break;
      const i = gi + di, k = gk + dk;
      if (i < 0 || k < 0 || i >= CW || k >= CW) continue;
      const c = i + k * CW, t = this.colTop[c];
      if (t < 0) continue;
      const s = d + (LAYERS - 1 - t) * 1.3;
      if (s < bestS) { bestS = s; best = c; bestTop = t; }
    }
    return best < 0 ? -1 : best + bestTop * AREA;
  }
}

// 0 +x, 1 −x, 2 +z, 3 −z → virage à gauche ou à droite
const LEFT = [3, 2, 0, 1], RIGHT = [2, 3, 1, 0];
const turnOf = (d: number, rand: () => number) => (rand() < 0.5 ? LEFT : RIGHT)[d];

function shuffle<A>(a: A[], rand: () => number): A[] {
  for (let n = a.length - 1; n > 0; n--) { const j = Math.floor(rand() * (n + 1)); const t = a[n]; a[n] = a[j]; a[j] = t; }
  return a;
}
// chaque ouvrière vise SA hauteur : elle monte en dessous, redescend au-dessus, ondule à hauteur
function stepKinds(y: number, pref: number, rand: () => number): Kind[] {
  const k: Kind[] = y < pref ? ['F', 'F', 'U', 'U', 'U', 'U', 'F'] : y > pref ? ['F', 'F', 'D', 'D', 'D', 'F'] : ['F', 'F', 'F', 'F', 'U', 'D'];
  return [...new Set<Kind>([...shuffle(k, rand), 'F', 'U', 'D'])];
}
// près du bord, on s'enfonce d'abord vers le centre
function dirsFrom(x: number, z: number, rand: () => number): number[] {
  const dirs = shuffle([0, 1, 2, 3], rand);
  if (x * x + z * z > 26 * 26) dirs.sort((a, b) => DI[a] * x + DK[a] * z - (DI[b] * x + DK[b] * z));
  return dirs;
}
