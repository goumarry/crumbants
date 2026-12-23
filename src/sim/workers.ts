// ─────────────────────────────────────────────────────────────
// Les ouvrières : elles sortent du nid, filent jusqu'à leur gâteau,
// creusent de vraies galeries, rapportent leur charge au dépôt le
// plus rapide (nid ou entrepôt), puis retournent prolonger LEUR galerie.
// ─────────────────────────────────────────────────────────────
import { FX, NB_CAKES, NEST } from '../core/cfg';
import { TAU, dist3, v3, type V3 } from '../core/math';
import { F } from '../core/lang';
import type { GameState } from './game';
import type { CakeSim, DigStep } from './gallery';
import { direct, door, routeFromNest, routeLength, type P2 } from './layout';
import { nestH } from './terrain';

export type WorkerState = 'rest' | 'travel' | 'dig';

export class Worker {
  cake = -1;                 // gâteau d'affectation (-1 : au repos)
  at = -1;                   // gâteau où elle se trouve (-1 : dehors ou au nid)
  pos: V3 = v3(); prev: V3 = v3();
  yaw = 0;
  state: WorkerState = 'rest';
  path: V3[] | null = null; pathI = 0; speedMul = 1;
  onArrive: (() => void) | null = null;
  load = 0; loadV = 0; loadC = -1;   // charge, sa valeur, gâteau d'origine (couleur)
  base: P2 | null = null; baseCake = -1; // l'entrepôt d'où elle repart (null : le nid)
  p = -1;                    // macro-case où elle se tient (dans le gâteau `at`)
  lastDir = -1;
  site = -1; siteCake = -1;  // SA galerie : le chantier où elle revient
  resume: DigStep | null = null; // section commencée, à finir
  step: DigStep | null = null; stepI = 0;
  eatAcc = 0;
  escaping = false;          // emmurée : elle se dégage en creusant
  blocked = 0;               // trajets interrompus par un éboulis (de suite)
  stun = 0;
  dropping = false;
  biteT = 0; idleT = 0;
  store = -1;                // entrepôt visé (-1 : le nid)
  constructor(readonly id: number, readonly sector: number, readonly explorer: boolean, readonly prefY: number) {}
}

// Le nid se rejoint comme la joueuse : on escalade le dôme et on dépose par le trou du sommet.
const DOME_R = [6.2, 4.8, 3.8, 2.8, 1.9, 1.25, 0.6, 0.1];
const domeAt = (ux: number, uz: number, r: number) => v3(NEST.x + ux * r, nestH(ux * r, uz * r) + 0.03, NEST.z + uz * r);
const nestR = (q: V3) => Math.hypot(q.x - NEST.x, q.z - NEST.z);
const isNestCenter = (q: V3) => nestR(q) < 0.707 && q.y < 0.3;
const outward = (q: V3): [number, number] => {
  const x = q.x - NEST.x, z = q.z - NEST.z, l = Math.hypot(x, z);
  return l < 0.01 ? [0, -1] : [x / l, z / l];
};
const NEST_P: P2 = { x: NEST.x, z: NEST.z };

export class Colony {
  readonly workers: Worker[] = [];
  alloc: number[] = new Array(NB_CAKES).fill(0); // ouvrières voulues par gâteau
  recruitTo = 0;                                 // gâteau des nouvelles recrues (-1 : repos)
  private nextId = 1;
  // mesures (tests)
  readonly stats = { planOk: 0, planNull: 0, dropNest: 0, dropStore: 0 };

  constructor(private readonly g: GameState) {}

  get wanted() { return this.g.upg.recruit; }
  get allocated() { let s = 0; for (const a of this.alloc) s += a; return s; }
  get resting() { return Math.max(0, this.wanted - this.allocated); }
  wstats() { const t = this.g.upg.train; return { load: FX.wLoad(t), rate: FX.wRate(t), speed: FX.wSpeed(t) }; }

  clear() { this.workers.length = 0; this.alloc.fill(0); this.recruitTo = 0; }

