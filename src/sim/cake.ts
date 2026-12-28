// ─────────────────────────────────────────────────────────────
// Un gâteau : blocs, croûte, solidité, éboulis, fève.
// Grille CW × CW × LAYERS centrée en (cx, cz) ; bloc b = i + k·CW + y·AREA.
// La simulation fait autorité : aucun rendu ici.
// ─────────────────────────────────────────────────────────────
import { ANT_H, ANT_R, AREA, BLOCKS, CAKE_POS, CAKE_R, CW, FALL_G, LAYERS, OFF, RAGE_LOOSE, RUBBLE_KEEP, STUN_WORKER, SUPPORT, THEMES, cpvOf, valueMultOf, type CakeTheme } from '../core/cfg';
import { clamp, v3, type V3 } from '../core/math';
import type { GameState } from './game';

export interface FallingBlock { i: number; k: number; y: number; py: number; y0: number; vel: number; v: number; lost: number; feve: boolean; crust: number }

export const idxI = (b: number) => b % CW;
export const idxK = (b: number) => ((b / CW) | 0) % CW;
export const idxY = (b: number) => (b / AREA) | 0;

// La forme d'origine est la même pour les six gâteaux
const H0 = new Uint8Array(AREA), HX = new Float32Array(AREA);
const fevePool: number[] = [], INNER = new Uint8Array(BLOCKS);
let blocksTotal = 0;
for (let k = 0; k < CW; k++) for (let i = 0; i < CW; i++) {
  const x = i - OFF + 0.5, z = k - OFF + 0.5, r = Math.sqrt(x * x + z * z);
  if (r > CAKE_R) continue;
  let h = LAYERS * (1 + 0.05 * (1 - (r / CAKE_R) ** 2));
  if (r > CAKE_R - 4) h *= 1 - 0.45 * ((r - (CAKE_R - 4)) / 4);
  const c = i + k * CW, hi = clamp(Math.round(h), 1, LAYERS);
  HX[c] = Math.min(LAYERS, h);
  H0[c] = hi;
  blocksTotal += hi;
  // la fève : n'importe quelle hauteur, jamais dans la couche du sol ni dans le dessus
  if (r <= CAKE_R - 3 && hi >= 4) for (let y = 1; y < hi - 1; y++) { fevePool.push(c + y * AREA); INNER[c + y * AREA] = r > CAKE_R - 9 ? 2 : 1; }
}
export { H0 as CAKE_H0, HX as CAKE_HX };

