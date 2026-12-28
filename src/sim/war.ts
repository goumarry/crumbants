// ─────────────────────────────────────────────────────────────
// La défense du nid : raids d'araignées, fourmis guerrières, canons à
// chantilly, et Arachna, la Veuve du pique-nique (combat final).
// Les bâtiments ne sont jamais détruits (englués, au pire), mais une
// guerrière à bout de forces meurt pour de bon : il faut la remplacer.
// ─────────────────────────────────────────────────────────────
import { ANT_H, BURROWS, CAKE_R, CAVE, CREAM, NEST, WAR, UPG } from '../core/cfg';
import { TAU, clamp, dist3, lerpAngle, v3, wrapPi, type V3 } from '../core/math';
import type { Building } from './factory';
import type { GameState, Player } from './game';
import { burrows, inMoveArea, nearestBurrow, plateH, props } from './terrain';

export type FoeKind = 'scout' | 'weaver' | 'brute' | 'boss';
export const FOES: FoeKind[] = ['scout', 'weaver', 'brute', 'boss'];
export const FOE: Record<FoeKind, { hp: number; speed: number; scale: number; reach: number; cd: number; radius: number }> = {
  scout: { hp: 34, speed: 4.3, scale: 1.1, reach: 1.5, cd: 1.5, radius: 0.8 },
  weaver: { hp: 60, speed: 3.6, scale: 1.45, reach: 1.8, cd: 2, radius: 1 },
  brute: { hp: 210, speed: 2.5, scale: 2.2, reach: 2.6, cd: 2.4, radius: 1.6 },
  boss: { hp: 60000, speed: 5, scale: 5.2, reach: 5, cd: 2, radius: 4 },
};
export type FoeState = 'walk' | 'flee' | 'dead' | 'windup' | 'charge' | 'slam' | 'spit' | 'tired' | 'roar' | 'rise' | 'sink';

export class Foe {
  prev: V3; yaw = 0; hp: number; max: number;
  state: FoeState = 'walk'; t = 0; cd = 1; hurt = 0; slow = 0; bite = 0;
  loot = 0; webs = 2; busy = 0;          // butin volé, toiles restantes, temps passé sur la cible
  dir = 0; next: FoeState = 'walk';      // Arachna : direction de charge, attaque qui suit l'élan
  brood = 3; combo = 0; hitBy = new Set<number>();
  constructor(readonly id: number, readonly kind: FoeKind, public pos: V3, k: number) {
    this.prev = { ...pos }; this.max = this.hp = Math.round(FOE[kind].hp * k);
  }
  get alive() { return this.state !== 'dead'; }
  // dehors, à portée de mandibules (ni encore sous terre, ni au fond de la grotte)
  get out() { return this.alive && !(this.state === 'rise' && (this.kind === 'boss' || this.t < 0.25)) && !(this.state === 'sink' && this.t > SINK * 0.6); }
}
export const RISE = 1.1, SINK = 1, STALK = 5; // sortir du terrier, y rentrer ; Arachna sort de sa grotte
export class Guard {
  prev: V3; yaw = 0; hp = 1; ko = 0; cd = 0; bite = 0; foe = -1; pathT = 0;
  constructor(public id: number, public pos: V3) { this.prev = { ...pos }; }
}
// projectiles en cloche : chantilly (vers une araignée) ou toile (vers le sol)
export interface Shot { id: number; web: boolean; from: V3; to: V3; t: number; dur: number; foe: number; r: number }

const at2 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const TURN = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9];

export class War {
  readonly foes: Foe[] = []; readonly guards: Guard[] = []; readonly shots: Shot[] = [];
  next = WAR.first; raids = 0; warned = false; from = 0; // secondes avant le raid, raids subis, terrier d'où il sort
  boss = 0;                    // 0 pas encore · 1 elle arrive ou se bat · 2 vaincue
  bossT = 0; fightT = 0; medal = 0;
  lone = 0; loneT = 0;         // avant la première fève : des rôdeuses isolées
  lost = 0;                    // guerrières tombées pendant ce raid
  private nextId = 1; private guardId = 1;
  constructor(private readonly g: GameState) {}