  // ───── Répartition (gestionnaire) ─────
  sync() {
    const g = this.g;
    while (this.workers.length < this.wanted) {
      const w = new Worker(this.nextId++, g.rand() * TAU, g.rand() < 0.25, Math.floor(g.rand() * 8));
      const a = g.rand() * TAU;
      w.pos = domeAt(Math.cos(a), Math.sin(a), 0.1); w.prev = { ...w.pos };
      this.workers.push(w);
      if (this.allocated < this.wanted && this.recruitTo >= 0 && g.cakes[this.recruitTo].unlocked) this.alloc[this.recruitTo]++;
    }
    for (let k = 0; k < NB_CAKES; k++) if (!g.cakes[k].unlocked) this.alloc[k] = 0;
    let over = this.allocated - this.wanted;
    for (let k = NB_CAKES - 1; k >= 0 && over > 0; k--) { const t = Math.min(over, this.alloc[k]); this.alloc[k] -= t; over -= t; }
    const have = new Array(NB_CAKES).fill(0);
    for (const w of this.workers) if (w.cake >= 0) have[w.cake]++;
    for (const w of this.workers) if (w.cake >= 0 && have[w.cake] > this.alloc[w.cake]) { have[w.cake]--; this.reassign(w, -1); }
    for (const w of this.workers) {
      if (w.cake >= 0) continue;
      const k = this.alloc.findIndex((a, i) => have[i] < a);
      if (k >= 0) { have[k]++; this.reassign(w, k); }
    }
  }
  private reassign(w: Worker, cake: number) {
    if (w.cake === cake) return;
    w.cake = cake;
    w.site = -1; w.resume = null; w.base = null; w.baseCake = -1;
    if (w.state === 'dig') { w.step = null; w.escaping = false; this.goDrop(w); }
    else if (w.state === 'rest') w.idleT = 0;
  }
  move(cake: number, delta: number) {
    if (delta < 0) this.alloc[cake] = Math.max(0, this.alloc[cake] + delta);
    for (let n = 0; n < delta; n++) {
      if (this.resting > 0) { this.alloc[cake]++; continue; }
      let from = -1; // sinon : celles du gâteau le plus peuplé
      for (let k = 0; k < NB_CAKES; k++) if (k !== cake && this.alloc[k] > 0 && (from < 0 || this.alloc[k] > this.alloc[from])) from = k;
      if (from < 0) break;
      this.alloc[from]--; this.alloc[cake]++;
    }
    this.sync();
  }
  allTo(cake: number) { this.alloc.fill(0); this.alloc[cake] = this.wanted; this.sync(); }
  spread() {
    const list = this.g.cakes.filter(K => K.unlocked && K.remaining > 0).map(K => K.index);
    if (!list.length) return;
    this.alloc.fill(0);
    for (let n = 0; n < this.wanted; n++) this.alloc[list[n % list.length]]++;
    this.sync();
  }

  // ───── Déplacements ─────
  private setPath(w: Worker, path: V3[], speedMul: number, onArrive: () => void) {
    w.dropping = false;
    w.path = this.overDome(w, this.avoidBuildings(path));
    w.pathI = 0; w.speedMul = speedMul; w.onArrive = onArrive;
    w.state = 'travel';
  }

  private overDome(w: Worker, path: V3[]): V3[] {
    const res: V3[] = [];
    let first = 0;
    while (first < path.length && isNestCenter(path[first])) first++;
    const rNow = nestR(w.pos);
    if (rNow < 6.4 && w.pos.y > 0.05 && first < path.length) {
      // on part du dôme : redescendre du côté de la destination
      const [ux, uz] = outward(path[first]);
      for (let i = DOME_R.length - 1; i >= 0; i--) if (DOME_R[i] > rNow + 0.2) res.push(domeAt(ux, uz, DOME_R[i]));
    }
    for (let i = first; i < path.length; i++) {
      const q = path[i];
      if (!isNestCenter(q)) { res.push(q); continue; }
      if (i < path.length - 1) continue;
      const prev = res.length ? res[res.length - 1] : w.pos, [ux, uz] = outward(prev), rp = nestR(prev);
      for (const r of DOME_R) if (r < rp - 0.2) res.push(domeAt(ux, uz, r));
    }
    return res;
  }