// Friandises prises dans la pâte : leur place découle du numéro du bloc, il n'y a donc rien à enregistrer
// que celles déjà parties. 1 : cerise confite, 2 : noisette pralinée, 3 : étoile en sucre.
export const SWEETS = ['', 'cerise', 'noisette', 'etoile'] as const;
const SWEET_EVERY = 70, SWEET_FIRST = 30; // plus serrées au bord du premier gâteau : on en découvre une dès les premiers coups de mandibule
const hash = (a: number, b: number) => { let h = Math.imul(a ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(b + 77, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export abstract class CakeBase {
  readonly n: number;                    // numéro affiché (1 = premier gâteau)
  readonly cx: number; readonly cz: number;
  readonly ix: number; readonly iz: number;
  readonly theme: CakeTheme;
  readonly cpv: number;                  // miettes par bloc
  readonly vm: number;                   // valeur d'une miette
  unlocked: boolean;
  found = false;                         // fève rapportée au nid
  feveHint = false;

  readonly h0 = H0;                      // hauteur d'origine des colonnes
  readonly hx = HX;                      // hauteur exacte (bord arrondi)
  cake = new Uint32Array(BLOCKS);        // miettes restantes par bloc
  colTop = new Int8Array(AREA);          // plus haut bloc plein de chaque colonne (-1 : vide)
  crust = new Uint8Array(BLOCKS);        // 1 = dessus glacé d'origine
  stab = new Uint8Array(BLOCKS);         // solidité 0..SUPPORT
  feve = -1;                             // bloc qui contient la fève (-1 : sortie)
  remaining = 0;
  readonly total: number;

  readonly gone = new Set<number>();     // friandises déjà prises
  readonly falling: FallingBlock[] = [];
  readonly critical = new Set<number>(); // plafonds au bord de la rupture
  relax = 0;                             // 0 règles normales, 2 enragées (cf. gallery.ts)

  // colonnes modifiées depuis le dernier passage du rendu
  readonly dirtyCols: number[] = [];
  log: Set<number> | null = null;        // coop : blocs modifiés depuis le dernier envoi
  private readonly dirtyFlag = new Uint8Array(AREA);
  private stabQ: number[] = [];

  constructor(readonly game: GameState, readonly index: number) {
    this.n = index + 1;
    this.cx = CAKE_POS[index].x; this.cz = CAKE_POS[index].z;
    this.ix = OFF - this.cx; this.iz = OFF - this.cz;
    this.theme = THEMES[index % THEMES.length];
    this.cpv = cpvOf(this.n);
    this.vm = valueMultOf(this.n);
    this.unlocked = index === 0;
    this.total = blocksTotal * this.cpv;
    this.init();
  }

  protected abstract markGal(): void;

  // friandise encore prise dans le bloc b (0 : aucune)
  sweet(b: number): number {
    if (!INNER[b] || this.cake[b] === 0 || b === this.feve) return 0;
    const h = hash(b, this.index * 31 + this.game.meta.picnic * 997) * (this.index === 0 && INNER[b] === 2 ? SWEET_FIRST : SWEET_EVERY);
    return h >= 1 || this.gone.has(b) ? 0 : h < 0.7 ? 1 : h < 0.95 ? 2 : 3;
  }

  init(data?: Uint32Array, feve?: number) {
    if (data) this.cake.set(data);
    else for (let c = 0; c < AREA; c++) for (let y = 0; y < H0[c]; y++) this.cake[c + y * AREA] = this.cpv;
    this.feve = feve ?? fevePool[Math.floor(this.game.rand() * fevePool.length)];
    this.remaining = 0;
    for (let b = 0; b < BLOCKS; b++) this.remaining += this.cake[b];
    this.crust.fill(0);
    for (let c = 0; c < AREA; c++) {
      this.recalcColTop(c);
      const t = this.colTop[c];
      if (t >= 0) this.crust[c + t * AREA] = 1;
      this.touch(c);
    }
    this.falling.length = 0; this.gone.clear();
    this.stabQ.length = 0;
    this.critical.clear();
    this.recomputeRegion(0, CW - 1, 0, CW - 1, 0, []);
    this.markGal();
  }

  protected touch(col: number) {
    if (this.dirtyFlag[col]) return;
    this.dirtyFlag[col] = 1;
    this.dirtyCols.push(col);
  }
  mirrorTouch(c: number) { this.recalcColTop(c); this.touch(c); }
  clearDirty() {
    for (const c of this.dirtyCols) this.dirtyFlag[c] = 0;
    this.dirtyCols.length = 0;
  }

  wpos(b: number): V3 { return v3(idxI(b) - this.ix + 0.5, idxY(b), idxK(b) - this.iz + 0.5); }
  idxW(x: number, y: number, z: number) { return x + this.ix + (z + this.iz) * CW + y * AREA; }

  recalcColTop(c: number) {
    let t = LAYERS - 1;
    while (t >= 0 && this.cake[c + t * AREA] === 0) t--;
    this.colTop[c] = t;
  }

  // Bloc plein ? (coordonnées de case monde entières)
  solidAt(x: number, y: number, z: number): boolean {
    if (y < 0 || y >= LAYERS) return false;
    const i = x + this.ix, k = z + this.iz;
    if (i < 0 || k < 0 || i >= CW || k >= CW) return false;
    return this.cake[i + k * CW + y * AREA] > 0;
  }
  onCake(x: number, z: number): boolean {
    const i = x + this.ix, k = z + this.iz;
    return i >= 0 && k >= 0 && i < CW && k < CW && H0[i + k * CW] > 0;
  }

  // ───── La fève ─────
  private revealFeve(who: string) {
    if (this.game.feveObj || this.feve < 0) return;
    const p = this.wpos(this.feve);
    this.game.feveObj = { cake: this.index, pos: p, vy: 0, carried: false, by: 0 };
    this.feve = -1;
    this.game.emit({ type: 'feveReveal', cake: this.index, who, pos: v3(p.x, p.y + 0.3, p.z) });
  }

  // Mange n miettes du bloc b. Renvoie le nombre réellement pris.
  eat(b: number, n: number, who: 'me' | 'worker' | 'harv'): number {
    const v = this.cake[b];
    if (v === 0 || n <= 0) return 0;
    const take = Math.min(v, n);
    if (take === v && this.sweet(b)) this.gone.add(b);
    this.cake[b] = v - take; this.log?.add(b);
    this.remaining -= take;
    this.game.noteCrumbs(who, take);
    const c = b % AREA;
    this.touch(c); // même entamé, un bloc change d'aspect
    if (take === v) {
      this.recalcColTop(c);
      this.crust[b] = 0;
      this.stabQ.push(b);
      this.markGal();
      if (b === this.feve && !this.found) this.revealFeve(who);
    }
    return take;
  }

  // ───── Stabilité ─────
  // Posé sur l'assiette → SUPPORT ; posé sur un bloc → hérite ; en porte-à-faux → meilleur voisin − 1.
  private recomputeRegion(i0: number, i1: number, k0: number, k1: number, y0: number, fell: number[]) {
    const cake = this.cake, st = this.stab;
    i0 = Math.max(0, i0); k0 = Math.max(0, k0); i1 = Math.min(CW - 1, i1); k1 = Math.min(CW - 1, k1);
    for (let y = Math.max(0, y0); y < LAYERS; y++) {
      const L = y * AREA;
      let any = false, weak = false;
      for (let k = k0; k <= k1; k++) for (let b = i0 + k * CW + L, e = i1 + k * CW + L; b <= e; b++) {
        if (cake[b] === 0) { st[b] = 0; continue; }
        any = true;
        const s = y === 0 ? SUPPORT : cake[b - AREA] !== 0 ? st[b - AREA] : 0;
        st[b] = s;
        if (s < SUPPORT) weak = true;
      }
      if (weak) spread(cake, st, i0, i1, k0, k1, L);
      if (!any && this.critical.size === 0) continue;
      for (let k = k0; k <= k1; k++) for (let b = i0 + k * CW + L, e = i1 + k * CW + L; b <= e; b++) {
        if (cake[b] !== 0 && st[b] === 0) { fell.push(b); this.detach(b, false); }
        else if (cake[b] !== 0 && st[b] === 1 && y > 0 && cake[b - AREA] === 0) this.critical.add(b);
        else if (this.critical.size) this.critical.delete(b);
      }
    }
  }

  // Un bloc se détache : il perd une partie de ses miettes et commence à tomber.
  private detach(b: number, keepAll: boolean) {
    const v = this.cake[b];
    if (this.sweet(b)) { this.gone.add(b); const p = this.wpos(b); p.y += 0.3; this.game.spill(p, Math.max(3, this.game.stats().bite * 4), this.index, 3); } // elle éclate en morceaux à ramasser
    // enragement : les éboulements que provoquent les ouvrières n'éparpillent que quelques miettes, à ramasser
    const kept = keepAll || this.game.meta.mod('keep') > 1 ? v : Math.max(1, Math.floor(v * (this.relax >= 2 ? 1 - RAGE_LOOSE : RUBBLE_KEEP)));
    this.cake[b] = 0; this.log?.add(b);
    this.remaining -= v - kept;
    this.stab[b] = 0;
    this.critical.delete(b);
    const c = b % AREA, y = idxY(b);
    this.touch(c);
    this.recalcColTop(c);
    this.falling.push({ i: idxI(b), k: idxK(b), y, py: y, y0: y, vel: 0, v: kept, lost: v - kept, feve: b === this.feve, crust: this.crust[b] });
    this.crust[b] = 0;
  }

  // La fève a une gravité : jamais suspendue au-dessus du vide. Elle tombe entière,
  // et ce qu'elle portait s'effondre à son tour.
  feveGravity() {
    const b = this.feve;
    if (b < AREA || this.found || this.cake[b] === 0 || this.cake[b - AREA] !== 0) return;
    this.detach(b, true);
    this.stabQ.push(b);
  }

  // Traite les blocs vidés depuis le dernier pas (et les réactions en chaîne).
  processStability() {
    if (!this.stabQ.length) return;
    let total = 0, guard = 0, sx = 0, sy = 0, sz = 0;
    while (this.stabQ.length && guard++ < 32) {
      const cols = new Map<number, number>();
      for (const b of this.stabQ) {
        const c = b % AREA, y = idxY(b), yy = cols.get(c);
        if (yy === undefined || yy > y) cols.set(c, y);
      }
      const fell: number[] = [];
      for (const [c, y] of cols) {
        const i = c % CW, k = (c / CW) | 0;
        this.recomputeRegion(i - SUPPORT, i + SUPPORT, k - SUPPORT, k + SUPPORT, y, fell);
      }
      for (const b of fell) { total++; sx += idxI(b); sy += idxY(b); sz += idxK(b); }
      this.stabQ = fell;
    }
    if (total) this.game.meta?.count('collapse', 1);
    if (total) this.game.emit({ type: 'collapse', cake: this.index, n: total, pos: v3(sx / total - this.ix + 0.5, sy / total, sz / total - this.iz + 0.5) });
  }

  private groundUnder(f: FallingBlock) {
    const col = f.i + f.k * CW;
    for (let y = Math.min(LAYERS - 1, Math.ceil(f.y) - 1); y >= 0; y--) if (this.cake[col + y * AREA] !== 0) return y + 1;
    return 0;
  }

  tickFalling(dt: number) {
    const F = this.falling;
    if (!F.length) return;
    F.sort((a, b) => a.y - b.y); // du plus bas au plus haut
    let n = 0;
    for (const f of F) {
      f.py = f.y;
      f.vel = Math.min(28, f.vel + FALL_G * dt);
      const ny = f.y - f.vel * dt, ground = this.groundUnder(f);
      if (ny <= ground) this.land(f, ground);
      else { f.y = ny; F[n++] = f; }
    }
    F.length = n;
  }

  private land(f: FallingBlock, ground: number) {
    const cake = this.cake, col = f.i + f.k * CW;
    let y = ground;
    while (y < LAYERS && cake[col + y * AREA] !== 0) y++;
    if (y >= LAYERS) { this.remaining -= f.v; return; }
    const b = col + y * AREA;
    cake[b] = f.v; this.log?.add(b);
    this.touch(col);
    this.markGal();
    this.recalcColTop(col);
    let s = y === 0 ? SUPPORT : this.stab[b - AREA];
    if (f.i < CW - 1 && cake[b + 1] !== 0) s = Math.max(s, this.stab[b + 1] - 1);
    if (f.i > 0 && cake[b - 1] !== 0) s = Math.max(s, this.stab[b - 1] - 1);
    if (f.k < CW - 1 && cake[b + CW] !== 0) s = Math.max(s, this.stab[b + CW] - 1);
    if (f.k > 0 && cake[b - CW] !== 0) s = Math.max(s, this.stab[b - CW] - 1);
    this.stab[b] = Math.max(1, s);
    this.critical.delete(b);
    if (f.feve) this.feve = b;
    this.crust[b] = f.crust;
    if (y > 0 && f.crust && this.crust[b - AREA]) this.crust[b - AREA] = 0;

    const wx = f.i - this.ix, wz = f.k - this.iz, g = this.game;
    // la moitié perdue vole en morceaux, à ramasser
    if (f.lost > 0) g.spill(v3(wx + 0.5, y + 0.9, wz + 0.5), f.lost, this.index, 1);
    g.emit({ type: 'land', pos: v3(wx + 0.5, y, wz + 0.5) });
    // écrasement de la fourmi joueuse : la moitié du sac est perdue
    const under = (q: V3, r: number, h: number) => q.x + r > wx && q.x - r < wx + 1 && q.z + r > wz && q.z - r < wz + 1 && q.y < y + 1 && q.y + h > y - 0.2;
    for (const p of g.players()) if (under(p.pos, ANT_R, ANT_H)) {
      const lost = Math.floor(p.bag / 2);
      if (p.bag > 0) {
        const keep = (p.bag - lost) / p.bag;
        p.bagV *= keep;
        for (let c = 0; c < p.bagC.length; c++) p.bagC[c] = Math.round(p.bagC[c] * keep);
        g.spill(p.pos, lost, p.bagCake, 5);
      }
      p.bag -= lost;
      g.emit({ type: 'crush', cake: p.id, n: lost, pos: { ...p.pos } });
    }
    // … et les ouvrières (enragées, elles encaissent sans broncher)
    for (const w of g.colony.workers) {
      if (w.stun > 0 || (this.relax >= 2 && w.cake === this.index)) continue;
      if (under(w.pos, 0.2, 0.45)) { w.stun = STUN_WORKER; if (w.load > 0) g.spill(w.pos, w.load, w.loadC, 3); w.load = 0; w.loadV = 0; }
    }
  }
}

// Propagation latérale de la solidité dans une couche (au plus SUPPORT passes)
export function spread(cake: Uint32Array, st: Uint8Array, i0: number, i1: number, k0: number, k1: number, L: number) {
  for (let pass = 0; pass < SUPPORT; pass++) {
    let changed = false;
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const b = i + k * CW + L;
      if (cake[b] === 0) continue;
      const cur = st[b];
      if (cur >= SUPPORT) continue;
      let s = cur;
      if (i > 0 && cake[b - 1] !== 0 && st[b - 1] - 1 > s) s = st[b - 1] - 1;
      if (i < CW - 1 && cake[b + 1] !== 0 && st[b + 1] - 1 > s) s = st[b + 1] - 1;
      if (k > 0 && cake[b - CW] !== 0 && st[b - CW] - 1 > s) s = st[b - CW] - 1;
      if (k < CW - 1 && cake[b + CW] !== 0 && st[b + CW] - 1 > s) s = st[b + CW] - 1;
      if (s !== cur) { st[b] = s; changed = true; }
    }
    if (!changed) break;
  }
}
