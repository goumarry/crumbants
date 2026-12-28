// ─────────────────────────────────────────────────────────────
// Bâtiments et logistique : tapis roulants (une pile par case), grues,
// roues à fourmi (électricité), entrepôts, et la chaîne d'usines
// compacteur → four → décorateur.
// ─────────────────────────────────────────────────────────────
import { BATCH, BEES, BUILDINGS, BUILD_ORDER, BURROWS, BURROW_KEEP_R, CAKE_POS, CAKE_R, CAVE, CLEAR_R, CRANE_MIN_GAP, FX, HARV_PACKETS, MANAGER, NB_CAKES, NEST, NEST_DOCKS, NEST_KEEP_R, POWER_R, RECIPES, STORE_MAX, STORE_PACK_FRAC, STORE_PACK_MIN, STORE_RATE, valueMultOf, type BuildType, type ItemType } from '../core/cfg';
import { PI, v3, type V3 } from '../core/math';
import { F, T } from '../core/lang';
import type { GameState, Player } from './game';
import type { CakeSim } from './gallery';
import type { Worker } from './workers';
import { PLATE_OUTER_R, clearDist, edgeDist, props } from './terrain';

export const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0]; // N E S O

let itemIds = 1;
export class Item {
  readonly id = itemIds++;
  p = 0;                   // progression sur la case (0..1)
  ex = 0; ez = 0;          // bord d'entrée
  x = 0; z = 0; px = 0; pz = 0;
  fresh = true;
  constructor(public t: ItemType, public q: number, public c: number) {} // type, quantité, gâteau d'origine
}

export const isBig = (t: BuildType) => t === 'store' || t === 'comp' || t === 'oven' || t === 'deco';
export const sizeOf = (t: BuildType) => (isBig(t) ? 3 : t === 'wheel' || t === 'harv' || t === 'cream' ? 2 : 1);
const loOf = (size: number) => (size === 3 ? -1 : 0);
export const centerOff = (t: BuildType) => (sizeOf(t) === 2 ? 0.5 : 0);
export const hasInputs = (t: BuildType) => t === 'comp' || t === 'oven' || t === 'deco';
export const hasOutput = (t: BuildType) => t !== 'wheel' && t !== 'cream';
const needsPower = (t: BuildType) => t !== 'wheel';

export type BState = 'ok' | 'idle' | 'blocked' | 'nopower' | 'webbed';
export class Building {
  it: Item | null = null;                      // objet sur le tapis
  stock = 0;
  readonly stockC: number[] = new Array(NB_CAKES).fill(0); // par gâteau d'origine (jamais mélangé)
  timer = 0; acc = 0; frac = 0;
  batch = 0; batchC = 0;
  out: Item | null = null;                     // production en attente
  target = -1; tk = -1; lastC = 0;             // grue : bloc visé, son gâteau
  state: BState = 'ok';
  stamp = -1;
  anim = 0;
  powered = true; source = -1;
  web = 0;                                     // englué par une tisseuse (secondes)
  aim: V3 | null = null;                       // grue : point visé (animation)
  outIt: Item | null = null; outP = 0;         // tapis de sortie intégré
  readonly size: number;
  readonly cx: number; readonly cz: number;    // centre au sol
  readonly ext: number;                        // demi-largeur
  constructor(readonly id: number, readonly type: BuildType, readonly x: number, readonly z: number, public dir: number) {
    this.size = sizeOf(type);
    this.cx = x + 0.5 + centerOff(type); this.cz = z + 0.5 + centerOff(type);
    this.ext = this.size / 2;
  }
  // case DE la machine qui porte son tapis de sortie
  portCell(): [number, number] {
    const dx = DX[this.dir], dz = DZ[this.dir];
    if (this.size === 3) return [this.x + dx, this.z + dz];
    if (this.size === 2) return [Math.floor(this.cx + (dx + dz) * 0.5), Math.floor(this.cz + (dz - dx) * 0.5)]; // avant gauche
    return [this.x, this.z];
  }
  // case (hors machine) où sort sa production
  outCell(): [number, number] { const [x, z] = this.portCell(); return [x + DX[this.dir], z + DZ[this.dir]]; }
  // repère local (x à droite, avant = −z) → monde
  toWorld(lx: number, lz: number): [number, number] {
    const a = (-this.dir * PI) / 2, c = Math.cos(a), s = Math.sin(a);
    return [this.cx + lx * c + lz * s, this.cz - lx * s + lz * c];
  }
  // mât de la grue : centre de la case arrière droite
  mast() { return this.toWorld(0.5, 0.5); }
}