  // Sur la couverture, un trajet qui traverse une machine la contourne
  private avoidBuildings(path: V3[]): V3[] {
    const fac = this.g.factory;
    if (!fac.machines) return path;
    const res: V3[] = [];
    let a: V3 | null = null;
    for (const q of path) {
      if (a && a.y < 0.3 && q.y < 0.3) {
        const dx = q.x - a.x, dz = q.z - a.z, len = Math.hypot(dx, dz);
        if (len > 0.5) {
          const ux = dx / len, uz = dz / len;
          for (let t = 0.5; t < len; t += 0.5) {
            const px = a.x + ux * t, pz = a.z + uz * t, b = fac.at(Math.floor(px), Math.floor(pz));
            if (!b || b.type === 'belt') continue;
            const sg = -uz * (px - b.cx) + ux * (pz - b.cz) >= 0 ? 1 : -1, o = sg * (b.ext + 0.95), e = b.ext + 0.4;
            const ox = b.cx - uz * o, oz = b.cz + ux * o;
            res.push(v3(ox - ux * e, 0, oz - uz * e), v3(ox + ux * e, 0, oz + uz * e));
            t += 2 * b.ext + 0.4;
          }
        }
      }
      res.push(q);
      a = q;
    }
    return res;
  }

  // Dépôt le plus rapide : le nid, ou l'un des 2 entrepôts les plus proches (vrai trajet, galeries comprises)
  private dropPoint(w: Worker): { store: number; x: number; z: number } {
    const K = w.at >= 0 ? this.g.cakes[w.at] : null;
    const G = K && w.p >= 0 ? K.galleries() : null, inside = !!G && G.dist[w.p] !== Infinity;
    const far = K && K.index > 0 ? routeLength(K.index) : 0;
    const d = K && K.index > 0 ? door(K.index) : NEST_P;
    let best = { store: -1, x: NEST.x, z: NEST.z };
    let bestC = inside ? G!.dist[w.p] + far : Math.hypot(w.pos.x - d.x, w.pos.z - d.z) + far;
    const stores = K ? this.g.factory.storesFor(K) : [];
    if (stores.length > 2) {
      const dd = (s: { x: number; z: number }) => (s.x - w.pos.x) ** 2 + (s.z - w.pos.z) ** 2;
      stores.sort((a, b) => dd(a) - dd(b));
      stores.length = 2;
    }
    for (const s of stores) {
      const c = inside ? K!.galleriesFrom(s).dist[w.p] : Math.hypot(w.pos.x - s.x, w.pos.z - s.z);
      if (c < bestC) { bestC = c; best = { store: s.id, x: s.x, z: s.z }; }
    }
    this.stats[best.store >= 0 ? 'dropStore' : 'dropNest']++;
    return best;
  }

  // emmurée ? on creuse d'abord jusqu'au réseau
  private tryEscape(w: Worker): boolean {
    if (w.at < 0 || w.p < 0) return false;
    const K = this.g.cakes[w.at];
    if (K.pathOut(w.p)) return false;
    const e = K.escapeStep(w.p);
    if (!e) return false;
    w.step = e; w.stepI = 0; w.escaping = true;
    if (e.via) this.setPath(w, e.via.map(m => K.mpos(m)), 1, () => { w.p = e.from; w.state = 'dig'; });
    else w.state = 'dig';
    return true;
  }

