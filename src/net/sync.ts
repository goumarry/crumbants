// ─────────────────────────────────────────────────────────────
// Coop : une partie, plusieurs fourmis. La machine de l'hôte simule
// tout ; chaque invité en tient un MIROIR. L'hôte envoie dix fois par
// seconde ce qui a bougé ; l'invité envoie sa position et ses gestes,
// et les joue tout de suite chez lui sans attendre la réponse.
// Rien ici ne connaît le réseau : link.ts transporte les messages.
// ─────────────────────────────────────────────────────────────
import { AREA, BUILD_ORDER, CW, FALL_G, LAYERS, NB_CAKES, NEST_SELL_R, REACH, UPG, ANT_COLORS } from '../core/cfg';
import { clamp, dist3, v3, type V3 } from '../core/math';
import { Building, Item } from '../sim/factory';
import { Player, type GameEvent, type GameState } from '../sim/game';
import type { FallingBlock } from '../sim/cake';
import type { Loose } from '../sim/loose';
import type { Daily } from '../sim/meta';
import { hatNo, hatOf } from '../sim/hats';
import { FOE, FOES, Foe, Guard, type FoeState } from '../sim/war';
import { Worker } from '../sim/workers';

export const PROTO = 2, MAX_MATES = 3, EVERY = 0.1;
export type Msg = Record<string, unknown> & { t: string };
type Send = (m: Msg) => void;

const STATES: FoeState[] = ['walk', 'flee', 'dead', 'windup', 'charge', 'slam', 'spit', 'tired', 'roar', 'rise', 'sink'];
const c = (v: number) => Math.round(v * 100);                       // centièmes : compact et assez fin
const n = (v: unknown, def = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : def);
const arr = (v: unknown): number[] => (Array.isArray(v) ? v : []);
export const cleanName = (v: unknown) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 18) || 'Fourmi';

// pose d'une fourmi amie, pour l'affichage
export interface MateView { q: [number, number, number, number]; stun: number; biteN: number }
export const views = new WeakMap<Player, MateView>();
const viewOf = (p: Player) => { let v = views.get(p); if (!v) views.set(p, (v = { q: [0, 0, 0, 1], stun: 0, biteN: 0 })); return v; };

const OWN = new Set(['bite', 'sold', 'deposit', 'foeHit', 'built', 'demolished', 'buy']); // l'invité les a déjà joués chez lui
const LOCAL = new Set(['beltSold', 'portIn', 'produced', 'bagFull', 'info', 'rotated']); // rejoués ou inutiles chez l'invité

// ═════════════ Hôte ═════════════
interface Seat { p: Player; send: Send; ack: number; hits: number; bites: number; layout: number }
export class Host {
  readonly seats = new Map<number, Seat>();
  onJoin: (p: Player) => void = () => {}; onLeave: (p: Player) => void = () => {};
  // pose de la fourmi de l'hôte : sans elle, ses amies la verraient glisser sans se tourner
  me(q: { x: number; y: number; z: number; w: number }, stun: number, biteN: number) { const v = viewOf(this.g.player); v.q = [q.x, q.y, q.z, q.w]; v.stun = stun; v.biteN = biteN; }
  private events: GameEvent[] = []; private born: Loose[] = []; private gone: number[] = []; private acc = 0; private tick = 0; private taken = 0;
  constructor(private readonly g: GameState) {
    for (const K of g.cakes) K.log = new Set();
    g.onSpill = l => this.born.push(l); g.loose.onGone = id => this.gone.push(id);
  }
  stop() { for (const K of this.g.cakes) K.log = null; this.g.onSpill = null; this.g.loose.onGone = null; this.g.mates.length = 0; for (const s of this.seats.values()) s.send({ t: 'bye' }); this.seats.clear(); }