const key = (x: number, z: number) => (x + 1024) * 4096 + (z + 1024);

export class Factory {
  readonly list: Building[] = [];
  private grid = new Map<number, Building>();
  private tickN = 0;
  private nextId = 1;
  powerGen = 0;                  // change quand le réseau électrique change
  version = 0;                   // change quand un bâtiment est posé, retiré ou tourné
  readonly refunded: BuildType[] = [];
  delivered = 0;                 // objets arrivés au nid par tapis

  constructor(private readonly g: GameState) {}

  get machines() { return this.list.length > 0; }
  at(x: number, z: number): Building | null { return this.grid.get(key(x, z)) ?? null; }
  byId(id: number) { return this.list.find(b => b.id === id) ?? null; }

  static cells(x: number, z: number, size: number): [number, number][] {
    const lo = loOf(size), r: [number, number][] = [];
    for (let dz = lo; dz < lo + size; dz++) for (let dx = lo; dx < lo + size; dx++) r.push([x + dx, z + dz]);
    return r;
  }

  countOf(t: BuildType) { let n = 0; for (const b of this.list) if (b.type === t) n++; return n; }
  costOf(t: BuildType) { return Math.round(BUILDINGS[t].cost * BUILDINGS[t].growth ** this.countOf(t) * this.g.meta.costMul); }
  unlocked(t: BuildType) { return this.g.upg[BUILDINGS[t].req] >= 1; }

  // ───── Où peut-on construire ? ─────
  reserved(x: number, z: number): 'dock' | 'nest' | 'desk' | 'prop' | 'burrow' | null {
    const cx = x + 0.5, cz = z + 0.5;
    for (const d of NEST_DOCKS) if (d.x === x && d.z === z) return 'dock';
    if (Math.hypot(cx - NEST.x, cz - NEST.z) <= NEST_KEEP_R) return 'nest';
    if (Math.abs(cx - MANAGER.x) < 2.1 && cz > MANAGER.z - 1.4 && cz < MANAGER.z + 2.4) return 'desk';
    if (BEES.some(b => Math.hypot(cx - b.x, cz - b.z) < 2.3)) return 'desk';
    if (BURROWS.some(b => Math.hypot(cx - b.x, cz - b.z) <= BURROW_KEEP_R) || (cz > CAVE.z - 13 && Math.abs(cx - CAVE.x) < 15)) return 'burrow';
    return props.blocked(cx, cz, 0.5) ? 'prop' : null;
  }
  private placeOk(x: number, z: number) {
    const cx = x + 0.5, cz = z + 0.5;
    if (!(edgeDist(cx, cz) >= 1.2 || clearDist(cx, cz) <= CLEAR_R - 2.5)) return false;
    // ni sur les gâteaux, ni sur le rebord des assiettes
    for (const p of CAKE_POS) if (Math.hypot(cx - p.x, cz - p.z) < PLATE_OUTER_R + 0.3) return false;
    return this.reserved(x, z) === null && !this.g.insideCloche(cx, cz, 1);
  }
  canPlace(t: BuildType, x: number, z: number) {
    return Factory.cells(x, z, sizeOf(t)).every(([cx, cz]) => !this.at(cx, cz) && this.placeOk(cx, cz));
  }
  craneTooClose(x: number, z: number) {
    return this.list.some(b => b.type === 'harv' && Math.hypot(b.cx - (x + 1), b.cz - (z + 1)) < CRANE_MIN_GAP);
  }