  get on() { return this.g.cakes[1].unlocked; }
  get queen() { return this.foes.find(f => f.kind === 'boss' && f.alive) ?? null; }
  get active() { return this.foes.some(f => f.alive && f.state !== 'flee' && f.state !== 'sink'); }
  get alarm() { return this.active || (this.on && this.next < WAR.warn); }
  // solidité des araignées : suit la progression, puis les pique-niques
  get power() { const g = this.g; return 1.6 ** Math.max(0, g.crowns - 1) * (1 + 0.06 * Math.min(27, this.raids)) * (1 + 0.6 * g.meta.picnic); }
  // la force de leurs coups monte moins vite que leur solidité
  get might() { return this.power ** 0.7; }
  guardHp() { return (90 + 45 * this.g.upg.fang) * (1 + 0.2 * this.g.meta.perks.soldat); }
  guardHit() { return 5 * 1.32 ** this.g.upg.fang * (1 + 0.2 * this.g.meta.perks.soldat); }
  playerHit() { return (7 + 1.6 * this.g.upg.mand) * 1.03 ** this.g.upg.mand * 1.25 ** this.g.upg.geant * (1 + 0.15 * this.g.meta.perks.croc); }
  creamHit() { return 12 * 1.35 ** this.g.upg.fang; }

  clear() { this.foes.length = this.guards.length = this.shots.length = 0; this.next = WAR.first; this.raids = this.boss = this.medal = this.lone = this.loneT = this.lost = 0; this.bossT = this.fightT = 0; this.warned = false; }

  // ───── Raids ─────
  private mouth(k: number): V3 { const b = burrows[k]; return v3(b.mx, 0, b.mz); }
  private pick() { return Math.floor(this.g.rand() * BURROWS.length); }
  // la n-ième à sortir du terrier k : elles se suivent
  private emerge(kind: FoeKind, k: number, n: number) {
    const b = burrows[k], f = this.spawn(kind, v3(b.x, -1.6, b.z)); f.state = 'rise'; f.t = -0.75 * n; f.dir = b.yaw + (this.g.rand() - 0.5) * 0.7; f.yaw = b.yaw; f.prev = { ...f.pos };
  }
  spawn(kind: FoeKind, pos: V3): Foe {
    const f = new Foe(this.nextId++, kind, pos, kind === 'boss' ? (1 + 0.5 * this.g.meta.picnic) * (1 + 0.5 * this.g.mates.length) : this.power * (1 + 0.35 * this.g.mates.length));
    f.yaw = Math.atan2(NEST.x - pos.x, NEST.z - pos.z);
    this.foes.push(f);
    return f;
  }
  startRaid() {
    const g = this.g, c = g.crowns, n = Math.min(16, 2 + c + Math.floor(this.raids / 3) + g.meta.picnic);
    for (let i = 0; i < n; i++) {
      const r = g.rand(), two = this.raids > 3 && i % 3 === 2; // les gros raids sortent de deux terriers
      this.emerge(c >= 2 && r < 0.12 + 0.04 * c ? 'brute' : r > 0.62 && (this.raids > 0 || c > 1) ? 'weaver' : 'scout', two ? (this.from + 1) % BURROWS.length : this.from, two ? (i - 2) / 3 : i - (this.raids > 3 ? Math.floor((i + 1) / 3) : 0));
    }
    this.raids++; this.warned = false; this.lost = 0;
    this.next = (WAR.every[0] + g.rand() * (WAR.every[1] - WAR.every[0])) / g.meta.mod('raids');
    g.emit({ type: 'raid', n, pos: this.mouth(this.from) });
  }
  // Premier frisson, bien avant les vrais raids : une ou deux voleuses, à chasser soi-même
  private prowl(dt: number) {
    const g = this.g; if (g.earned < WAR.scout * g.meta.costMul || g.crowns || this.foes.length) return;
    if (this.loneT <= 0) this.loneT = this.lone ? WAR.lone[0] + g.rand() * (WAR.lone[1] - WAR.lone[0]) : 25;
    if ((this.loneT -= dt) > 0) return;
    this.loneT = 0; this.lone++; this.lost = 0;
    const k = this.pick(), n = Math.min(3, Math.ceil(this.lone / 2));
    for (let i = 0; i < n; i++) this.emerge('scout', k, i);
    g.emit({ type: 'prowl', n, pos: this.mouth(k) });
  }
  summon() { if (this.boss !== 0) return; this.boss = 1; this.bossT = WAR.bossWait; this.g.emit({ type: 'bossWarn', n: WAR.bossWait }); }