  join(send: Send, name: unknown, color: unknown): number {
    const g = this.g; let id = 1; while (this.seats.has(id)) id++;
    const p = new Player(id); p.name = cleanName(name); p.color = clamp(Math.floor(n(color)), 0, ANT_COLORS.length - 1);
    this.flush(); // ceux qui sont déjà là reçoivent tout ce qui précède
    g.mates.push(p); this.seats.set(id, { p, send, ack: 0, hits: 0, bites: 0, layout: -1 });
    this.hello(id); this.onJoin(p);
    return id;
  }
  private hello(id: number) { const g = this.g, s = this.seats.get(id)!; s.ack = 0; s.layout = g.factory.version; s.send({ t: 'hello', v: PROTO, id, save: g.serialize(), loose: g.loose.list.map(packLoose), ...this.slow(), full: this.factory() }); }
  // nouveau pique-nique : tout le monde repart de zéro
  resync() { for (const [id, s] of this.seats) { Object.assign(s.p, { bag: 0, bagV: 0, hp: s.p.maxHp, ko: 0 }); s.p.bagC.fill(0); this.hello(id); } }
  leave(id: number) { const s = this.seats.get(id); if (!s) return; this.seats.delete(id); const i = this.g.mates.indexOf(s.p); if (i >= 0) this.g.mates.splice(i, 1); this.onLeave(s.p); }

  // une image du jeu vient de finir : on garde ses événements pour le prochain envoi
  capture(ev: readonly GameEvent[]) { if (this.seats.size) { for (; this.taken < ev.length; this.taken++) { const e = ev[this.taken]; if (!LOCAL.has(e.type) && this.events.length < 400) this.events.push({ ...e, pid: e.pid ?? 0 }); } } this.taken = 0; }
  update(dt: number) { if (!this.seats.size) { this.events.length = this.born.length = this.gone.length = 0; for (const K of this.g.cakes) K.log?.clear(); return; } if ((this.acc += dt) >= EVERY) { this.acc %= EVERY; this.flush(); } }

  private slow() {
    const g = this.g, W = g.war, M = g.meta, r = g.crumbRate();
    return { eco: [g.money, g.earned, g.crumbsEaten, g.dropCount, g.playTime, g.crowns].map(v => Math.round(v * 10) / 10), upg: g.upg, tro: g.trophies.map(Number), al: g.colony.alloc, rt: g.colony.recruitTo, ks: g.cakes.map(K => [+K.unlocked, +K.found, +K.feveHint, K.relax, K.remaining, K.feve]), inc: g.income(), rate: [r.me, r.workers, r.cranes], war: [W.boss, c(W.bossT), c(W.next), W.medal, W.raids, c(W.fightT)], meta: M.serialize(), wk: g.colony.workers.map(w => [w.id, w.cake, w.at]) };
  }
  private factory() { const f = this.g.factory; return { rows: f.serialize(), ids: f.list.map(b => b.id), dyn: f.list.map(dynOf) }; }
  private flush() {
    const g = this.g, W = g.war, f = g.factory, m: Msg = { t: 's', n: ++this.tick };
    const ks: number[][] = g.cakes.map(K => { const l: number[] = []; if (K.log!.size) { for (const b of K.log!) l.push(b, K.cake[b], K.crust[b]); K.log!.clear(); } return l; }); if (ks.some(l => l.length)) m.k = ks;
    if (g.cakes.some(K => K.falling.length)) m.f = g.cakes.map(K => K.falling.slice(0, 260).flatMap(q => [q.i, q.k, c(q.y), q.y0, c(q.vel), +!!q.crust]));
    m.w = g.colony.workers.flatMap(w => [w.id, c(w.pos.x), c(w.pos.y), c(w.pos.z), c(w.yaw), w.load, w.loadC, c(w.stun), c(w.biteT), +(w.state === 'travel')]);
    if (W.foes.length) m.a = W.foes.map(q => [q.id, FOES.indexOf(q.kind), c(q.pos.x), c(q.pos.y), c(q.pos.z), c(q.yaw), Math.ceil(q.hp), q.max, STATES.indexOf(q.state), c(q.t), c(q.hurt), c(q.bite), q.loot, STATES.indexOf(q.next), c(q.dir)]);
    if (W.guards.length) m.g = W.guards.flatMap(q => [q.id, c(q.pos.x), c(q.pos.z), c(q.yaw), c(q.hp), c(q.ko), c(q.bite)]);
    if (W.shots.length) m.o = W.shots.map(s => [s.id, +s.web, c(s.from.x), c(s.from.y), c(s.from.z), c(s.to.x), c(s.to.y), c(s.to.z), c(s.t), c(s.dur), s.r]);
    const L = g.meta.lady; if (L) m.y = [c(L.pos.x), c(L.pos.y), c(L.pos.z), c(L.yaw)];
    const o = g.feveObj; m.v = o ? [o.cake, c(o.pos.x), c(o.pos.y), c(o.pos.z), +o.carried, o.by] : 0;
    m.p = g.players().map(p => { const v = viewOf(p); return [p.id, c(p.pos.x), c(p.pos.y), c(p.pos.z), ...v.q.map(x => Math.round(x * 1000)), p.bag, p.bagV, p.hp, c(p.ko), c(p.slow), c(p.inv), c(v.stun), v.biteN, p.color, p.bagC, hatNo(p.hat)]; });
    m.pn = g.players().map(p => p.name);
    const aim = f.list.filter(b => b.type === 'cream' && b.aim && b.state === 'ok').map(b => [b.id, c(b.aim!.x), c(b.aim!.z), c(b.anim)]); if (aim.length) m.z = aim;
    if (this.born.length) { m.l = this.born.map(packLoose); this.born.length = 0; }
    if (this.gone.length) { m.x = this.gone; this.gone = []; }
    if (this.tick % 5 === 0) Object.assign(m, this.slow());
    const full = this.tick % 30 === 0;
    for (const s of this.seats.values()) {
      const out: Msg = { ...m, ack: s.ack, e: this.events.filter(e => !(e.pid === s.p.id && OWN.has(e.type))) };
      if (full || s.layout !== f.version) { s.layout = f.version; out.full = this.factory(); }
      s.send(out);
    }
    this.events = [];
  }