  // null si construit, sinon la raison du refus
  build(t: BuildType, x: number, z: number, dir: number): string | null {
    if (!this.unlocked(t)) return T('Verrouillé');
    if (!this.canPlace(t, x, z)) return sizeOf(t) > 1 ? F('Pas assez de place ({0} × {0} cases)', sizeOf(t)) : T('Emplacement impossible');
    if (t === 'harv' && this.craneTooClose(x, z)) return F("Trop près d'une autre grue ({0} cases minimum)", CRANE_MIN_GAP);
    const cost = this.costOf(t);
    if (this.g.money < cost) return T('Pas assez de pièces');
    this.g.money -= cost;
    const b = new Building(this.nextId++, t, x, z, dir & 3);
    this.add(b);
    this.recomputePower();
    this.g.meta.count('built', 1);
    this.g.emit({ type: 'built', text: t, pos: v3(b.cx, 0, b.cz), value: cost });
    if (t === 'belt') this.snapDocks();
    return null;
  }
  private add(b: Building) {
    this.version++;
    this.list.push(b);
    for (const [x, z] of Factory.cells(b.x, b.z, b.size)) this.grid.set(key(x, z), b);
  }
  demolish(x: number, z: number): number {
    const b = this.at(x, z);
    if (!b) return 0;
    const refund = Math.round(BUILDINGS[b.type].cost * BUILDINGS[b.type].growth ** (this.countOf(b.type) - 1) * 0.5 * this.g.meta.costMul);
    this.version++;
    this.list.splice(this.list.indexOf(b), 1);
    for (const [cx, cz] of Factory.cells(b.x, b.z, b.size)) this.grid.delete(key(cx, cz));
    this.recomputePower();
    this.g.money += refund;
    this.g.emit({ type: 'demolished', text: b.type, pos: v3(b.cx, 0, b.cz), value: refund });
    return refund;
  }
  rotate(x: number, z: number): boolean {
    const b = this.at(x, z);
    if (!b) return false;
    b.dir = (b.dir + 1) & 3; this.version++;
    this.g.emit({ type: 'rotated', n: b.id, pos: v3(b.cx, 0, b.cz) });
    return true;
  }
  setDir(b: Building, dir: number) { b.dir = dir; this.version++; this.snapDocks(); }

  // Un tapis posé devant un guichet du nid et qui ne mène nulle part se tourne vers lui
  snapDocks() {
    for (const d of NEST_DOCKS) {
      const b = this.at(d.x + d.ox, d.z + d.oz);
      if (!b || b.type !== 'belt') continue;
      const tx = b.x + DX[b.dir], tz = b.z + DZ[b.dir];
      if ((tx === d.x && tz === d.z) || this.at(tx, tz)) continue;
      for (let q = 0; q < 4; q++) if (DX[q] === -d.ox && DZ[q] === -d.oz) { b.dir = q; this.version++; }
    }
  }

  private recomputePower() {
    const wheels = this.list.filter(b => b.type === 'wheel');
    for (const b of this.list) {
      if (!needsPower(b.type)) continue;
      let best: Building | null = null, bd = Infinity;
      for (const w of wheels) {
        // du centre de la roue jusqu'au bord de la machine
        const d = Math.max(0, Math.hypot(w.cx - b.cx, w.cz - b.cz) - (b.ext - 0.5));
        if (d <= POWER_R && d < bd) { bd = d; best = w; }
      }
      b.powered = !!best;
      b.source = best ? best.id : -1;
    }
    this.powerGen++;
  }

  // (affichage) le tapis intégré n° i est-il branché ? 0 = sortie ; 1, 2, 3 = entrées gauche, droite, arrière
  portLinked(b: Building, i: number): boolean {
    const dx = DX[b.dir], dz = DZ[b.dir];
    if (i === 0) {
      const [px, pz] = b.portCell(), [ox, oz] = b.outCell();
      for (const d of NEST_DOCKS) if (d.x === ox && d.z === oz) return px === ox + d.ox && pz === oz + d.oz;
      const n = this.at(ox, oz);
      if (!n || n === b) return false;
      if (n.type === 'belt') return !(n.x + DX[n.dir] === px && n.z + DZ[n.dir] === pz);
      return this.inPort(n, ox, oz, px, pz);
    }
    if (!isBig(b.type)) return false;
    const ex = i === 1 ? dz : i === 2 ? -dz : -dx, ez = i === 1 ? -dx : i === 2 ? dx : -dz;
    const cx = b.x + ex, cz = b.z + ez, m = this.at(cx + ex, cz + ez);
    if (!m || m === b || !hasOutput(m.type)) return false;
    const [mx, mz] = m.outCell();
    return mx === cx && mz === cz;
  }

