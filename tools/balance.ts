// Une partie entière jouée par un robot, sans rendu : sert à régler le rythme et les prix.
// La fourmi, ses achats et ses lignes d'usine sont approchés ; gâteaux, ouvrières et combats sont les vrais.
import { BUILDINGS, CAKE_R, FX, NEST, NB_CAKES, PUB_STEP, UPG, type BuildType } from '../src/core/cfg';
import { fmt } from '../src/core/lang';
import { mulberry } from '../src/core/math';
import { GameState } from '../src/sim/game';

const DT = 0.1;
export interface Report { t: number[]; line: string[] }
// skill : 0.6 débutante distraite, 1 joueuse normale, 1.4 experte
export function play(seed: number, skill: number, hours: number, o: { picnic?: number; perks?: Record<string, number>; wall?: number; log?: boolean } = {}): Report {
  const g = new GameState(mulberry(seed)), M = g.meta, W = g.war, p = g.player, rnd = mulberry(seed * 31 + 7), t0 = performance.now(), out: string[] = [], marks: number[] = [];
  if (o.perks) Object.assign(M.perks, o.perks);
  if (o.picnic) { M.picnic = o.picnic; M.goal = 999; M.startBonus(); }
  let phase: 'go' | 'bite' | 'back' = 'go', left = 1, cd = 0, work = 0, shop = 0, col = 0, dig = 0, carry = 0, stolen = 0, dead = 0, hearts = 0, hunt = -1, bossTry = 0;
  let lines = 0, cranes = 0, wheels = 0; const n: Partial<Record<BuildType, number>> = {}, tk: number[] = []; let frac = 0;
  const price = (t: BuildType) => Math.round(BUILDINGS[t].cost * BUILDINGS[t].growth ** (n[t] ?? 0) * M.costMul);
  const add = (t: BuildType) => { g.money -= price(t); n[t] = (n[t] ?? 0) + 1; M.count('built', 1); };
  const tier = () => (n.deco ? 5 : n.oven ? 2.6 : n.comp ? 1.6 : 1), cap = () => (n.comp ? 1250 * FX.factory(g.upg.chefs) * M.mod('factory') * lines : 1e9);
  const best = () => { let k = 0; for (let i = 0; i < NB_CAKES; i++) if (g.cakes[i].unlocked && g.cakes[i].remaining > 1e4) k = i; return k; }; // le dernier gâteau ouvert
  const near = () => { for (let i = 0; i < NB_CAKES; i++) if (g.cakes[i].unlocked && g.cakes[i].remaining > 1e4) return i; return 0; };
  const dist = (k: number) => Math.max(9, Math.hypot(g.cakes[k].cx - NEST.x, g.cakes[k].cz - NEST.z) - CAKE_R - 2);
  const lap = (k: number, sp: number) => (g.upg.taxi ? Math.min(4.5, dist(k) / sp) : dist(k) / sp);
  const mine = (st = g.stats(), k = best()) => (st.cap * g.cakes[k].vm) / (2 * lap(k, st.speed) + (st.cap / st.bite) * st.cooldown);
  const target = () => { const a = near(), b = best(); return mine(g.stats(), b) > mine(g.stats(), a) ? b : a; };
  // les ouvrières livrent à l'entrepôt des chaînes quand il y en a
  const real = g.sellItem.bind(g); let wcr = 0, wflow = 0;
  g.sellItem = (t, q, m, src) => { if (src === 'workers') { wcr += q; const share = n.store ? Math.min(0.6, (cap() * 0.6) / Math.max(1, wflow)) : 0; return real(t, q, m * (1 + share * (tier() - 1)), src); } return real(t, q, m, src); };
  const buyScore = (id: string): number => {
    const u = g.upg, l = u[id], st = g.stats(), me = mine(st), wk = Math.max(0.3 * u.recruit, g.passive), cr = cranes * FX.hRate(u.turbo) * tier(), all = me + wk + cr, c = g.cost(id);
    const meWith = (f: () => void) => { u[id]++; f(); const v = mine(g.stats()) - me; u[id]--; return v; };
    switch (id) {
      case 'mand': case 'sac': case 'mach': case 'pattes': return Math.max(0, meWith(() => {})) * skill / c + (l < 3 ? 0.002 : 0);
      case 'recruit': return (Math.max(1, wk / Math.max(1, u.recruit)) * 1.1) / c;
      case 'train': return (wk * 0.7) / c;
      case 'pub': return (all * PUB(l)) / c;
      case 'turbo': return (cr * 0.5) / c; case 'chefs': return (cr * (cap() < cranes * FX.hRate(u.turbo) * 1.5 ? 0.4 : 0.02)) / c; case 'oil': return (cr * 0.03) / c;
      case 'eng': return 6 / c; case 'planComp': return (Math.max(20, cr) * 0.6) / c; case 'planOven': return ((cr + wk * 0.5) * 0.6) / c; case 'planDeco': return ((cr + wk * 0.5) * 0.9) / c;
      case 'guard': return u.guard < 2 + 1.6 * g.crowns ? (W.raids ? 1.6 : 0.8) * all * 0.05 / c : 0; case 'fang': return u.guard && l < g.crowns * 1.6 ? all * 0.05 / c : 0;
      case 'soin': return u.guard ? all * 0.01 / c : 0; case 'armure': return all * 0.02 / c; case 'piment': return 0; case 'miel': return all * 0.05 / c;
      case 'geant': return meWith(() => {}) * skill / c; case 'taxi': return g.crowns ? 5 * me / c : 0;
      default: return 0;
    }
  };
  const PUB = (l: number) => { const a = pubGain(l); return (pubGain(l + 1) - a) / a; };
  const buildScore = (): [BuildType, number][] => {
    if (!g.upg.eng) return [];
    const r = FX.hRate(g.upg.turbo) * tier(), v: [BuildType, number][] = [];
    if (cranes < 14) v.push([wheels * 2 <= cranes ? 'wheel' : 'harv', r / (price('harv') + 0.5 * price('wheel') + 150)]);
    const flow = cranes * FX.hRate(g.upg.turbo) + (n.store ? wflow * 0.6 : 0);
    if (g.upg.planComp && !n.comp && cranes) v.push(['comp', (flow * 0.6) / price('comp')]);
    if (g.upg.planOven && n.comp && !n.oven) v.push(['oven', flow / price('oven')]);
    if (g.upg.planDeco && n.oven && !n.deco) v.push(['deco', (flow * 2.4) / price('deco')]);
    if (n.comp && (n.store ?? 0) < 1) v.push(['store', (wflow * 0.3 * tier()) / price('store')]);
    if (n.deco && flow > cap() * 1.1 && lines < 6) v.push(['comp', (flow * 0.3) / (price('comp') + price('oven') + price('deco'))]);
    return v;
  };
  const spend = () => {
    for (let k = 0; k < 6; k++) {
      const inc = Math.max(0.5, g.income()), L: [string, number, number, boolean][] = [];
      for (const id in UPG) { const c = g.canBuy(id); if (c.why === 'max' || c.why === 'req') continue; const s = buyScore(id) * (0.8 + 0.4 * rnd()); if (s > 0) L.push([id, s, c.cost, true]); }
      for (const [t, s] of buildScore()) L.push([t, s, t === 'comp' && n.deco ? price('comp') + price('oven') + price('deco') : price(t), false]);
      L.sort((a, b) => b[1] - a[1]);
      // on économise pour la meilleure affaire si elle est proche, sinon on prend la suivante
      const top = L.find(q => q[2] <= g.money || (q[2] - g.money) / inc < 45 * skill); if (!top || top[2] > g.money) return;
      if (1 / top[1] > 3600) return; // plus d'une heure pour se rembourser : à quoi bon
      if (top[3]) g.buy(top[0]);
      else { const t = top[0] as BuildType; if (t === 'comp' && n.deco) { add('comp'); add('oven'); add('deco'); lines++; } else { add(t); if (t === 'harv') { cranes++; tk.push(-1); g.money -= 60 * M.costMul; } if (t === 'wheel') wheels++; if (t === 'comp') lines = 1; } }
    }
  };
  const stamp = (s: string) => { out.push(`${(g.playTime / 60).toFixed(0).padStart(4)} min  ${s.padEnd(26)} ${fmt(g.income()).padStart(7)}/s  ${fmt(g.money).padStart(7)} · mand ${g.upg.mand} sac ${g.upg.sac} ouv ${g.upg.recruit}/${g.upg.train} pub ${g.upg.pub} grues ${cranes}/${g.upg.turbo} ×${tier()} L${lines} · guer ${g.upg.guard}/${g.upg.fang} · raids ${W.raids} volé ${fmt(stolen)} mortes ${dead} cœurs ${hearts}`); };
  let tm = 0, next = [1, 3, 5, 10, 15, 20, 30], last = 0;
  while (g.playTime < hours * 3600 && W.boss !== 2 && performance.now() - t0 < (o.wall ?? 110) * 1000) {
    g.tick(DT); tm = g.playTime;
    if (Math.floor(tm) !== last) { last = Math.floor(tm); wflow += (wcr - wflow) * 0.05; wcr = 0; }
    if (next.length && tm > next[0] * 60) { stamp(''); next.shift(); }
    for (const e of g.events) {
      if (e.type === 'feveFound') { marks.push(tm / 60); stamp(`FÈVE ${g.crowns}`); }
      if (e.type === 'trophy') stamp(`trophée ${e.cake! + 1}`);
      if (e.type === 'stolen') stolen += e.value!; if (e.type === 'guardDead') dead++; if (e.type === 'hurt') hearts++;
      if (e.type === 'prowl' && W.lone === 1) stamp('première rôdeuse'); if (e.type === 'feveHint') stamp(`signalée ${e.text ? '(odeur)' : '(ouvrière)'}`);
      if (e.type === 'bossLand') { bossTry++; stamp('Arachna'); }
    }
    g.events.length = 0;
    // grues
    if (cranes) {
      const rate = Math.min(cap(), cranes * FX.hRate(g.upg.turbo)); frac += rate * DT; const c = Math.floor(frac); frac -= c;
      let need = c, K = g.cakes[near()], got = 0; const i = Math.floor(rnd() * cranes);
      for (let q = 0; q < 40 && need > 0; q++) { if (tk[i] < 0 || !K.cake[tk[i]]) { const a = Math.PI / 2 + (i - cranes / 2) * 0.28; tk[i] = K.pickTopTarget(Math.floor(K.cx + Math.cos(a) * (CAKE_R + 3)), Math.floor(K.cz + Math.sin(a) * (CAKE_R + 3)), FX.hRange(g.upg.turbo)); if (tk[i] < 0) break; } const e = K.eat(tk[i], tk[i] === K.feve && !K.found ? Infinity : need, 'harv'); got += e; need -= e; }
      if (got) g.sellItem('crumb', got, K.vm * tier(), 'belts');
    }
    if (M.lady && M.lady.t > 14 && rnd() < 0.05 * skill) M.catchLady();
    if (p.ko > 0) { phase = 'go'; left = lap(target(), g.stats().speed); continue; }
    const st = g.stats(); cd -= DT;
    // combat : elle rentre défendre, et mord ce qui passe
    const foe = W.active || W.queen ? W.foes.filter(f => f.out).sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z))[0] : null;
    if (foe && (W.queen || Math.hypot(foe.pos.x - NEST.x, foe.pos.z - NEST.z) < 30)) {
      const q = W.queen ?? foe, dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = Math.hypot(dx, dz), safe = q.kind !== 'boss' || q.state === 'tired' || (q.state === 'walk' && rnd() < 0.5 * skill), want = safe ? 1.8 : 9.5, v = st.speed * DT * Math.sign(d - want);
      if (Math.abs(d - want) > 0.5) { p.pos.x += (dx / d) * v; p.pos.z += (dz / d) * v; } p.pos.y = q.kind === 'boss' && q.state === 'windup' && rnd() < 0.7 * skill ? 1.4 : 0;
      if (d < 3.4 && cd <= 0) { cd = Math.max(0.16, st.cooldown) / Math.min(1.1, skill); W.hit(q, W.playerHit(), 'me'); }
      continue;
    }
    // fève signalée : elle creuse droit dessus
    const F = g.feveCake();
    if (F && (F.feveHint || g.feveObj)) {
      if (hunt !== F.index) { hunt = F.index; dig = lap(F.index, st.speed) + (15 + 9 * Math.ceil(F.cpv / st.bite) * st.cooldown) / skill; carry = 0; }
      p.pos.x = F.cx; p.pos.z = F.cz + CAKE_R + 2; if ((dig -= DT) > 0) continue;
      if (!g.feveObj) { F.eat(F.feve, Infinity, 'me'); carry = 0; continue; }
      if (!carry) { carry = dist(F.index) / st.speed; g.pickupFeve(); }
      if ((carry -= DT) <= 0) { p.pos.x = NEST.x; p.pos.z = NEST.z; hunt = -1; phase = 'go'; left = lap(target(), g.stats().speed); }
      continue;
    }
    // aller, croquer, revenir, vendre
    const k = target(), K = g.cakes[k];
    if (phase === 'go') { p.pos.x = NEST.x + 9; p.pos.z = NEST.z - 8; if ((left -= DT) <= 0) { phase = 'bite'; const a = Math.PI / 2 + (rnd() - 0.5) * 2, r = 30 - 24 * rnd() * Math.min(1, tm / 3000); col = Math.floor(K.cx + Math.cos(a) * r - (K.cx - 39)) + 78 * Math.floor(39 + Math.sin(a) * r); work = 0; } }
    else if (phase === 'bite') {
      while (cd <= 0) { cd += st.cooldown / Math.min(1, 0.55 + 0.3 * skill); let y = K.colTop[col]; if (y < 0 || rnd() < 0.02) { col = Math.max(0, Math.min(6083, col + Math.round((rnd() - 0.5) * 6) + 78 * Math.round((rnd() - 0.5) * 6))); y = K.colTop[col]; cd += 0.25; } if (y >= 0) g.playerBite(K, col + y * 6084); if (p.bag >= st.cap || ++work > 400) { phase = 'back'; left = lap(k, g.stats().speed); break; } }
    } else if ((left -= DT) <= 0) { g.playerSell(); phase = 'go'; left = lap(k, g.stats().speed); }
    if ((shop -= DT) <= 0) { shop = 3 / skill; spend(); g.colony.recruitTo = best(); if (rnd() < 0.02) g.colony.spread(); }
  }
  stamp(W.boss === 2 ? `ARACHNA BATTUE (${Math.round(W.fightT)} s, ${W.medal}★)` : 'arrêt');
  if (o.log) console.log(`── graine ${seed} · niveau ${skill} · pique-nique ${(o.picnic ?? 0) + 1} · ${((performance.now() - t0) / 1000).toFixed(0)} s de calcul\n` + out.join('\n'));
  return { t: marks, line: out };
}
const pubGain = (l: number) => 1 + PUB_STEP * l;
export function go(a: string[]) { play(+(a[0] ?? 7), +(a[1] ?? 1), +(a[2] ?? 6), { log: true, wall: +(a[3] ?? 110), picnic: +(a[4] ?? 0), perks: a[5] ? JSON.parse(a[5]) : undefined }); }