  // Un invité a fait quelque chose. Tout est vérifié : ses messages ne sont pas crus sur parole.
  receive(id: number, m: Msg) {
    const s = this.seats.get(id), g = this.g; if (!s) return;
    const p = s.p, f = g.factory, now = g.playTime, a = arr(m.a).map(v => n(v)), int = (i: number) => Math.floor(a[i] ?? 0), cell = (x: number, z: number) => Math.abs(x) < 400 && Math.abs(z) < 400;
    if (typeof m.q === 'number') s.ack = Math.max(s.ack, m.q);
    const from = g.events.length;
    switch (m.t) {
      case 'm': { const v = viewOf(p); if (p.ko <= 0 || a[7] === 0) { p.pos.x = clamp(a[0] / 100, -400, 400); p.pos.y = clamp(a[1] / 100, 0, 60); p.pos.z = clamp(a[2] / 100, -400, 400); } v.q = [a[3], a[4], a[5], a[6]].map(x => clamp((x || 0) / 1000, -1, 1)) as MateView['q']; v.stun = clamp((a[7] || 0) / 100, 0, 5); p.hat = hatOf(a[8]); break; }
      case 'bite': {
        const K = g.cakes[int(0)], b = int(1); if (!K || b < 0 || b >= AREA * LAYERS || p.ko > 0) break;
        const q = K.wpos(b); if (dist3(q, p.pos) > REACH + 2.5 || now - s.bites < g.stats().cooldown * 0.6) break;
        s.bites = now; viewOf(p).biteN++;
        const r = g.playerBite(K, b, p); if (r.taken > 0) { q.y += 0.5; g.emit({ type: 'bite', cake: K.index, pos: q, n: Math.floor(b / AREA) }); for (const d of r.found) g.emit({ type: 'drop', text: d.drop.id, value: d.gain, pos: v3(q.x, q.y + 1, q.z) }); }
        break;
      }
      case 'sell': if (Math.hypot(p.pos.x - 0.5, p.pos.z - 55.5) < NEST_SELL_R + 3) { const v = g.playerSell(p); if (v > 0) g.emit({ type: 'sold', value: v, pos: { ...p.pos } }); } break;
      case 'dep': { const b = f.byId(int(0)); if (b?.type === 'store' && dist3(v3(b.cx, 0, b.cz), p.pos) < 6) { const q = f.playerDeposit(b, p); if (q > 0) g.emit({ type: 'deposit', n: q, pos: v3(b.cx, 1.4, b.cz) }); } break; }
      case 'feve': { const o = g.feveObj; if (o && dist3(o.pos, p.pos) < 5) g.pickupFeve(id); break; }
      case 'hit': { const q = g.war.foes.find(o => o.id === int(0)); if (!q || p.ko > 0 || now - s.hits < Math.max(0.16, g.stats().cooldown) * 0.6 || Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) > FOE[q.kind].radius + 5) break; s.hits = now; viewOf(p).biteN++; g.war.hit(q, g.war.playerHit(), 'me', id); break; }
      case 'lady': if (g.meta.lady && dist3(g.meta.lady.pos, p.pos) < 6) g.meta.catchLady(); break;
      case 'web': { const b = f.byId(int(0)); if (b && dist3(v3(b.cx, 0, b.cz), p.pos) < 7) f.tear(b); break; }
      case 'buy': if (typeof m.s === 'string' && Object.hasOwn(UPG, m.s)) g.buy(m.s); break;
      case 'build': { const t = BUILD_ORDER[int(0)]; if (t && cell(a[1], a[2])) f.build(t, int(1), int(2), int(3) & 3); break; }
      case 'dem': if (cell(a[0], a[1])) f.demolish(int(0), int(1)); break;
      case 'rot': if (cell(a[0], a[1])) f.rotate(int(0), int(1)); break;
      case 'dir': { const b = cell(a[0], a[1]) ? f.at(int(0), int(1)) : null; if (b) f.setDir(b, int(2) & 3); break; }
      case 'mv': if (g.cakes[int(0)]?.unlocked) g.colony.move(int(0), clamp(int(1), -5, 5)); break;
      case 'all': if (g.cakes[int(0)]?.unlocked) g.colony.allTo(int(0)); break;
      case 'even': g.colony.spread(); break;
      case 'rec': if (g.cakes[int(0)]?.unlocked) g.colony.recruitTo = int(0); break;
    }
    for (let i = from; i < g.events.length; i++) { const e = g.events[i]; e.pid = id; }
  }
}
const packLoose = (l: Loose) => [l.id, l.n, l.cake, c(l.r), c(l.x), c(l.y), c(l.z), c(l.vx), c(l.vy), c(l.vz), c(l.seed), c(l.t)];
// état changeant d'un bâtiment : [état, morsure, toile, objet du tapis, sortie, fournée, stock…]
const itemOf = (i: Item | null, p: number) => (i ? [ITEM.indexOf(i.t), Math.round(i.q), i.c, c(p), i.ex, i.ez] : 0);
const ITEM = ['crumb', 'ball', 'small', 'royal'] as const, BST = ['ok', 'idle', 'blocked', 'nopower', 'webbed'] as const;
const dynOf = (b: Building) => (b.type === 'belt' ? itemOf(b.it, b.it?.p ?? 0) : [BST.indexOf(b.state), c(b.web), itemOf(b.outIt, b.outP), b.batch, c(b.timer), b.batchC, b.stockC.map(Math.round)]);