  // l'objet arrive-t-il de face par une entrée de la machine (milieu d'un côté autre que la sortie) ?
  private inPort(b: Building, x: number, z: number, fx: number, fz: number): boolean {
    if (!hasInputs(b.type)) return false;
    const ex = x - b.x, ez = z - b.z;
    if (Math.abs(ex) + Math.abs(ez) !== 1 || (ex === DX[b.dir] && ez === DZ[b.dir])) return false;
    return fx === x + ex && fz === z + ez;
  }

  // ───── Échanges entre cases ─────
  private accept(x: number, z: number, item: Item, fx: number, fz: number): boolean {
    const t = this.at(x, z);
    if (!t) {
      // le guichet n'accepte que ce qui arrive de face
      for (const d of NEST_DOCKS) if (d.x === x && d.z === z && fx === x + d.ox && fz === z + d.oz) {
        const v = this.g.sellItem(item.t, item.q, valueMultOf(item.c + 1), 'belts');
        this.delivered++; if (item.t === 'royal') this.g.meta.count('sold', item.q);
        this.g.emit({ type: 'beltSold', value: v, text: item.t, cake: item.c, pos: v3(x + 0.5, 1, z + 0.5) });
        return true;
      }
      return false;
    }
    if (t.type === 'belt') {
      if (t.it) return false;
      const dx = DX[t.dir], dz = DZ[t.dir];
      if (t.x + dx === fx && t.z + dz === fz) return false; // pointe vers la source
      item.p = 0;
      item.ex = Math.sign(fx - t.x); item.ez = Math.sign(fz - t.z);
      if (Math.abs(item.ex) + Math.abs(item.ez) !== 1) { item.ex = -dx; item.ez = -dz; }
      t.it = item;
      t.stamp = this.tickN;
      return true;
    }
    const r = RECIPES[t.type];
    if (!r || !this.inPort(t, x, z, fx, fz) || item.t !== r.inp || t.stock >= r.max) return false;
    addStock(t, item.c, item.q);
    this.g.emit({ type: 'portIn', n: t.id, text: item.t, cake: item.c, pos: v3(x - t.x, 0, z - t.z) });
    return true;
  }

  // La production passe d'abord sur le tapis de sortie intégré, s'il est libre
  private push(b: Building, item: Item): boolean {
    if (b.outIt) return false;
    b.outIt = item; b.outP = 0;
    return true;
  }
  private tickOut(b: Building, dt: number, speed: number) {
    if (!b.powered) { b.state = 'nopower'; return; }
    const it = b.outIt;
    if (!it) return;
    b.outP = Math.min(1, b.outP + speed * dt);
    if (b.outP < 1) return;
    const [px, pz] = b.portCell();
    if (this.accept(px + DX[b.dir], pz + DZ[b.dir], it, px, pz)) { b.outIt = null; b.outP = 0; }
    else b.state = 'blocked';
  }

  // ───── Pas de simulation ─────
  tick(dt: number) {
    this.tickN++;
    const u = this.g.upg, M = this.g.meta, belt = FX.belt(u.oil) * M.mod('belt'), fac = FX.factory(u.chefs) * M.mod('factory'), rate = FX.hRate(u.turbo), range = FX.hRange(u.turbo), L = this.list;
    for (let n = 0; n < L.length; n++) {
      const b = L[n];
      if (b.it) { b.it.px = b.it.x; b.it.pz = b.it.z; }
      if (b.anim > 0 && !hasInputs(b.type)) b.anim = Math.max(0, b.anim - dt * 3);
    }
    for (let n = 0; n < L.length; n++) {
      const b = L[n];
      if (b.web > 0) { b.web -= dt; b.state = 'webbed'; if (b.web <= 0) { b.web = 0; b.state = 'ok'; this.g.emit({ type: 'unwebbed', n: b.id, pos: v3(b.cx, 1, b.cz) }); } continue; }
      switch (b.type) {
        case 'belt': this.tickBelt(b, dt, belt); break;
        case 'harv': this.tickHarv(b, dt, rate, range); this.tickOut(b, dt, belt); break;
        case 'store': this.tickStore(b, dt); this.tickOut(b, dt, belt); break;
        case 'wheel': break;
        case 'cream': if (b.powered) this.g.war.fire(b, dt); else b.state = 'nopower'; break;
        default: this.tickFactory(b, dt, fac); this.tickOut(b, dt, belt);
      }
    }
    // positions : courbe bord d'entrée → centre → bord de sortie
    for (let n = 0; n < L.length; n++) {
      const b = L[n], it = b.it;
      if (!it) continue;
      const t = Math.min(it.p, 1), a = (1 - t) * (1 - t), c = t * t;
      it.x = b.x + 0.5 + (a * it.ex + c * DX[b.dir]) * 0.5;
      it.z = b.z + 0.5 + (a * it.ez + c * DZ[b.dir]) * 0.5;
      if (it.fresh) { it.px = it.x; it.pz = it.z; it.fresh = false; }
    }
  }