  private goDrop(w: Worker) {
    if (this.tryEscape(w)) return;
    const path: V3[] = [], target = this.dropPoint(w), K = w.at >= 0 ? this.g.cakes[w.at] : null;
    w.store = target.store;
    if (K && w.p >= 0) path.push(...(K.pathOut(w.p, target.store >= 0 ? target : undefined) ?? []));
    const last = path.length ? path[path.length - 1] : w.pos;
    const along = (to: P2) => {
      if (!K || (!path.length && target.store >= 0)) return;
      const m = K.mAt(last);
      if (m >= 0) path.push(...K.approach(to, m).reverse());
    };
    if (target.store < 0 && K && K.index > 0) {
      along(door(K.index));
      path.push(...[...routeFromNest(K.index)].reverse());
    } else {
      along(target);
      path.push(v3(target.x, 0, target.z));
    }
    w.p = -1;
    this.setPath(w, path, 1, () => this.unload(w));
    w.dropping = true;
  }

  private unload(w: Worker) {
    if (w.load > 0) {
      if (w.store >= 0) this.g.factory.deposit(w, w.store);
      else this.g.sellItem('crumb', w.loadV > 0 ? w.loadV : w.load, 1, 'workers');
    }
    w.load = 0; w.loadV = 0;
    // sa base devient l'entrepôt où elle vient de déposer : ses galeries partiront de ce côté
    if (w.store >= 0) { w.base = { x: w.pos.x, z: w.pos.z }; w.baseCake = w.at; }
    else { w.base = null; w.baseCake = -1; w.at = -1; }
    w.store = -1;
    w.state = 'rest'; w.idleT = 0.3;
  }

  private goWork(w: Worker) {
    // encore dans les galeries d'un AUTRE gâteau : on en sort d'abord
    if (w.at >= 0 && w.at !== w.cake && w.p >= 0) { this.goDrop(w); return; }
    const g = this.g, K = g.cakes[w.cake];
    if (K.remaining <= 0) { if (w.load > 0) this.goDrop(w); else w.idleT = 1; return; }
    let step: DigStep | null = null;
    if (w.resume && w.siteCake === w.cake) {
      // finir la section commencée au voyage précédent (si personne ne l'a reprise)
      const r = w.resume; w.resume = null;
      r.r = r.r.filter(b => K.cake[b] !== 0);
      K.reserveFaces(this.workers, w);
      if (r.cake === K.index && r.r.length && K.standable(r.from) && K.galleries().dist[r.from] !== Infinity && !K.anyReserved(r.r)) step = r;
    }
    if (w.siteCake !== w.cake) w.site = -1;
    step ??= K.planFor(w, this.workers);
    this.stats[step ? 'planOk' : 'planNull']++;
    K.notePlan(!!step);
    if (!step) {
      if (w.load > 0) this.goDrop(w); // plus rien à creuser par ici : elle rapporte ce qu'elle a
      else w.idleT = 2 + g.rand() * 2;
      return;
    }
    const path: V3[] = [], s = step;
    if (w.at === w.cake && w.p >= 0) {
      if (w.p !== s.from) {
        const local = K.localPath(w.p, s.from);
        if (local) path.push(...local);
        else {
          let po = K.pathOut(w.p);
          if (!po) { if (this.tryEscape(w)) return; po = [{ ...w.pos }]; }
          path.push(...po);
          const e = path[path.length - 1];
          path.push(...K.pathTo(s.from, e));
        }
      }
    } else {
      let from: P2 = { x: w.pos.x, z: w.pos.z };
      if (w.at !== w.cake && w.cake > 0) { path.push(...direct(from, door(w.cake), w.cake)); from = door(w.cake); }
      path.push(...K.pathTo(s.from, from));
    }
    w.step = s; w.stepI = 0; w.lastDir = s.dir;
    // le gâteau est figé au départ : si on la réaffecte en route, elle arrive sur CE gâteau, puis repart proprement
    const cake = w.cake, arrive = () => { w.at = cake; w.p = s.from; w.state = 'dig'; };
    if (path.length) this.setPath(w, path, 1, arrive); else arrive();
  }