// ═════════════ Invité ═════════════
export class Guest {
  id = 0; since = 0; alive = 0;                   // temps depuis le dernier envoi reçu
  onReady: () => void = () => {};
  private seq = 0; private hold = 0; private moveT = 0; private layout: Msg['full'] = null;
  private pend: { q: number; bag: number; cake: number }[] = []; private readonly undo: (() => void)[] = [];
  private inc = 0; private rates = { me: 0, workers: 0, cranes: 0 };
  constructor(private readonly g: GameState, private readonly send: Send) {}
  get alpha() { return clamp(this.since / EVERY, 0, 1); }

  // remplace une méthode de la partie le temps de la coop
  private swap<O extends object, K extends keyof O>(o: O, k: K, f: O[K]) { const own = Object.hasOwn(o, k), old = o[k]; o[k] = f; this.undo.push(() => { if (own) o[k] = old; else delete (o as Partial<O>)[k]; }); }
  private act(t: string, a: number[] = [], extra: object = {}) { this.send({ t, a, q: ++this.seq, ...extra }); return this.seq; }
  private install() {
    const g = this.g, f = g.factory, C = g.colony, W = g.war, me = g.player;
    g.mirror = true;
    this.swap(g, 'earn', () => {});
    this.swap(g, 'income', () => this.inc); this.swap(g, 'crumbRate', () => this.rates);
    for (const K of g.cakes) this.swap(K, 'eat', (b: number, k: number) => Math.min(K.cake[b], k)); // les grues du miroir font semblant
    this.swap(g, 'playerBite', (K, b) => {
      const st = g.stats(), feve = b === K.feve && !K.found, q = this.act('bite', [K.index, b]), t = Math.min(K.cake[b], st.bite, feve ? 1e9 : st.cap - me.bag);
      if (t > 0 && !feve) { me.bag += t; me.bagC[K.index] += t; this.pend.push({ q, bag: t, cake: K.index }); this.block(K.index, b, K.cake[b] - t, K.crust[b]); }
      return { taken: t, full: me.bag >= st.cap, onFeve: feve, found: [] };
    });
    this.swap(g, 'playerSell', () => { const v = me.bagV > 0 ? me.bagV * g.gmult() : me.bag * g.gmult(); if (me.bag <= 0) return 0; this.act('sell'); this.pend.length = 0; me.bag = me.bagV = 0; me.bagC.fill(0); this.hold = this.seq; return v; });
    this.swap(f, 'playerDeposit', b => { const q = me.bag; if (q <= 0) return 0; this.act('dep', [b.id]); this.pend.length = 0; me.bag = me.bagV = 0; me.bagC.fill(0); this.hold = this.seq; return q; });
    this.swap(g, 'pickupFeve', () => { const o = g.feveObj; if (!o || o.carried) return false; o.carried = true; o.by = me.id; this.act('feve'); return true; });
    this.swap(W, 'hit', (q, d) => { q.hurt = 1; this.act('hit', [q.id]); g.emit({ type: 'foeHit', n: q.id, value: d * (q.state === 'tired' ? 1.6 : 1) * (q.kind === 'boss' ? 1.5 : 1), who: 'me', cake: me.id, pos: v3(q.pos.x, q.pos.y + 0.6 * FOE[q.kind].scale, q.pos.z) }); });
    this.swap(W, 'fire', () => {});
    this.swap(g.meta, 'catchLady', () => { if (!g.meta.lady) return false; g.meta.lady = null; this.act('lady'); return true; });
    this.swap(f, 'tear', b => { this.act('web', [b.id]); });
    // construction et boutique : joués ici tout de suite, puis confirmés par l'hôte
    const wrap = <O extends object, K extends keyof O>(o: O, k: K, msg: (...x: never[]) => void) => { const real = (o[k] as (...x: unknown[]) => unknown).bind(o); this.swap(o, k, ((...x: unknown[]) => { const v0 = g.events.length, r = real(...x); msg(...([...x, r] as never[])); this.hold = this.seq; g.events.length = Math.max(v0, g.events.length); return r; }) as O[K]); };
    wrap(g, 'buy', (s: string, r: boolean) => { if (r) this.act('buy', [], { s }); });
    wrap(f, 'build', (t: never, x: number, z: number, d: number, r: string | null) => { if (r === null) this.act('build', [BUILD_ORDER.indexOf(t), x, z, d]); });
    wrap(f, 'demolish', (x: number, z: number) => { this.act('dem', [x, z]); }); wrap(f, 'rotate', (x: number, z: number) => { this.act('rot', [x, z]); }); wrap(f, 'setDir', (b: Building, d: number) => { this.act('dir', [b.x, b.z, d]); });
    wrap(C, 'move', (k: number, d: number) => { this.act('mv', [k, d]); }); wrap(C, 'allTo', (k: number) => { this.act('all', [k]); }); wrap(C, 'spread', () => { this.act('even'); }); wrap(C, 'setRecruit', (k: number) => { this.act('rec', [k]); });
    this.swap(C, 'sync', () => {});
  }
  stop() { while (this.undo.length) this.undo.pop()!(); this.g.mirror = false; this.g.mates.length = 0; this.g.player.id = 0; }