  private tickBelt(b: Building, dt: number, speed: number) {
    // on remonte la chaîne : le tapis suivant avance d'abord (sans récursion, les longues lignes sont permises)
    const chain: Building[] = [];
    let c: Building | null = b;
    while (c && c.type === 'belt' && c.stamp !== this.tickN) {
      c.stamp = this.tickN;
      chain.push(c);
      if (!c.powered || !c.it || c.it.p + speed * dt < 1) break;
      c = this.at(c.x + DX[c.dir], c.z + DZ[c.dir]);
    }
    for (let i = chain.length - 1; i >= 0; i--) {
      const q = chain[i], it = q.it;
      if (!q.powered || !it) continue;
      it.p += speed * dt;
      if (it.p < 1) continue;
      const carry = it.p - 1;
      if (this.accept(q.x + DX[q.dir], q.z + DZ[q.dir], it, q.x, q.z)) {
        q.it = null;
        if (it.p === 0) it.p = Math.min(carry, 0.9);
      } else it.p = 1;
    }
  }

  private tickHarv(b: Building, dt: number, rate: number, range: number) {
    if (!b.powered) { b.state = 'nopower'; return; }
    if (b.state === 'nopower') b.state = 'ok';
    if (b.out) {
      if (!this.push(b, b.out)) { b.state = 'blocked'; return; }
      b.out = null; b.state = 'ok';
    }
    const period = 1 / HARV_PACKETS;
    b.acc += dt;
    while (b.acc >= period) {
      b.acc -= period;
      b.frac += rate / HARV_PACKETS;
      const want = Math.floor(b.frac);
      if (want <= 0) continue;
      const got = this.harvest(b, want, range);
      b.frac -= want;
      if (got <= 0) { b.state = 'idle'; b.acc = 0; b.frac = 0; break; }
      const item = new Item('crumb', got, b.lastC);
      b.anim = 1;
      if (!this.push(b, item)) { b.out = item; b.state = 'blocked'; break; }
      b.state = 'ok';
    }
  }
  private harvCake(b: Building, range: number): CakeSim | null {
    const [mx, mz] = b.mast();
    let best: CakeSim | null = null, bd = CAKE_R + range + 1.5;
    for (const K of this.g.cakes) {
      if (!K.unlocked) continue;
      const d = Math.hypot(mx - K.cx, mz - K.cz);
      if (d < bd) { bd = d; best = K; }
    }
    return best;
  }
  private harvest(b: Building, need: number, range: number): number {
    let got = 0, K: CakeSim | null = b.tk >= 0 ? this.g.cakes[b.tk] : null;
    for (let guard = 0; need > 0 && guard < 50; guard++) {
      if (!K || b.target < 0 || K.cake[b.target] === 0) {
        const N = this.harvCake(b, range), [mx, mz] = b.mast();
        // un paquet ne mélange jamais deux gâteaux
        if (got > 0 && N !== K) break;
        K = N;
        b.target = K ? K.pickTopTarget(Math.floor(mx), Math.floor(mz), range) : -1;
        b.tk = K && b.target >= 0 ? K.index : -1;
        if (!K || b.target < 0) break;
        b.aim = K.wpos(b.target); b.aim.y += 1;
        b.lastC = K.index;
      }
      // la grue déterre la fève : on vide tout le bloc et elle apparaît
      const t = K.eat(b.target, b.target === K.feve && !K.found ? Infinity : need, 'harv');
      got += t; need -= t;
    }
    return got;
  }

