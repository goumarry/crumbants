// ─────────────────────────────────────────────────────────────
// État de la partie : argent, améliorations, fourmi joueuse, gâteaux,
// fève, revenus, sauvegarde. Aucun rendu : le rendu lit cet état et
// vide la file d'événements à chaque image.
// ─────────────────────────────────────────────────────────────
import { AREA, BEES, BLOCKS, CAKE_POS, CAKE_R, CLOCHE_R, DROPS, FX, GRAVITY, ITEMS, LAYERS, NB_CAKES, NEST, NEST_SELL_R, PUB_STEP, SCENT, SPAWN, TROPHY_BONUS, UPG, UPGRADES, upgCost, type ItemType } from '../core/cfg';
import { v3, type V3 } from '../core/math';
import { T } from '../core/lang';
import { CAKE_H0, SWEETS } from './cake';
import { CakeSim } from './gallery';
import { Colony } from './workers';
import { Factory } from './factory';
import { LooseCrumbs, type Loose } from './loose';
import { GOALS, Meta } from './meta';
import { inMoveArea, props } from './terrain';
import { War } from './war';

export interface GameEvent {
  type: 'collapse' | 'land' | 'crush' | 'enraged' | 'feveReveal' | 'feveHint' | 'feveCrumbs' | 'fevePickup' | 'feveFound' | 'victory' | 'trophy'
    | 'buy' | 'info' | 'workerBite' | 'built' | 'demolished' | 'rotated' | 'beltSold' | 'portIn' | 'produced'
    | 'bite' | 'drop' | 'sold' | 'bagFull' | 'deposit' | 'help' | 'loose'
    | 'raidWarn' | 'raid' | 'raidOver' | 'foeHit' | 'foeDead' | 'foeBite' | 'steal' | 'stolen' | 'lootBack' | 'webbed' | 'unwebbed' | 'cream' | 'creamLand' | 'spit' | 'webLand' | 'guardKo' | 'guardDead' | 'prowl' | 'hurt' | 'ko' | 'revive'
    | 'bossWarn' | 'bossRise' | 'bossLand' | 'bossRoar' | 'bossWind' | 'bossSlam' | 'bossBump' | 'bossDead'
    | 'goal' | 'achievement' | 'dailyDone' | 'streak' | 'lady' | 'ladyGot' | 'hat' | 'gift';
  cake?: number; n?: number; who?: string; pos?: V3; value?: number; text?: string;
  pid?: number;                                         // coop : la fourmi à l'origine de l'événement
}
export interface FeveObject { cake: number; pos: V3; vy: number; carried: boolean; by: number }
export interface BiteResult { taken: number; full: boolean; onFeve: boolean; found: { drop: { id: string }; gain: number }[]; combo?: number }
type Src = 'me' | 'workers' | 'belts';
// friandises : valeur en bouchées, plafonnée à quelques blocs ; une bouchée sur huit, quand on enchaîne, compte double
export const SWEET_BITES = [0, 20, 60, 180], SWEET_BLOCKS = [0, 2, 6, 20], COMBO = 8;

export class Player {
  constructor(public id = 0) {}                         // 0 : cette fourmi-ci ; les autres viennent de la coop
  pos = v3(SPAWN.x, 0, SPAWN.z);
  bag = 0;
  bagV = 0;                                             // valeur cumulée du sac
  bagC: number[] = new Array(NB_CAKES).fill(0);         // miettes par gâteau d'origine
  name = 'Fourmi';
  color = 0;
  hat = '';                                             // chapeau porté (hats.ts)
  combo = 0; comboT = -9;                               // bouchées enchaînées, heure de la dernière
  maxHp = 5;                                            // + 1 par armure de sucre
  hp = 5; inv = 0; ko = 0; slow = 0; healT = 0;         // cœurs, invulnérabilité, assommée, engluée
  // gâteau dont viennent la plupart des miettes (couleur affichée)
  get bagCake() { let b = 0; for (let c = 1; c < NB_CAKES; c++) if (this.bagC[c] > this.bagC[b]) b = c; return b; }
}