  private block(k: number, b: number, v: number, crust: number) { const K = this.g.cakes[k]; if (b < 0 || b >= AREA * LAYERS) return; if (!v && K.sweet(b)) K.gone.add(b); K.cake[b] = v; K.crust[b] = crust; K.mirrorTouch(b % AREA); }

  receive(m: Msg) {
    const g = this.g; this.alive = 0;
    if (m.t === 'hello') {
      this.stop(); this.seq = this.hold = 0; this.pend.length = 0;
      this.id = n(m.id); const { name, color, hat } = g.player;
      g.reset(name, color); g.load(String(m.save)); g.player.id = this.id; g.player.name = name; g.player.color = color; g.player.hat = hat;
      Object.assign(g.player, { bag: 0, bagV: 0, hp: g.player.maxHp, ko: 0 }); g.player.bagC.fill(0); g.player.pos = Object.assign(g.player.pos, v3(4 + this.id * 1.5, 0, 46));
      this.install(); g.events.length = 0;
      for (const l of (m.loose as number[][]) ?? []) this.addLoose(l);
      this.slow(m); this.layoutOf(m.full); this.onReady();
      return;
    }
    if (m.t !== 's' || !g.mirror) return;
    this.since = 0; this.moveT = Math.min(this.moveT, 0.07);
    const ack = n(m.ack), W = g.war;
    if (m.k) (m.k as number[][]).forEach((l, k) => { for (let i = 0; i + 2 < l.length; i += 3) this.block(k, l[i], l[i + 1], l[i + 2]); });
    g.cakes.forEach((K, k) => { const l = (m.f as number[][] | undefined)?.[k] ?? []; K.falling.length = 0; for (let i = 0; i + 5 < l.length; i += 6) K.falling.push({ i: l[i], k: l[i + 1], y: l[i + 2] / 100, py: l[i + 2] / 100, y0: l[i + 3], vel: l[i + 4] / 100, v: 0, lost: 0, feve: false, crust: l[i + 5] } as FallingBlock); });
    // ouvrières
    const ws = g.colony.workers, w = arr(m.w), byId = new Map(ws.map(q => [q.id, q])); let count = 0;
    for (let i = 0; i + 9 < w.length; i += 10) {
      let q = byId.get(w[i]); const x = w[i + 1] / 100, y = w[i + 2] / 100, z = w[i + 3] / 100;
      if (!q) { q = new Worker(w[i], 0, false, 0); q.pos = v3(x, y, z); }
      q.prev = { ...q.pos }; q.pos = v3(x, y, z); if (dist3(q.pos, q.prev) > 3) q.prev = { ...q.pos };
      q.yaw = w[i + 4] / 100; q.load = w[i + 5]; q.loadC = w[i + 6]; q.stun = w[i + 7] / 100; q.biteT = w[i + 8] / 100; q.state = w[i + 9] ? 'travel' : 'dig'; ws[count++] = q;
    }
    ws.length = count;
    // araignées, guerrières, projectiles
    const old = new Map(W.foes.map(q => [q.id, q])); W.foes.length = 0;
    for (const a of (m.a as number[][]) ?? []) {
      const pos = v3(a[2] / 100, a[3] / 100, a[4] / 100), kind = FOES[a[1]] ?? 'scout', q = old.get(a[0]) ?? new Foe(a[0], kind, pos, 1);
      q.prev = { ...q.pos }; q.pos = pos; if (dist3(q.pos, q.prev) > 5) q.prev = { ...pos }; q.yaw = a[5] / 100; q.hp = a[6]; q.max = a[7]; q.state = STATES[a[8]] ?? 'walk'; q.t = a[9] / 100; q.hurt = Math.max(q.hurt * 0.5, a[10] / 100); q.bite = a[11] / 100; q.loot = a[12]; q.next = STATES[a[13]] ?? 'walk'; q.dir = a[14] / 100; W.foes.push(q);
    }
    const gs = arr(m.g), troop = new Map(W.guards.map(q => [q.id, q])); W.guards.length = 0; // une tombée au milieu du rang ne décale pas les autres
    for (let i = 0; i + 6 < gs.length; i += 7) { const pos = v3(gs[i + 1] / 100, 0, gs[i + 2] / 100), q = troop.get(gs[i]) ?? new Guard(gs[i], pos); W.guards.push(q); q.prev = { ...q.pos }; q.pos = pos; q.yaw = gs[i + 3] / 100; q.hp = gs[i + 4] / 100; q.ko = gs[i + 5] / 100; q.bite = gs[i + 6] / 100; }
    W.shots.length = 0; for (const s of (m.o as number[][]) ?? []) W.shots.push({ id: s[0], web: !!s[1], from: v3(s[2] / 100, s[3] / 100, s[4] / 100), to: v3(s[5] / 100, s[6] / 100, s[7] / 100), t: s[8] / 100, dur: s[9] / 100, foe: -1, r: s[10] });
    const L = m.y as number[] | undefined, M = g.meta;
    if (L) { const pos = v3(L[0] / 100, L[1] / 100, L[2] / 100); M.lady = { pos, prev: M.lady ? { ...M.lady.pos } : { ...pos }, t: 0, a: 0, yaw: L[3] / 100 }; } else M.lady = null;
    // les autres fourmis, et ce que l'hôte sait de moi
    const names = (m.pn as string[]) ?? [], here = new Set<number>();
    (m.p as (number | number[])[][]).forEach((a, i) => {
      const id = a[0] as number, x = a as number[]; here.add(id);
      if (id === this.id) {
        const me = g.player; me.maxHp = 5 + g.upg.armure; me.hp = x[10]; me.ko = x[11] / 100; me.slow = Math.max(me.slow, x[12] / 100); me.inv = x[13] / 100;
        if (ack >= this.hold) { this.pend = this.pend.filter(q => q.q > ack); const bc = a[17] as number[]; me.bag = x[8]; me.bagV = x[9]; for (let k = 0; k < NB_CAKES; k++) me.bagC[k] = bc[k] ?? 0; for (const q of this.pend) { me.bag += q.bag; me.bagC[q.cake] += q.bag; me.bagV += q.bag * g.cakes[q.cake].vm; } }
        return;
      }
      let p = g.mates.find(q => q.id === id); if (!p) { p = new Player(id); g.mates.push(p); }
      p.name = cleanName(names[i]); p.color = clamp(n(x[16]), 0, ANT_COLORS.length - 1); p.pos.x = x[1] / 100; p.pos.y = x[2] / 100; p.pos.z = x[3] / 100; p.bag = x[8]; p.hp = x[10]; p.ko = x[11] / 100; p.bagC = (a[17] as number[]).slice(); p.hat = hatOf(a[18]);
      const v = viewOf(p); v.q = [x[4], x[5], x[6], x[7]].map(q => q / 1000) as MateView['q']; v.stun = x[14] / 100; v.biteN = x[15];
    });
    for (let i = g.mates.length - 1; i >= 0; i--) if (!here.has(g.mates[i].id)) g.mates.splice(i, 1);
    const o = arr(m.v); g.feveObj = o.length ? { cake: o[0], pos: v3(o[1] / 100, o[2] / 100, o[3] / 100), vy: 0, carried: !!o[4], by: o[5] } : null;
    for (const [id, x, z, an] of (m.z as number[][]) ?? []) { const b = g.factory.byId(id); if (b) { b.aim = v3(x / 100, 0.8, z / 100); b.anim = an / 100; b.state = 'ok'; } }
    for (const l of (m.l as number[][]) ?? []) this.addLoose(l);
    for (const id of arr(m.x)) g.loose.remove(id);
    if (m.eco && ack >= this.hold) this.slow(m);
    if (m.full) this.layout = m.full; if (this.layout && ack >= this.hold) { this.layoutOf(this.layout); this.layout = null; }
    for (const e of (m.e as GameEvent[]) ?? []) { if (e.type === 'webbed' || e.type === 'unwebbed') { const b = g.factory.byId(n(e.n)); if (b) b.web = e.type === 'webbed' ? 30 : 0; } g.emit(e); }
  }
  private addLoose(l: number[]) { const x = this.g.loose.add(v3(l[4] / 100, l[5] / 100, l[6] / 100), l[1], l[2], 0, l[0]); if (x) Object.assign(x, { r: l[3] / 100, x: l[4] / 100, y: l[5] / 100, z: l[6] / 100, vx: l[7] / 100, vy: l[8] / 100, vz: l[9] / 100, seed: l[10] / 100, t: l[11] / 100 }); }
  private slow(m: Msg) {
    const g = this.g, e = arr(m.eco), W = g.war, w = arr(m.war), r = arr(m.rate);
    [g.money, g.earned, g.crumbsEaten, g.dropCount, g.playTime, g.crowns] = [0, 1, 2, 3, 4, 5].map(i => n(e[i])) as [number, number, number, number, number, number];
    Object.assign(g.upg, m.upg); (m.tro as number[]).forEach((v, i) => { g.trophies[i] = !!v; }); g.colony.alloc = arr(m.al).slice(); g.colony.recruitTo = n(m.rt);
    (m.ks as number[][]).forEach((k, i) => { const K = g.cakes[i]; K.unlocked = !!k[0]; K.found = !!k[1]; K.feveHint = !!k[2]; K.relax = k[3]; K.remaining = k[4]; K.feve = k[5]; });
    this.inc = n(m.inc); this.rates = { me: r[0], workers: r[1], cranes: r[2] };
    W.boss = w[0]; W.bossT = w[1] / 100; W.next = w[2] / 100; W.medal = w[3]; W.raids = w[4]; W.fightT = w[5] / 100;
    const M = g.meta, fr = M.frenzy; M.load(m.meta as Parameters<typeof M.load>[0]); M.frenzy = fr; M.daily.forEach((d: Daily) => { d.n = n(d.n); });
    const at = new Map((m.wk as number[][]).map(k => [k[0], k])); for (const q of g.colony.workers) { const k = at.get(q.id); if (k) { q.cake = k[1]; q.at = k[2]; } }
  }
  private layoutOf(x: unknown) {
    const { rows, ids, dyn } = x as { rows: number[][]; ids: number[]; dyn: unknown[] }, f = this.g.factory;
    f.mirror(rows, ids);
    f.list.forEach((b, i) => {
      const d = dyn[i] as (number | number[])[] | 0;
      const item = (a: unknown, was: Item | null) => { if (!Array.isArray(a)) return null; const t = ITEM[a[0]] ?? 'crumb'; const it = was && was.t === t && was.c === a[2] ? was : new Item(t, a[1], a[2]); it.q = a[1]; it.p = a[3] / 100; it.ex = a[4]; it.ez = a[5]; return it; };
      if (b.type === 'belt') { b.it = item(d, b.it); return; }
      if (!Array.isArray(d)) return;
      b.state = BST[d[0] as number] ?? 'ok'; b.web = (d[1] as number) / 100; b.outIt = item(d[2], b.outIt); b.outP = b.outIt ? b.outIt.p : 0; b.batch = d[3] as number; b.timer = (d[4] as number) / 100; b.batchC = d[5] as number; f.setStock(b, d[6] as number[]);
    });
  }