  private tickStore(b: Building, dt: number) {
    if (b.out) {
      if (!this.push(b, b.out)) { b.state = 'blocked'; return; }
      b.out = null; b.state = 'ok';
    }
    if (b.stock <= 0) { b.state = b.outIt && b.outP >= 1 ? 'blocked' : 'idle'; b.acc = 0; return; }
    b.acc += dt;
    const period = 1 / STORE_RATE;
    while (b.acc >= period && b.stock > 0) {
      b.acc -= period;
      // une pile d'un seul gâteau à la fois : les couleurs ne se mélangent jamais
      const c = richest(b, 1e-9);
      if (c < 0) { b.stock = 0; break; }
      const q = Math.min(b.stockC[c], Math.max(STORE_PACK_MIN, Math.ceil(b.stock * STORE_PACK_FRAC)));
      addStock(b, c, -q);
      const item = new Item('crumb', q, c);
      b.anim = 1;
      if (!this.push(b, item)) { b.out = item; b.state = 'blocked'; return; }
      b.state = 'ok';
    }
  }

  private tickFactory(b: Building, dt: number, speed: number) {
    const r = RECIPES[b.type]!;
    if (!b.powered) { b.state = 'nopower'; return; }
    if (b.state === 'nopower') b.state = 'ok';
    if (b.out) {
      if (!this.push(b, b.out)) { b.state = 'blocked'; return; }
      b.out = null; b.state = 'ok';
    }
    if (b.batch > 0) {
      b.timer -= dt * speed;
      b.anim = Math.min(1, b.anim + dt * 4);
      if (b.timer <= 0) {
        const it = new Item(r.outp, b.batch, b.batchC);
        if (r.outp === 'royal') this.g.meta.count('royal', b.batch);
        b.batch = 0;
        this.g.emit({ type: 'produced', text: r.outp, pos: v3(b.cx, 1.5, b.cz) });
        if (!this.push(b, it)) { b.out = it; b.state = 'blocked'; }
      }
      return;
    }
    b.anim = Math.max(0, b.anim - dt * 2);
    // une fournée = des ingrédients d'un même gâteau (sa couleur et sa valeur passent au produit)
    const c = richest(b, r.need);
    if (c < 0) { if (b.state === 'ok' && !b.outIt) b.state = 'idle'; return; }
    b.state = 'ok';
    b.batch = Math.min(BATCH, Math.floor(b.stockC[c] / r.need));
    addStock(b, c, -b.batch * r.need);
    b.batchC = c;
    b.timer = r.time;
  }

  // ───── Entrepôts ─────
  // candidats pour les ouvrières d'un gâteau : pas pleins, pas trop loin, déposés du côté du gâteau
  storesFor(K: CakeSim): { id: number; x: number; z: number }[] {
    const r: { id: number; x: number; z: number }[] = [];
    for (const b of this.list) {
      if (b.type !== 'store' || b.stock >= STORE_MAX * 0.95) continue;
      const dx = K.cx - b.cx, dz = K.cz - b.cz, l = Math.hypot(dx, dz);
      if (l > CAKE_R + 25) continue;
      r.push({ id: b.id, x: b.cx + (dx / l) * 2.2, z: b.cz + (dz / l) * 2.2 });
    }
    return r;
  }
  deposit(w: Worker, id: number) {
    const b = this.byId(id);
    if (!b) { this.g.sellItem('crumb', w.loadV > 0 ? w.loadV : w.load, 1, 'workers'); return; } // démoli entre-temps
    addStock(b, Math.max(0, w.loadC), w.load);
    b.anim = 1;
  }
  storeNear(x: number, z: number) {
    return this.list.find(b => b.type === 'store' && Math.abs(b.cx - x) < 2.3 && Math.abs(b.cz - z) < 2.3 && b.stock < STORE_MAX) ?? null;
  }
  // machine engluée la plus proche (guerrières et joueuse la libèrent)
  webbed(p: { x: number; z: number }, r: number): Building | null {
    let best: Building | null = null;
    for (const b of this.list) if (b.web > 0) { const d = Math.hypot(b.cx - p.x, b.cz - p.z); if (d < r) { r = d; best = b; } }
    return best;
  }
  playerDeposit(b: Building, p: Player = this.g.player): number {
    let left = Math.floor(Math.min(p.bag, STORE_MAX - b.stock)), q = 0;
    for (let c = 0; c < NB_CAKES && left > 0; c++) {
      const t = Math.min(left, p.bagC[c]);
      if (t <= 0) continue;
      addStock(b, c, t);
      p.bagC[c] -= t; p.bagV -= t * valueMultOf(c + 1);
      left -= t; q += t;
    }
    p.bag -= q;
    if (p.bag <= 0) { p.bag = 0; p.bagV = 0; }
    b.anim = 1;
    return q;
  }