  // ───── Dégâts ─────
  hit(f: Foe, dmg: number, by: 'me' | 'guard' | 'cream', pid = 0) {
    if (!f.out) return;
    if (f.state === 'tired') dmg *= 1.6;
    if (f.kind === 'boss') dmg *= by === 'me' ? 1.5 : 0.35; // le combat se gagne aussi à la mandibule
    f.hp -= dmg; f.hurt = 1;
    if (by === 'me') f.busy = 0;
    this.g.emit({ type: 'foeHit', n: f.id, value: dmg, who: by, cake: pid, pos: v3(f.pos.x, f.pos.y + 0.6 * FOE[f.kind].scale, f.pos.z) });
    if (f.hp > 0) return;
    f.hp = 0; f.state = 'dead'; f.t = 0;
    const g = this.g, pos = v3(f.pos.x, 0.6, f.pos.z);
    g.meta.count('kills', 1);
    if (f.loot > 0) { g.money += f.loot; g.emit({ type: 'lootBack', value: f.loot, pos }); f.loot = 0; }
    if (f.kind === 'boss') {
      this.boss = 2;
      this.medal = this.fightT < 100 ? 3 : this.fightT < 210 ? 2 : 1;
      for (const o of this.foes) if (o.alive && o.state !== 'sink') { o.state = 'flee'; o.busy = 0; }
      this.shots.length = 0;
      g.meta.count('boss', 1);
      g.emit({ type: 'bossDead', n: this.medal, pos });
      return;
    }
    const k = f.kind === 'scout' ? 1 : f.kind === 'weaver' ? 1.6 : 4, v = k * Math.max(400 * 4 ** Math.max(0, g.crowns - 1), g.passive * 4) * g.meta.mod('loot');
    g.earn(v, null);
    g.emit({ type: 'foeDead', value: v, text: f.kind, pos });
    if (!this.foes.some(o => o.alive && o.kind !== 'boss') && this.boss !== 1) { if (this.on) g.meta.count('raids', 1); g.emit({ type: 'raidOver', n: this.raids, value: this.lost }); }
  }
  // renforts : celles qui sont tombées au dernier raid sont remplacées
  rally() { const n = clamp(this.lost, 0, UPG.guard.max - this.g.upg.guard); this.g.upg.guard += n; this.lost = 0; return n; }
  private strikePlayer(p: Player, from: V3, force: number) {
    if (p.inv > 0 || p.ko > 0) return false;
    p.inv = 1.4; p.hp--;
    this.g.emit({ type: 'hurt', cake: p.id, n: force, pos: { ...from } });
    if (p.hp <= 0) { p.ko = 3.2; p.bag = Math.floor(p.bag / 2); p.bagV /= 2; p.bagC = p.bagC.map(v => Math.floor(v / 2)); this.g.emit({ type: 'ko', cake: p.id }); }
    return true;
  }
  private strikeGuard(q: Guard, dmg: number) {
    if (q.ko > 0) return;
    q.hp -= dmg / this.guardHp();
    if (q.hp > 0) return;
    const g = this.g; q.hp = 0; q.foe = -1;
    // l'infirmerie en sauve quelques-unes : assommées, puis de retour
    if (g.rand() < 0.1 * g.upg.soin) { q.ko = 11; g.emit({ type: 'guardKo', pos: { ...q.pos } }); return; }
    const i = this.guards.indexOf(q); if (i < 0) return;
    this.guards.splice(i, 1); g.upg.guard = Math.max(0, g.upg.guard - 1); this.lost++;
    g.emit({ type: 'guardDead', n: g.upg.guard, value: q.yaw, pos: { ...q.pos } });
  }