  // entre deux envois, le miroir continue sur sa lancée
  tick(dt: number) {
    const g = this.g; g.playTime += dt; this.alive += dt;
    g.factory.tick(dt); g.loose.tick(dt);
    for (const K of g.cakes) for (const q of K.falling) { q.vel = Math.min(28, q.vel + FALL_G * dt); q.y = Math.max(0, q.y - q.vel * dt); while (q.y < LAYERS && K.cake[q.i + q.k * CW + Math.floor(q.y) * AREA]) q.y = Math.floor(q.y) + 1; }
    for (const q of g.war.foes) { q.t += dt; q.hurt = Math.max(0, q.hurt - dt * 5); q.bite = Math.max(0, q.bite - dt * 4); }
    for (const s of g.war.shots) s.t += dt;
    const p = g.player; p.slow = Math.max(0, p.slow - dt); p.inv = Math.max(0, p.inv - dt); g.meta.frenzy = Math.max(0, g.meta.frenzy - dt);
  }
  // ma position, quinze fois par seconde
  update(dt: number, pos: V3, q: { x: number; y: number; z: number; w: number }, stun: number) {
    this.since += dt;
    if ((this.moveT += dt) < 0.066) return; this.moveT = 0;
    this.send({ t: 'm', a: [c(pos.x), c(pos.y), c(pos.z), ...[q.x, q.y, q.z, q.w].map(v => Math.round(v * 1000)), c(stun), hatNo(this.g.player.hat)] });
  }
}