  // ───── Pas de simulation ─────
  tick(dt: number) {
    const g = this.g, ws = this.wstats();
    for (const w of this.workers) {
      w.prev.x = w.pos.x; w.prev.y = w.pos.y; w.prev.z = w.pos.z;
      w.biteT = Math.max(0, w.biteT - dt * 4);
      if (w.stun > 0) { w.stun -= dt; if (w.stun <= 0) this.afterStun(w); continue; }
      if (w.state === 'travel') this.follow(w, ws.speed, dt);
      else if (w.state === 'dig') this.dig(w, ws, dt);
      else {
        w.idleT -= dt;
        if (w.idleT > 0) continue;
        // sac plein (ou plus sur son gâteau) : elle rentre ; sac entamé : elle enchaîne sur la section suivante
        if (w.load > 0 && (w.load >= ws.load || w.cake < 0 || w.at !== w.cake)) this.goDrop(w);
        else if (w.cake >= 0) this.goWork(w);
        else if (w.at >= 0 && w.p >= 0) this.goDrop(w);
        else {
          // au repos : elle flâne autour de la fourmilière
          const a = g.rand() * TAU, r = 7.5 + g.rand() * 4, path: V3[] = [];
          if (w.at >= 0 || Math.hypot(w.pos.x - NEST.x, w.pos.z - NEST.z) > 15) path.push(...direct(w.pos, NEST_P, Math.max(0, w.at)).slice(0, -1));
          path.push(v3(NEST.x + Math.cos(a) * r, 0, NEST.z + Math.sin(a) * r));
          w.at = -1;
          this.setPath(w, path, 0.5, () => { w.state = 'rest'; w.idleT = 2 + g.rand() * 4; });
        }
      }
    }
  }

  // Fin d'étourdissement : elle reprend ce qu'elle faisait. Sauf emmurée (elle se dégage) ou
  // partie déposer une charge qu'elle a perdue (elle retourne au chantier).
  private afterStun(w: Worker) {
    const K = this.rubbleAt(w.pos);
    if (K) {
      w.at = K.index;
      const m = K.mAt(w.pos);
      if (m >= 0) w.p = m;
      w.path = null; w.onArrive = null; w.step = null; w.escaping = false; w.dropping = false;
      if (!this.tryEscape(w)) { w.state = 'rest'; w.idleT = 0; }
    } else if (w.state === 'travel' && w.dropping && w.load <= 0) {
      // sa case n'est plus connue : on la retrouve d'après sa position
      const Kn = this.g.cakeNear(w.pos.x, w.pos.z, -1), m = Kn ? Kn.mAt(w.pos) : -1;
      if (Kn && m >= 0 && Kn.standable(m)) { w.at = Kn.index; w.p = m; }
      w.path = null; w.onArrive = null; w.dropping = false; w.store = -1;
      w.state = 'rest'; w.idleT = 0;
    }
  }

  private follow(w: Worker, speed: number, dt: number) {
    if (!w.path || w.pathI >= w.path.length) {
      const cb = w.onArrive;
      w.onArrive = null; w.path = null;
      w.state = 'rest'; w.idleT = 0;
      cb?.();
      return;
    }
    let budget = speed * w.speedMul * dt;
    while (budget > 0 && w.pathI < w.path.length) {
      const t = w.path[w.pathI];
      // un éboulis est tombé sur le passage : elle s'arrête devant et replanifie
      if (w.pathI > 0 && w.blocked < 4) {
        const K = this.rubbleAt(t);
        if (K) {
          w.blocked++;
          w.at = K.index;
          const here = K.mAt(w.path[w.pathI - 1]);
          w.p = here >= 0 ? here : K.mAt(w.pos);
          w.path = null; w.onArrive = null; w.step = null; w.dropping = false;
          w.state = 'rest'; w.idleT = 0.3;
          return;
        }
      }
      const dx = t.x - w.pos.x, dy = t.y - w.pos.y, dz = t.z - w.pos.z, l = dist3(t, w.pos);
      if (l <= budget) { w.pos.x = t.x; w.pos.y = t.y; w.pos.z = t.z; budget -= l; w.pathI++; }
      else { const k = budget / l; w.pos.x += dx * k; w.pos.y += dy * k; w.pos.z += dz * k; budget = 0; }
      if (dx * dx + dz * dz > 1e-6) w.yaw = Math.atan2(dx, dz);
    }
  }