  // un coup de mandibule dans la toile
  tear(b: Building) { if (b.web > 0) b.web = Math.max(0.01, b.web - 9); }
  // coop : reprend le plan de l'hôte, en gardant les bâtiments inchangés (pas de saut des objets en route)
  mirror(rows: number[][], ids: number[]) {
    const old = new Map(this.list.map(b => [`${b.type}/${b.x}/${b.z}`, b])), same = rows.length === this.list.length && this.list.every((b, i) => BUILD_ORDER[rows[i][0]] === b.type && rows[i][1] === b.x && rows[i][2] === b.z && b.id === ids[i]);
    if (same) { let turned = false; this.list.forEach((b, i) => { if (b.dir !== rows[i][3]) { b.dir = rows[i][3]; turned = true; } }); if (turned) this.version++; return; }
    this.list.length = 0; this.grid.clear();
    rows.forEach((a, i) => {
      const type = BUILD_ORDER[a[0]], was = old.get(`${type}/${a[1]}/${a[2]}`), b = was && was.id === ids[i] ? was : new Building(ids[i], type, a[1], a[2], a[3] & 3);
      b.dir = a[3] & 3; if (was && b !== was) { b.it = was.it; b.outIt = was.outIt; b.outP = was.outP; }
      this.add(b); this.nextId = Math.max(this.nextId, ids[i] + 1);
    });
    this.recomputePower();
  }
  setStock(b: Building, q: number[]) { for (let c = 0; c < NB_CAKES; c++) b.stockC[c] = q[c] ?? 0; addStock(b, 0, 0); }

  clear() { this.delivered = 0; this.list.length = this.refunded.length = 0; this.grid.clear(); this.version++; this.powerGen++; }

  // ───── Sauvegarde : [type, x, z, dir, stock gâteau 1 … 6] ─────
  serialize(): number[][] {
    return this.list.map(b => [BUILD_ORDER.indexOf(b.type), b.x, b.z, b.dir, ...(b.stock > 0 ? b.stockC.map(Math.round) : [])]);
  }
  // old : partie d'avant le recul de la galette de 3 cases
  restore(rows: number[][], old = false) {
    const reach = CAKE_R + FX.hRange(this.g.upg.turbo) + 0.5, K = CAKE_POS[0], sum = new Map<BuildType, number>();
    for (const a of rows) {
      const type = BUILD_ORDER[a[0]];
      if (!type) continue;
      const b = new Building(this.nextId++, type, a[1], a[2], a[3] & 3), [mx, mz] = b.mast(), n = sum.get(type) ?? 0; sum.set(type, n + 1);
      // plus la place (objet du décor déplacé…), ou grue que la galette a quittée : remboursé au prix payé
      if (!this.canPlace(type, a[1], a[2]) || (old && type === 'harv' && Math.hypot(mx, mz) <= reach && Math.hypot(mx - K.x, mz - K.z) > reach)) {
        this.g.money += Math.round(BUILDINGS[type].cost * BUILDINGS[type].growth ** n * this.g.meta.costMul); this.refunded.push(type); continue;
      }
      for (let c = 0; c < NB_CAKES; c++) if (a[4 + c]) addStock(b, c, a[4 + c]);
      this.add(b);
    }
    this.recomputePower();
  }
}

function addStock(b: Building, c: number, q: number) {
  b.stockC[c] = Math.max(0, b.stockC[c] + q);
  let s = 0;
  for (const v of b.stockC) s += v;
  b.stock = s;
}
// le gâteau dont la machine a le plus de stock (au moins `need`), -1 sinon
function richest(b: Building, need: number) {
  let best = -1;
  for (let c = 0; c < NB_CAKES; c++) if (b.stockC[c] >= need && (best < 0 || b.stockC[c] > b.stockC[best])) best = c;
  return best;
}