  // ───── Déplacements : on vise droit devant, et on contourne ce qui gêne ─────
  private solid(x: number, z: number, r: number, big = false) {
    const g = this.g;
    if (!inMoveArea(x, z)) return true;
    for (const K of g.cakes) if ((x - K.cx) ** 2 + (z - K.cz) ** 2 < (CAKE_R + (K.unlocked ? 0.5 : 5) + r) ** 2) return true;
    if (big) return false;
    if ((x - NEST.x) ** 2 + (z - NEST.z) ** 2 < (4.4 + r) ** 2) return true;
    for (const q of burrows) if ((x - q.x) ** 2 + (z - q.z) ** 2 < (3.4 + r) ** 2) return true;
    const b = g.factory.at(Math.floor(x), Math.floor(z));
    return (!!b && b.type !== 'belt') || props.blocked(x, z, r * 0.6);
  }
  private go(e: { pos: V3; yaw: number }, to: { x: number; z: number }, speed: number, dt: number, r: number, stop: number, big = false) {
    const dx = to.x - e.pos.x, dz = to.z - e.pos.z, d = Math.hypot(dx, dz);
    if (d <= stop) { e.yaw = lerpAngle(e.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8)); return true; }
    const want = Math.atan2(dx, dz), look = Math.min(d, 1.1 + r), stuck = this.solid(e.pos.x, e.pos.z, r * 0.8, big);
    let a = want;
    if (!stuck) for (const t of TURN) {
      // on préfère continuer du même côté : pas d'hésitation devant un mur
      const s = Math.sign(wrapPi(e.yaw - want)) || 1, q = want + t * s;
      if (!this.solid(e.pos.x + Math.sin(q) * look, e.pos.z + Math.cos(q) * look, r, big)) { a = q; break; }
    }
    e.yaw = lerpAngle(e.yaw, a, Math.min(1, dt * 9));
    const st = Math.min(speed * dt, d);
    e.pos.x += Math.sin(e.yaw) * st; e.pos.z += Math.cos(e.yaw) * st;
    return false;
  }
  // on ne se marche pas dessus
  private spread(list: { pos: V3 }[], r: number) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i].pos, b = list[j].pos, dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
      if (d2 >= r * r || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), k = ((r - d) / d) * 0.25; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k;
    }
  }

  // ───── Pas de simulation ─────
  tick(dt: number) {
    const g = this.g;
    for (const p of g.players()) {
      const hearts = 5 + g.upg.armure; if (p.maxHp !== hearts) { p.hp += Math.max(0, hearts - p.maxHp); p.maxHp = hearts; p.hp = Math.min(p.hp, hearts); }
      p.inv = Math.max(0, p.inv - dt); p.slow = Math.max(0, p.slow - dt);
      if (p.ko > 0) { p.ko -= dt; if (p.ko <= 0) { p.ko = 0; p.hp = p.maxHp; p.inv = 3; g.emit({ type: 'revive', cake: p.id }); } }
      else if (p.hp < p.maxHp && (p.healT += dt) > (this.queen ? 9 : 5)) { p.healT = 0; p.hp++; }
    }
    this.syncGuards(); if (!this.on) this.prowl(dt);
    if (this.on && !this.queen && this.boss !== 1) {
      if (!this.active) this.next -= dt;
      if (!this.warned && this.next < WAR.warn) { this.warned = true; this.from = this.pick(); g.emit({ type: 'raidWarn', n: Math.ceil(this.next), pos: this.mouth(this.from) }); }
      if (this.next <= 0) this.startRaid();
    }
    if (this.boss === 1 && !this.queen) {
      this.bossT -= dt;
      if (this.bossT <= 0) { const b = this.spawn('boss', v3(CAVE.x, 0, CAVE.z + 9)); b.state = 'rise'; b.yaw = Math.PI; this.fightT = 0; g.emit({ type: 'bossRise', pos: v3(CAVE.x, 0, CAVE.z - 6) }); }
    }
    for (const f of this.foes) { f.prev.x = f.pos.x; f.prev.y = f.pos.y; f.prev.z = f.pos.z; f.hurt = Math.max(0, f.hurt - dt * 5); f.bite = Math.max(0, f.bite - dt * 4); f.slow = Math.max(0, f.slow - dt); f.t += dt; if (f.kind === 'boss') this.tickBoss(f, dt); else this.tickFoe(f, dt); }
    this.spread(this.foes.filter(f => f.alive && f.kind !== 'boss' && f.state !== 'rise' && f.state !== 'sink'), 1.7);
    for (let i = this.foes.length - 1; i >= 0; i--) if (this.foes[i].state === 'dead' && this.foes[i].t > (this.foes[i].kind === 'boss' ? 9 : 2.6)) this.foes.splice(i, 1);
    this.tickGuards(dt);
    this.tickShots(dt);
  }

  private tickFoe(f: Foe, dt: number) {
    if (f.state === 'dead') return;
    const g = this.g, S = FOE[f.kind], sp = S.speed * (f.slow > 0 ? 0.4 : 1);
    f.cd -= dt;
    if (f.state === 'rise') {
      // hors du terrier : elle pousse la terre, passe le porche, puis file vers le nid
      if (f.t < 0) return;
      const b = nearestBurrow(f.pos.x, f.pos.z), k = clamp(f.t / RISE, 0, 1), d = 0.4 + 5.4 * k * k * (3 - 2 * k), q = f.dir - b.yaw, side = Math.sin(q) * Math.max(0, d - 2.2);
      f.pos.x = b.x + b.ux * d + b.uz * side; f.pos.z = b.z + b.uz * d - b.ux * side; f.pos.y = -1.1 * (1 - k) ** 2; f.yaw = lerpAngle(b.yaw, f.dir, k);
      if (k >= 1) { f.pos.y = 0; f.state = 'walk'; f.t = 0; }
      return;
    }
    if (f.state === 'sink') {
      // elle disparaît sous terre, avec son butin
      const b = nearestBurrow(f.pos.x, f.pos.z), k = clamp(f.t / SINK, 0, 1); f.yaw = lerpAngle(f.yaw, b.yaw + Math.PI, Math.min(1, dt * 12));
      f.pos.x += (b.x + b.ux * 0.5 - f.pos.x) * Math.min(1, dt * 5); f.pos.z += (b.z + b.uz * 0.5 - f.pos.z) * Math.min(1, dt * 5); f.pos.y = -1.3 * k * k;
      if (k < 1) return;
      if (f.loot > 0) g.emit({ type: 'stolen', value: f.loot, pos: v3(b.mx, 0.5, b.mz) });
      this.foes.splice(this.foes.indexOf(f), 1);
      if (!this.foes.some(o => o.alive && o.kind !== 'boss') && this.boss !== 1) { if (this.on) g.meta.count('raids', 1); g.emit({ type: 'raidOver', n: this.raids, value: this.lost }); }
      return;
    }
    if (f.state === 'flee') {
      const b = nearestBurrow(f.pos.x, f.pos.z);
      // droit au terrier le plus proche ; perdue trop longtemps, elle s'enterre sur place
      if (this.go(f, { x: b.mx, z: b.mz }, sp * (f.loot > 0 ? 0.65 : 1.4), dt, S.radius * 0.6, 0.9) || (f.busy += dt) > 60) { f.state = 'sink'; f.t = 0; }
      return;
    }
    // une proie à portée : elle attaque
    let prey: { x: number; z: number } | null = null, best = 7.5, kind = '';
    let pp: Player | null = null, pg: Guard | null = null;
    for (const p of g.players()) if (p.ko <= 0 && p.pos.y < 1.6) { const d = at2(p.pos, f.pos); if (d < best) { best = d; prey = p.pos; pp = p; pg = null; kind = 'p'; } }
    for (const q of this.guards) if (q.ko <= 0) { const d = at2(q.pos, f.pos); if (d < best) { best = d; prey = q.pos; pg = q; pp = null; kind = 'g'; } }
    if (f.kind === 'scout' && best > 3) for (const w of g.colony.workers) {
      if (w.stun > 0 || w.pos.y > 1.3 || w.load <= 0) continue;
      const d = at2(w.pos, f.pos);
      if (d < Math.min(best, 6)) {
        best = d; prey = w.pos; kind = 'w';
        if (d < S.reach && f.cd <= 0) { f.cd = S.cd; f.bite = 1; w.stun = 2.5; g.spill(w.pos, w.load, w.loadC, 4); w.load = 0; w.loadV = 0; g.emit({ type: 'foeBite', pos: { ...w.pos } }); return; }
      }
    }
    if (prey && kind && best < (f.kind === 'weaver' ? 4 : 7.5)) {
      if (best > S.reach * 0.8) this.go(f, prey, sp, dt, S.radius * 0.6, S.reach * 0.7); else f.yaw = lerpAngle(f.yaw, Math.atan2(prey.x - f.pos.x, prey.z - f.pos.z), Math.min(1, dt * 8));
      if (best < S.reach && f.cd <= 0 && kind !== 'w') {
        f.cd = S.cd; f.bite = 1;
        g.emit({ type: 'foeBite', pos: { ...f.pos } });
        if (pp) this.strikePlayer(pp, f.pos, f.kind === 'brute' ? 1.6 : 1);
        if (pg) this.strikeGuard(pg, (f.kind === 'brute' ? 60 : 25) * this.might);
      }
      return;
    }
    // la tisseuse englue les machines
    if (f.kind === 'weaver' && f.webs > 0) {
      let m: Building | null = null, bd = 40;
      for (const b of g.factory.list) if (b.type !== 'belt' && b.web <= 0) { const d = at2({ x: b.cx, z: b.cz }, f.pos); if (d < bd) { bd = d; m = b; } }
      if (m) {
        if (this.go(f, { x: m.cx, z: m.cz }, sp, dt, S.radius * 0.5, m.ext + 1.6)) { f.busy += dt; f.bite = 1; if (f.busy > 1.6) { f.busy = 0; f.webs--; m.web = WAR.webTime; g.emit({ type: 'webbed', n: m.id, pos: v3(m.cx, 1, m.cz) }); } }
        return;
      }
    }
    // sinon : le nid, pour voler des pièces
    if (this.go(f, NEST, sp, dt, S.radius * 0.5, 6.4 + S.radius * 0.5) && (f.busy += dt) > 5) {
      f.busy = 0;
      const take = Math.min(g.money, Math.max(20, g.money * (f.kind === 'brute' ? 0.05 : 0.02)));
      g.money -= take; f.loot += take; f.state = 'flee'; f.bite = 1;
      g.emit({ type: 'steal', value: take, pos: v3(f.pos.x, 1.4, f.pos.z) });
    }
  }

  // ───── Arachna ─────
  private tickBoss(f: Foe, dt: number) {
    const g = this.g;
    if (f.state === 'dead') return;
    if (f.state === 'rise') {
      // du fond noir de la grotte jusqu'au parvis : lentement, puis elle bondit dehors
      const k = clamp(f.t / STALK, 0, 1); f.pos.z = CAVE.z + 9 - 20.5 * (0.45 * k + 0.55 * k ** 4);
      if (k >= 1) { f.state = 'roar'; f.t = 0; g.emit({ type: 'bossLand', pos: { ...f.pos } }); }
      return;
    }
    this.fightT += dt;
    const rage = f.hp < f.max * 0.3, hurry = rage ? 1.35 : 1, ps = g.players().filter(p => p.ko <= 0);
    let tgt: V3 = NEST_V, bd = 1e9;
    for (const p of ps) { const d = at2(p.pos, f.pos); if (d < bd) { bd = d; tgt = p.pos; } }
    if (bd > 45) { tgt = NEST_V; bd = at2(NEST_V, f.pos); } // personne en vue : elle s'en prend au nid
    const face = (s = 5) => { f.yaw = lerpAngle(f.yaw, Math.atan2(tgt.x - f.pos.x, tgt.z - f.pos.z), Math.min(1, dt * s)); };
    const start = (s: FoeState) => { f.state = s; f.t = 0; f.hitBy.clear(); };
    // à chaque quart de vie, elle appelle sa portée
    if (f.brood > 0 && f.hp < (f.max * f.brood) / 4 && f.state !== 'roar') {
      f.brood--; start('roar');
      const n = 3 + (3 - f.brood) + Math.min(5, g.meta.picnic);
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU; this.spawn(i % 3 === 2 ? 'weaver' : 'scout', v3(f.pos.x + Math.sin(a) * 6, 0, f.pos.z + Math.cos(a) * 6)); }
      g.emit({ type: 'bossRoar', n: 4 - f.brood, pos: { ...f.pos } });
      return;
    }
    switch (f.state) {
      case 'roar': face(); if (f.t > 1.8) start('walk'); break;
      case 'walk': {
        this.go(f, tgt, FOE.boss.speed * hurry * (f.slow > 0 ? 0.7 : 1), dt, 2.5, 5, true);
        if (f.t < 1.4 / hurry && !(bd < 5 && f.t > 0.5)) break;
        const r = g.rand();
        f.next = bd < 7 ? (r < 0.7 ? 'slam' : 'charge') : r < 0.45 ? 'spit' : 'charge';
        start('windup'); f.dir = Math.atan2(tgt.x - f.pos.x, tgt.z - f.pos.z);
        g.emit({ type: 'bossWind', text: f.next, pos: { ...f.pos } });
        break;
      }
      case 'windup':
        if (f.next === 'charge') { if (f.t < 0.55) f.dir = Math.atan2(tgt.x - f.pos.x, tgt.z - f.pos.z); f.yaw = lerpAngle(f.yaw, f.dir, Math.min(1, dt * 9)); } else face(4);
        if (f.t < 1.15 / hurry) break;
        if (f.next === 'spit') {
          for (let i = 0; i < (rage ? 6 : 4); i++) {
            const p = ps.length ? ps[i % ps.length].pos : NEST_V, a = g.rand() * TAU, r = i < ps.length ? 0 : 1.5 + g.rand() * 4.5;
            this.shoot(true, v3(f.pos.x, 3, f.pos.z), v3(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r), 0.95 + 0.12 * i, -1, 2.3);
          }
        }
        if (f.next === 'slam') {
          g.emit({ type: 'bossSlam', pos: { ...f.pos }, value: WAR.slamR });
          for (const p of ps) if (at2(p.pos, f.pos) < WAR.slamR && p.pos.y < plateH(1e9) + 0.55) this.strikePlayer(p, f.pos, 1.8); // sauter au bon moment suffit
          for (const q of [...this.guards]) if (at2(q.pos, f.pos) < WAR.slamR) this.strikeGuard(q, 26 * this.might);
        }
        start(f.next); break;
      case 'charge': {
        const nx = f.pos.x + Math.sin(f.dir) * 17 * hurry * dt, nz = f.pos.z + Math.cos(f.dir) * 17 * hurry * dt;
        if (this.solid(nx, nz, 1.5, true)) { start('tired'); g.emit({ type: 'bossBump', pos: { ...f.pos } }); break; }
        f.pos.x = nx; f.pos.z = nz;
        for (const p of ps) if (at2(p.pos, f.pos) < 3.4 && p.pos.y < 2.2 && !f.hitBy.has(p.id)) { f.hitBy.add(p.id); this.strikePlayer(p, f.pos, 2); }
        for (const q of [...this.guards]) if (at2(q.pos, f.pos) < 3.2 && !f.hitBy.has(-q.id)) { f.hitBy.add(-q.id); this.strikeGuard(q, 32 * this.might); }
        if (f.t > 0.95) this.after(f, start, rage);
        break;
      }
      case 'slam': case 'spit': if (f.t > 0.6) this.after(f, start, rage); break;
      case 'tired': if (f.t > (rage ? 2 : 3)) start('walk'); break;
    }
  }
  // deux ou trois attaques, puis elle s'essouffle : c'est le moment de mordre
  private after(f: Foe, start: (s: FoeState) => void, rage: boolean) { if (++f.combo >= (rage ? 3 : 2)) { f.combo = 0; start('tired'); } else start('walk'); }

  // ───── Guerrières : elles patrouillent, puis encerclent chacune leur cible ─────
  private syncGuards() {
    const want = this.g.upg.guard;
    while (this.guards.length < want) { const a = this.guards.length * 2.4; this.guards.push(new Guard(this.guardId++, v3(NEST.x + Math.sin(a) * 7, 0, NEST.z + Math.cos(a) * 7))); }
    if (this.guards.length > want) this.guards.length = want;
  }
  private tickGuards(dt: number) {
    const g = this.g, G = this.guards, hit = this.guardHit(), foes = this.foes.filter(f => f.out && at2(f.pos, NEST) < 48), n = G.length, load = new Map<number, number>();
    for (const q of G) if (q.foe >= 0) load.set(q.foe, (load.get(q.foe) ?? 0) + 1);
    for (let i = 0; i < n; i++) {
      const q = G[i];
      q.prev.x = q.pos.x; q.prev.y = q.pos.y; q.prev.z = q.pos.z; q.cd -= dt; q.bite = Math.max(0, q.bite - dt * 4);
      if (q.ko > 0) { q.ko -= dt; if (q.ko <= 0) { q.ko = 0; q.hp = 1; } continue; }
      q.hp = Math.min(1, q.hp + dt * (foes.length ? 0.01 : 0.08));
      let f = foes.find(o => o.id === q.foe) ?? null;
      if ((q.pathT -= dt) <= 0 || !f) {
        q.pathT = 0.8 + g.rand() * 0.4;
        // la plus proche, mais en se partageant le travail ; une voleuse qui s'enfuit passe en premier
        let bs = 1e9; const was = q.foe; f = null;
        for (const o of foes) { const s = at2(o.pos, q.pos) + (o.kind === 'boss' ? 0 : 5 * Math.max(0, (load.get(o.id) ?? 0) - (o.id === was ? 1 : 0) - (o.kind === 'brute' ? 4 : 1))) - (o.loot > 0 ? 14 : 0); if (s < bs) { bs = s; f = o; } }
        if ((q.foe = f ? f.id : -1) !== was) { load.set(was, (load.get(was) ?? 1) - 1); if (f) load.set(f.id, (load.get(f.id) ?? 0) + 1); }
      }
      if (f) {
        const R = FOE[f.kind].radius + 0.75, a = q.id * 2.4 + (f.kind === 'boss' ? 0 : f.id), d = at2(f.pos, q.pos);
        // contre Arachna : on recule pendant l'élan d'un écrasement
        if (f.kind === 'boss' && f.state === 'windup' && f.next === 'slam' && f.t > 0.35 && q.id % 3) { const b = Math.atan2(q.pos.x - f.pos.x, q.pos.z - f.pos.z); this.go(q, { x: f.pos.x + Math.sin(b) * (WAR.slamR + 1.5), z: f.pos.z + Math.cos(b) * (WAR.slamR + 1.5) }, 6.5, dt, 0.3, 0.3); continue; }
        if (d > R + 0.5) this.go(q, d > R + 5 ? f.pos : { x: f.pos.x + Math.sin(a) * R, z: f.pos.z + Math.cos(a) * R }, 6.2, dt, 0.3, 0.25);
        else {
          q.yaw = lerpAngle(q.yaw, Math.atan2(f.pos.x - q.pos.x, f.pos.z - q.pos.z), Math.min(1, dt * 10));
          if (q.cd <= 0) { q.cd = 0.62; q.bite = 1; this.hit(f, hit, 'guard'); }
        }
        continue;
      }
      // libérer une machine engluée, sinon la ronde
      const w = g.factory.webbed(q.pos, 30);
      if (w && i % 2 === 0) { if (this.go(q, { x: w.cx, z: w.cz }, 5, dt, 0.3, w.ext + 0.9)) { w.web -= dt * 6; q.bite = 1; } continue; }
      const a = (i / n) * TAU + g.playTime * 0.09, r = 8.6 + (i % 2) * 1.5;
      this.go(q, { x: NEST.x + Math.sin(a) * r, z: NEST.z + Math.cos(a) * r }, at2(q.pos, NEST) > 14 ? 4.5 : 2.2, dt, 0.3, 0.4);
    }
    this.spread(G.filter(q => q.ko <= 0), 0.85);
  }

  // ───── Projectiles ─────
  private shoot(web: boolean, from: V3, to: V3, dur: number, foe: number, r: number) { const s = { id: this.nextId++, web, from, to, t: 0, dur, foe, r }; this.shots.push(s); this.g.emit({ type: web ? 'spit' : 'cream', pos: from }); return s; }
  // Canon : vise la plus proche, à portée, et l'englue de crème
  fire(b: Building, dt: number) {
    b.acc = Math.max(0, b.acc - dt);
    const hot = this.g.upg.piment; let f: Foe | null = null, bd = CREAM.range + 1.5 * hot;
    for (const o of this.foes) if (o.out) { const d = Math.max(0, at2(o.pos, { x: b.cx, z: b.cz }) - FOE[o.kind].radius); if (d < bd) { bd = d; f = o; } }
    if (!f) { b.state = 'idle'; return; }
    b.state = 'ok'; b.aim = v3(f.pos.x, f.pos.y + 0.8, f.pos.z);
    if (b.acc > 0) return;
    b.acc = CREAM.period / (1 + 0.15 * hot); b.anim = 1;
    const dur = 0.25 + bd * 0.035, lead = f.state === 'walk' || f.state === 'flee' ? FOE[f.kind].speed * dur * 0.8 : 0;
    this.shoot(false, v3(b.cx, 1.9, b.cz), v3(f.pos.x + Math.sin(f.yaw) * lead, 0.5, f.pos.z + Math.cos(f.yaw) * lead), dur, f.id, 2.1);
  }
  private tickShots(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      if ((s.t += dt) < s.dur) continue;
      this.shots.splice(i, 1);
      this.g.emit({ type: s.web ? 'webLand' : 'creamLand', pos: { ...s.to }, value: s.r });
      if (s.web) { for (const p of this.g.players()) if (at2(p.pos, s.to) < s.r && p.pos.y < 1.2 + ANT_H) { p.slow = 2.6; this.strikePlayer(p, s.to, 0.2); } }
      else for (const f of [...this.foes]) if (f.alive && at2(f.pos, s.to) < s.r + FOE[f.kind].radius * 0.6) { f.slow = 1.8; this.hit(f, this.creamHit(), 'cream'); }
    }
  }

  serialize() { return { n: Math.max(30, Math.round(this.next)), r: this.raids, b: this.boss, m: this.medal, l: this.lone }; }
  load(d: { n?: number; r?: number; b?: number; m?: number; l?: number } | undefined) {
    this.next = Math.max(30, +(d?.n ?? WAR.first)); this.raids = +(d?.r ?? 0); this.medal = +(d?.m ?? 0); this.boss = +(d?.b ?? 0); this.lone = +(d?.l ?? 0); this.loneT = 0; this.lost = 0;
    if (this.boss === 1) { this.boss = 0; this.summon(); }
  }
}
const NEST_V = v3(NEST.x, 0, NEST.z);
export const nearFoe = (w: War, p: V3, r: number) => w.foes.some(f => f.alive && dist3(f.pos, p) < r);