  // la case d'un point de passage est-elle (re)devenue pleine ?
  private rubbleAt(t: V3): CakeSim | null {
    const K = this.g.cakeNear(t.x, t.z, 0);
    if (!K) return null;
    const y = Math.floor(t.y + 0.1), bx = Math.floor(t.x + 0.5), bz = Math.floor(t.z + 0.5);
    for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++)
      if (K.solidAt(bx + dx, y, bz + dz) && K.idxW(bx + dx, y, bz + dz) !== K.feve) return K; // la fève se traverse
    return null;
  }

  private dig(w: Worker, ws: { load: number; rate: number }, dt: number) {
    const g = this.g, K = g.cakes[w.at], s = w.step;
    if (!s) { w.state = 'rest'; w.idleT = 0; return; }
    if (w.cake !== w.at || s.cake !== w.at) { w.step = null; w.escaping = false; this.goDrop(w); return; }
    while (w.stepI < s.r.length && K.cake[s.r[w.stepI]] === 0) w.stepI++;
    if (w.stepI >= s.r.length) {
      K.invalidateGalleries();
      if (!K.feveHint && K.feve >= 0 && !K.found && K.contains(s.to, K.feve)) {
        K.feveHint = true;
        const p = K.wpos(K.feve);
        g.emit({ type: 'feveHint', cake: K.index, pos: v3(p.x, p.y + 0.5, p.z) });
      }
      w.step = null; w.resume = null; w.siteCake = K.index;
      const go = () => this.setPath(w, [K.mpos(s.to)], 1, () => { w.p = s.to; w.state = 'rest'; w.idleT = 0.05; });
      if (w.escaping) { w.escaping = false; w.site = s.to; go(); return; } // passage rouvert
      // on n'entre que si c'est une vraie case de galerie
      const enter = K.standable(s.to);
      w.site = enter ? s.to : s.from;
      if (w.load >= ws.load) this.goDrop(w);
      else if (enter) go();
      else { w.state = 'rest'; w.idleT = 0.05; }
      return;
    }
    const b = s.r[w.stepI], bc = K.wpos(b);
    w.yaw = Math.atan2(bc.x - w.pos.x, bc.z - w.pos.z);
    w.blocked = 0;
    w.eatAcc += ws.rate * dt;
    const want = Math.floor(w.eatAcc);
    if (want <= 0) return;
    w.eatAcc -= want;
    const taken = K.eat(b, w.escaping ? want : Math.min(want, ws.load - w.load), 'worker'); // se dégager : on avale tout
    if (taken > 0) {
      const keep = Math.min(taken, Math.max(0, ws.load - w.load));
      w.load += keep; w.loadV += keep * K.vm; w.loadC = K.index;
      w.biteT = 1;
      if (g.rand() < 0.15) g.emit({ type: 'workerBite', cake: K.index, pos: v3(bc.x, bc.y + 0.5, bc.z), n: bc.y });
    }
    if (w.load >= ws.load && !w.escaping) {
      w.resume = s; w.site = s.from; w.siteCake = w.at;
      w.step = null;
      this.goDrop(w);
    }
  }

  // gâteau fini : ses ouvrières passent au suivant
  checkEmptyCakes() {
    const g = this.g;
    for (let k = 0; k < NB_CAKES; k++) {
      if (this.alloc[k] === 0 || g.cakes[k].remaining > 0) continue;
      let to = -1;
      for (let j = NB_CAKES - 1; j >= 0; j--) if (g.cakes[j].unlocked && g.cakes[j].remaining > 0) { to = j; break; }
      if (to < 0) continue;
      this.alloc[to] += this.alloc[k]; this.alloc[k] = 0;
      if (this.recruitTo === k) this.recruitTo = to;
      g.emit({ type: 'info', text: F('Gâteau {0} entièrement mangé : ses ouvrières partent sur le gâteau {1}', k + 1, to + 1) });
      this.sync();
    }
  }
}