const sum = (a: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
const ring = () => new Float64Array(10);

export class GameState {
  readonly upg: Record<string, number> = Object.fromEntries(UPGRADES.map(u => [u.id, 0]));
  money = 0;
  earned = 0;
  crumbsEaten = 0;
  dropCount = 0;
  playTime = 0;
  trophies: boolean[] = new Array(NB_CAKES).fill(false);
  crowns = 0;
  feveObj: FeveObject | null = null;
  readonly events: GameEvent[] = [];
  readonly player = new Player();
  readonly cakes: CakeSim[];
  readonly colony: Colony;
  readonly factory: Factory;
  readonly war: War; readonly meta: Meta; readonly loose: LooseCrumbs;
  mirror = false;                                       // coop : cette partie reflète celle d'un hôte
  readonly mates: Player[] = [];                        // coop : les autres fourmis
  private everyone: Player[] = [];
  passive = 0;                                          // revenu moyen de la colonie sans la joueuse

  savedAt = 0;
  // sur 10 s glissantes : revenus et miettes croquées, par source
  private rev = { me: ring(), workers: ring(), belts: ring() };
  private crumbs = { me: ring(), worker: ring(), harv: ring() };
  private slot = -1;

  constructor(readonly rand: () => number = Math.random) {
    this.colony = new Colony(this);
    this.factory = new Factory(this); this.war = new War(this); this.meta = new Meta(this); this.loose = new LooseCrumbs(this);
    this.cakes = Array.from({ length: NB_CAKES }, (_, i) => new CakeSim(this, i));
  }

  emit(e: GameEvent) { this.events.push(e); }
  players() { if (this.everyone.length !== this.mates.length + 1) this.everyone = [this.player, ...this.mates]; return this.everyone; }
  // éparpille n miettes en quelques morceaux
  spill(p: V3, n: number, cake: number, parts: number) {
    if (n < 1) return;
    const k = Math.min(parts, Math.max(1, Math.floor(n)));
    for (let i = 0; i < k; i++) { const c = this.loose.add(p, n / k, Math.max(0, cake)); if (c && this.onSpill) this.onSpill(c); }
  }
  onSpill: ((c: Loose) => void) | null = null;
  takeLoose(p: Player, c: Loose) {
    if (this.mirror) return;
    const t = Math.min(Math.floor(c.n), this.stats().cap - p.bag), K = this.cakes[c.cake];
    if (t > 0) { p.bag += t; p.bagV += t * K.vm; p.bagC[c.cake] += t; }
    if (p.id === 0) this.meta.count('loose', 1);
    this.emit({ type: 'loose', cake: c.cake, n: p.id, value: t, pos: v3(c.x, c.y, c.z) });
  }

  // ───── Requêtes spatiales ─────
  cakeAtCell(x: number, z: number) {
    for (const K of this.cakes) if (K.onCake(x, z)) return K;
    return null;
  }
  cakeNear(x: number, z: number, margin = 2) {
    const r2 = (CAKE_R + margin) ** 2;
    for (const K of this.cakes) if ((x - K.cx) ** 2 + (z - K.cz) ** 2 <= r2) return K;
    return null;
  }
  insideCloche(x: number, z: number, margin = 0) {
    const r2 = (CLOCHE_R + margin) ** 2;
    for (const K of this.cakes) if (!K.unlocked && (x - K.cx) ** 2 + (z - K.cz) ** 2 < r2) return true;
    return false;
  }
  // gâteau débloqué le plus proche
  currentCake(x: number, z: number) {
    let best = this.cakes[0], bd = Infinity;
    for (const K of this.cakes) {
      const d = (x - K.cx) ** 2 + (z - K.cz) ** 2;
      if (K.unlocked && d < bd) { bd = d; best = K; }
    }
    return best;
  }
  // celui dont on cherche la fève
  feveCake() { return this.cakes.find(K => K.unlocked && !K.found) ?? null; }
  // où se pose le taxi : à côté du bourdon du nid (-1) ou d'un gâteau
  landing(k: number): V3 {
    const b = BEES[Math.max(0, k)];
    for (let i = 0; i < 48; i++) {
      const q = b.yaw + (i & 1 ? 1 : -1) * Math.ceil((i % 16) / 2) * 0.39, r = 3.2 + 0.8 * Math.floor(i / 16), x = b.x + Math.sin(q) * r, z = b.z + Math.cos(q) * r;
      if (inMoveArea(x, z) && !props.blocked(x, z, 0.8) && !this.cakeNear(x, z, 1) && !this.factory.at(Math.floor(x), Math.floor(z))) return v3(x, 0, z);
    }
    return v3(b.x + Math.sin(b.yaw) * 3.2, 0, b.z + Math.cos(b.yaw) * 3.2);
  }
  nearNest(x: number, z: number) { return Math.hypot(x - NEST.x, z - NEST.z) <= NEST_SELL_R; }

  // ───── Économie ─────
  get trophyCount() { let n = 0; for (const t of this.trophies) if (t) n++; return n; }
  gmult() { return (1 + PUB_STEP * this.upg.pub) * (1 + TROPHY_BONUS * this.trophyCount) * this.meta.gain(); }
  cost(id: string, l = this.upg[id]) { return Math.round(upgCost(id, l) * this.meta.costMul); }
  noteCrumbs(who: 'me' | 'worker' | 'harv', n: number) { this.crumbs[who][Math.floor(this.playTime) % 10] += n; }
  crumbRate() { const c = this.crumbs; return { me: sum(c.me) / 10, workers: sum(c.worker) / 10, cranes: sum(c.harv) / 10 }; }
  income() { return (sum(this.rev.me) + sum(this.rev.workers) + sum(this.rev.belts)) / 10; }
  earn(v: number, src: Src | null) {
    this.money += v; this.earned += v;
    if (src) this.rev[src][Math.floor(this.playTime) % 10] += v;
  }
  sellItem(t: ItemType, q: number, m: number, src: Src) {
    const v = ITEMS[t].value * q * m * this.gmult();
    this.earn(v, src);
    return v;
  }
  stats() { const u = this.upg, M = this.meta, k = (1 + 0.25 * M.perks.croc) * 1.5 ** u.geant; return { bite: Math.round(FX.bite(u.mand) * k * M.mod('bite')), cap: Math.round(FX.cap(u.sac) * k * M.mod('cap')), cooldown: FX.cooldown(u.mach), speed: FX.speed(u.pattes) * M.mod('speed') }; }

  // ───── Fourmi joueuse ─────
  playerBite(K: CakeSim, b: number, p: Player = this.player): BiteResult {
    const st = this.stats(), res: BiteResult = { taken: 0, full: false, onFeve: false, found: [] };
    if (!K.unlocked) return res;
    const luck = (1 + 0.5 * this.meta.perks.flair) * this.meta.mod('drops');
    // La fève se dégage par gros morceaux (≈ 6 bouchées), même sac plein ; ses miettes sont vendues sur-le-champ.
    if (b === K.feve && !K.found) {
      const fp = K.wpos(b); fp.y += 1.2;
      const t = K.eat(b, Math.max(st.bite, Math.ceil(K.cpv / 6)), 'me');
      this.crumbsEaten += t;
      if (t > 0) this.emit({ type: 'feveCrumbs', value: this.sellItem('crumb', t, K.vm, 'me'), pos: fp });
      res.taken = t; res.full = p.bag >= st.cap; res.onFeve = true;
      return res;
    }
    const room = st.cap - p.bag;
    if (room <= 0) { res.full = true; return res; }
    // en rythme : la huitième bouchée d'affilée est une grosse bouchée
    p.combo = this.playTime - p.comboT < st.cooldown + 0.9 ? p.combo + 1 : 1; p.comboT = this.playTime; res.combo = p.combo;
    const sweet = K.sweet(b), taken = K.eat(b, Math.min(st.bite * (p.combo % COMBO ? 1 : 2), room), 'me');
    if (sweet && K.cake[b] === 0) {
      const gain = Math.min(SWEET_BITES[sweet] * st.bite, SWEET_BLOCKS[sweet] * K.cpv) * K.vm * this.gmult();
      this.earn(gain, 'me'); this.meta.count('sweets', 1); if (sweet === 3) this.meta.frenzy = Math.max(this.meta.frenzy, 12);
      res.found.push({ drop: { id: SWEETS[sweet] }, gain });
    }
    p.bag += taken; p.bagV += taken * K.vm; p.bagC[K.index] += taken;
    this.crumbsEaten += taken; this.meta.count('hand', taken); this.meta.count('bites', 1);
    // un tirage par miette croquée (au-delà de 2000, le nombre attendu suffit)
    const draws = Math.min(taken, 2000), each = draws ? taken / draws : 0;
    for (let n = 0; n < draws; n++) {
      let r = this.rand();
      for (const d of DROPS) {
        if (r < d.p * luck) {
          const gain = d.value * this.gmult() * K.vm * each;
          this.dropCount++; this.meta.count('drops', 1);
          this.earn(gain, 'me');
          res.found.push({ drop: d, gain });
          break;
        }
        r -= d.p * luck;
      }
    }
    res.taken = taken; res.full = p.bag >= st.cap;
    return res;
  }
  playerSell(p: Player = this.player): number {
    if (p.bag <= 0) return 0;
    const v = this.sellItem('crumb', p.bagV > 0 ? p.bagV : p.bag, 1, 'me');
    p.bag = 0; p.bagV = 0; p.bagC.fill(0);
    return v;
  }

  // ───── Fève ─────
  pickupFeve(by = 0): boolean {
    const o = this.feveObj;
    if (!o || o.carried) return false;
    o.carried = true; o.by = by;
    this.emit({ type: 'fevePickup', cake: o.cake, pos: { ...o.pos } });
    return true;
  }
  private tickFeve(dt: number) {
    const o = this.feveObj;
    if (!o) return;
    const p = (this.players().find(q => q.id === o.by) ?? this.player).pos;
    if (o.carried) {
      o.pos.x = p.x; o.pos.y = p.y + 0.6; o.pos.z = p.z;
      if (this.nearNest(p.x, p.z)) this.feveFound(this.cakes[o.cake]);
      return;
    }
    // posée : elle tombe s'il n'y a rien dessous, remonte si un éboulis la recouvre
    const K = this.cakes[o.cake], x = Math.floor(o.pos.x), z = Math.floor(o.pos.z), y = Math.floor(o.pos.y + 0.01);
    if (K.solidAt(x, y, z)) { o.pos.y = y + 1; o.vy = 0; return; }
    let floor = 0;
    for (let q = Math.min(LAYERS - 1, y); q >= 0; q--) if (K.solidAt(x, q, z)) { floor = q + 1; break; }
    if (o.pos.y > floor) { o.vy = Math.min(20, o.vy + GRAVITY * dt); o.pos.y = Math.max(floor, o.pos.y - o.vy * dt); }
    else o.vy = 0;
  }
  private feveFound(K: CakeSim) {
    if (K.found) return;
    K.found = true;
    this.feveObj = null;
    this.crowns++; this.meta.count('feves', 1);
    const bonus = Math.max(1000, 0.3 * K.remaining) * K.vm * this.gmult(), next = K.index + 1;
    this.earn(bonus, null);
    const unlocked = next < NB_CAKES && !this.cakes[next].unlocked;
    if (unlocked) this.cakes[next].unlocked = true;
    this.emit({ type: 'feveFound', cake: K.index, value: bonus, n: unlocked ? next : -1, pos: { ...this.player.pos } });
    if (this.cakes.every(c => c.found)) { this.emit({ type: 'victory' }); this.war.summon(); }
  }

  // ───── Boutique ─────
  canBuy(id: string): { ok: boolean; why: '' | 'max' | 'req' | 'money'; cost: number } {
    const u = UPG[id], l = this.upg[id];
    if (l >= u.max) return { ok: false, why: 'max', cost: 0 };
    const cost = this.cost(id, l);
    if (u.req?.startsWith('cake') ? !this.cakes[+u.req.slice(4) - 1].unlocked : u.req && this.upg[u.req] < 1) return { ok: false, why: 'req', cost };
    return this.money < cost ? { ok: false, why: 'money', cost } : { ok: true, why: '', cost };
  }
  buy(id: string): boolean {
    const c = this.canBuy(id);
    if (!c.ok) return false;
    this.money -= c.cost;
    this.upg[id]++; this.meta.count('buys', 1);
    if (id === 'recruit') this.colony.sync();
    this.emit({ type: 'buy', text: T(UPG[id].name), value: c.cost });
    return true;
  }

  // ───── Pas de simulation (20 Hz) ─────
  tick(dt: number) {
    const before = this.playTime;
    this.playTime += dt;
    const slot = Math.floor(this.playTime) % 10;
    if (slot !== this.slot) {
      this.slot = slot;
      if (this.playTime > 12) this.passive += ((sum(this.rev.workers) + sum(this.rev.belts)) / 10 / ((this.meta.frenzy > 0 ? 3 : 1) * (this.meta.boost > 0 ? 2 : 1)) - this.passive) * 0.04;
      for (const a of [this.rev.me, this.rev.workers, this.rev.belts, this.crumbs.me, this.crumbs.worker, this.crumbs.harv]) a[slot] = 0;
    }
    for (const K of this.cakes) { K.feveGravity(); K.processStability(); K.tickFalling(dt); }
    this.tickFeve(dt);
    this.colony.tick(dt);
    this.war.tick(dt);
    this.factory.tick(dt);
    this.loose.tick(dt);
    this.meta.tick(dt);
    if (Math.floor(this.playTime * 2) !== Math.floor(before * 2)) {
      for (const K of this.cakes) {
        K.checkRage();
        // l'odeur de la fève finit par la trahir
        if (K.unlocked && !K.found && !K.feveHint && K.feve >= 0 && 1 - K.remaining / K.total > SCENT[K.index]) { K.feveHint = true; const p = K.wpos(K.feve); this.emit({ type: 'feveHint', cake: K.index, text: 'scent', pos: v3(p.x, p.y + 0.5, p.z) }); }
        if (this.trophies[K.index] || !K.unlocked || K.remaining > 0.5) continue;
        this.trophies[K.index] = true;
        this.meta.count('trophies', 1);
        this.emit({ type: 'trophy', cake: K.index, n: this.trophyCount });
      }
      this.colony.checkEmptyCakes();
    }
  }

  // Nouvelle partie sans recharger la page (les vues gardent les mêmes objets)
  reset(name: string, color: number, keepMeta = false) {
    if (!keepMeta) this.meta.clear();
    this.war.clear(); this.loose.clear(); this.passive = 0;
    this.money = this.earned = this.crumbsEaten = this.dropCount = this.playTime = this.crowns = 0;
    this.trophies.fill(false); this.feveObj = null; this.events.length = 0; this.slot = -1;
    for (const r of [this.rev, this.crumbs]) for (const a of Object.values(r)) a.fill(0);
    for (const u of UPGRADES) this.upg[u.id] = 0;
    this.colony.clear(); this.factory.clear();
    for (const K of this.cakes) K.reset();
    Object.assign(this.player, new Player(this.player.id), { name, color, hat: keepMeta ? this.player.hat : '', pos: Object.assign(this.player.pos, v3(SPAWN.x, 0, SPAWN.z)) });
    if (keepMeta) this.meta.startBonus();
  }
  // Arachna battue : on range la nappe, et on recommence plus loin, plus fort
  nextPicnic(mood: string) {
    const M = this.meta, j = M.jellyReward(), p = this.player;
    M.jelly += j; M.picnic++; M.mood = mood; M.goal = 999; M.frenzy = 0;
    this.reset(p.name, p.color, true);
    return j;
  }

  // ───────────── Sauvegarde ─────────────
  serialize(): string {
    const p = this.player, o = this.feveObj;
    return JSON.stringify({
      v: 1, map: 2, money: this.money, earned: this.earned, crumbs: this.crumbsEaten, drops: this.dropCount, time: this.playTime, crowns: this.crowns,
      trophies: this.trophies.map(Number), upg: this.upg, at: Date.now(), passive: +this.passive.toFixed(2), war: this.war.serialize(), meta: this.meta.serialize(), belt: this.factory.delivered,
      player: { pos: [p.pos.x, p.pos.y, p.pos.z].map(v => +v.toFixed(2)), bag: p.bag, bagV: p.bagV, bagC: p.bagC, name: p.name, color: p.color, hat: p.hat },
      cakes: this.cakes.map(K => packCake(K)),
      feve: o ? [o.cake, o.pos.x, o.pos.y, o.pos.z, o.carried ? 1 : 0] : null,
      alloc: this.colony.alloc, recruitTo: this.colony.recruitTo, buildings: this.factory.serialize(),
    });
  }
  // À appeler sur une partie neuve, une fois le décor chargé (les bâtiments vérifient leur place)
  load(text: string): boolean {
    try {
      const d = JSON.parse(text);
      if (d?.v !== 1) return false;
      const num = (v: unknown, def = 0) => (typeof v === 'number' && isFinite(v) ? v : def);
      const cakes = (d.cakes as PackedCake[]).slice(0, NB_CAKES).map(unpackCake);
      this.money = num(d.money); this.earned = num(d.earned); this.crumbsEaten = num(d.crumbs); this.dropCount = num(d.drops);
      this.playTime = num(d.time); this.crowns = num(d.crowns);
      this.trophies = this.trophies.map((_, i) => !!d.trophies?.[i]);
      for (const u of UPGRADES) this.upg[u.id] = Math.min(u.max, Math.max(0, num(d.upg?.[u.id])));
      const p = this.player, s = d.player;
      p.pos = v3(num(s.pos[0], SPAWN.x), num(s.pos[1]), num(s.pos[2], SPAWN.z));
      p.bag = num(s.bag); p.bagV = num(s.bagV); p.bagC = p.bagC.map((_, i) => num(s.bagC?.[i])); p.name = String(s.name ?? 'Fourmi').slice(0, 18); p.color = num(s.color); p.hat = String(s.hat ?? '');
      cakes.forEach((c, i) => {
        const K = this.cakes[i], q = d.cakes[i] as PackedCake;
        K.init(blocksOf(c.v, K.cpv), q.f);
        for (let b = 0; b < BLOCKS; b++) K.crust[b] = c.c[b] && K.cake[b] ? 1 : 0;
        K.unlocked = !!q.u || i === 0; K.found = !!q.o; K.feveHint = !!q.h;
        K.relax = num(q.r) >= 2 ? 2 : 0; for (const b of q.t ?? []) K.gone.add(b);
      });
      this.colony.alloc = this.colony.alloc.map((_, i) => num(d.alloc?.[i]));
      this.colony.recruitTo = num(d.recruitTo);
      if (d.feve) this.feveObj = { cake: d.feve[0], pos: v3(d.feve[1], d.feve[2], d.feve[3]), vy: 0, carried: !!d.feve[4], by: 0 };
      this.meta.load(d.meta); if (!this.meta.hats.has(p.hat)) p.hat = ''; this.war.load(d.war); this.passive = num(d.passive); this.savedAt = num(d.at);
      const old = num(d.map) < 2; this.factory.restore(d.buildings ?? [], old);
      // le décor a bougé : elle ne se réveille ni dans la pâte ni dans un objet
      if (old && Math.hypot(p.pos.x - CAKE_POS[0].x, p.pos.z - CAKE_POS[0].z) < CAKE_R + 14) p.pos = v3(SPAWN.x, 0, SPAWN.z);
      this.factory.delivered = num(d.belt);
      this.colony.sync();
      // partie d'avant la version 2.1 : objectifs déjà remplis passés sans récompense, et Arachna se réveille si tout est trouvé
      if (!d.meta) { const M = this.meta; M.counts.hand = this.crumbsEaten; M.counts.drops = this.dropCount; M.counts.feves = this.crowns; M.counts.trophies = this.trophyCount; M.counts.time = this.playTime / 60; while (M.goal < GOALS.length && GOALS[M.goal].val(this) >= GOALS[M.goal].need) M.goal++; }
      if (this.cakes.every(c => c.found) && this.war.boss === 0) this.war.summon();
      return true;
    } catch (e) {
      console.warn('Sauvegarde illisible', e);
      return false;
    }
  }
}

// Blocs compressés par plages : 0 = intact (ou vide d'origine), 1 = mangé, 2 = moitié (éboulis), n + 3 = n miettes.
// Un gâteau intact tient en quelques octets, un gâteau très entamé en quelques dizaines de Ko.
interface PackedCake { u: number; o: number; h: number; r: number; f: number; d: string; c: string; t?: number[] }

function rle(n: number, at: (i: number) => number): string {
  const out: number[] = [];
  const varint = (v: number) => { while (v > 127) { out.push((v % 128) | 128); v = Math.floor(v / 128); } out.push(v); };
  for (let i = 0; i < n;) {
    const v = at(i);
    let j = i + 1;
    while (j < n && at(j) === v) j++;
    varint(v); varint(j - i);
    i = j;
  }
  let s = '';
  for (let i = 0; i < out.length; i += 8192) s += String.fromCharCode(...out.slice(i, i + 8192));
  return btoa(s);
}
function unrle(s: string, n: number): Float64Array {
  const raw = atob(s), res = new Float64Array(n);
  let p = 0, i = 0;
  const varint = () => { let v = 0, m = 1; for (;;) { const c = raw.charCodeAt(p++); v += (c & 127) * m; if (c < 128) return v; m *= 128; } };
  while (p < raw.length && i < n) { const v = varint(), e = Math.min(n, i + varint()); while (i < e) res[i++] = v; }
  if (i !== n) throw new Error('données tronquées');
  return res;
}
const intact = (b: number) => ((b / AREA) | 0) < CAKE_H0[b % AREA];

function packCake(K: CakeSim): PackedCake {
  // les blocs en train de tomber sont posés dans une COPIE : sauvegarder ne change rien au jeu en cours
  const cake = K.cake.slice(), crust = K.crust.slice();
  let feve = K.feve;
  for (const f of [...K.falling].sort((a, b) => a.y - b.y)) {
    const col = f.i + f.k * 78;
    let y = Math.min(LAYERS - 1, Math.ceil(f.y));
    while (y > 0 && cake[col + (y - 1) * AREA] === 0) y--;
    while (y < LAYERS && cake[col + y * AREA] !== 0) y++;
    if (y >= LAYERS) continue;
    const b = col + y * AREA;
    cake[b] = f.v; crust[b] = f.crust;
    if (f.feve) feve = b;
  }
  const half = Math.floor(K.cpv / 2);
  return {
    u: +K.unlocked, o: +K.found, h: +K.feveHint, r: K.relax, f: feve, t: [...K.gone],
    d: rle(BLOCKS, b => { const v = cake[b], o = intact(b); return v === (o ? K.cpv : 0) ? 0 : v === 0 ? 1 : v === half ? 2 : v + 3; }),
    c: rle(BLOCKS, b => crust[b] ^ ((b / AREA) | 0 ? (intact(b) && !intact(b + AREA) ? 1 : 0) : 0)),
  };
}
const unpackCake = (q: PackedCake) => ({
  v: unrle(q.d, BLOCKS),
  c: unrle(q.c, BLOCKS).map((v, b) => v ^ ((b / AREA) | 0 ? (intact(b) && !intact(b + AREA) ? 1 : 0) : 0)),
});
function blocksOf(v: Float64Array, cpv: number): Uint32Array {
  const r = new Uint32Array(BLOCKS), half = Math.floor(cpv / 2);
  for (let b = 0; b < BLOCKS; b++) r[b] = v[b] === 0 ? (intact(b) ? cpv : 0) : v[b] === 1 ? 0 : v[b] === 2 ? half : v[b] - 3;
  return r;
}
