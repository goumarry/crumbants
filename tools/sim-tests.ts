// Vérifications de la simulation, sans rendu : node tools/sim.mjs
import { AREA, BLOCKS, CAKE_POS, LAYERS, NB_CAKES, NEST } from '../src/core/cfg';
import { mulberry } from '../src/core/math';
import { GameState } from '../src/sim/game';

const DT = 1 / 20;
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? '  ok ' : 'RATÉ '} ${m}`); if (!c) failed++; };
const step = (g: GameState, s: number, each?: () => void) => { for (let n = 0; n < s / DT; n++) { g.tick(DT); each?.(); } };

function inSolid(g: GameState) {
  let n = 0;
  for (const w of g.colony.workers) {
    const p = w.pos, K = g.cakeNear(p.x, p.z, 0);
    if (!K) continue;
    const x = Math.floor(p.x), y = Math.floor(p.y + 0.3), z = Math.floor(p.z);
    if (K.solidAt(x, y, z) && K.idxW(x, y, z) !== K.feve && w.stun <= 0) n++;
  }
  return n;
}

const tests: Record<string, () => void> = {
  // les ouvrières creusent, rapportent, ne traversent pas la pâte, ne s'arrêtent pas
  workers() {
    const g = new GameState(mulberry(7));
    g.upg.recruit = 30; g.upg.train = 6;
    g.colony.sync();
    let ghost = 0, samples = 0, worst = 0;
    const t0 = performance.now(), K = g.cakes[0], marks: number[] = [];
    for (let m = 0; m < 20; m++) {
      const r0 = K.remaining;
      step(g, 60, () => { const a = performance.now(); ghost += inSolid(g); samples += 30; worst = Math.max(worst, performance.now() - a); g.events.length = 0; });
      marks.push(Math.round(r0 - K.remaining));
    }
    const ms = (performance.now() - t0) / (1200 / DT);
    console.log(`   miettes/min : ${marks.join(' ')}`);
    console.log(`   ${ms.toFixed(3)} ms par pas · plans ${JSON.stringify(g.colony.stats)} · relax ${K.relax} · dans la pâte ${(100 * ghost / samples).toFixed(2)} %`);
    ok(marks.every(m => m > 0), 'elles creusent chaque minute');
    ok(ghost / samples < 0.02, 'elles ne traversent pas la pâte');
    ok(g.money > 0, `elles vendent (${Math.round(g.money)} pièces)`);
    ok(ms < 1.5, 'pas de simulation rapide');
    const top = [...Array(12)].map((_, y) => { let e = 0; for (let c = 0; c < AREA; c++) if (y < K.h0[c] && !K.cake[c + y * AREA]) e++; return e; });
    console.log(`   mangé par couche : ${top.join(' ')}`);
    ok(top.filter(v => v > 0).length >= 6, 'galeries à plusieurs hauteurs');
  },
  // jusqu'à la dernière miette : enragement, trophée, passage au gâteau suivant
  finish() {
    const g = new GameState(mulberry(3));
    g.upg.recruit = 60; g.upg.train = 17;
    g.colony.sync();
    const K = g.cakes[0];
    let enraged = -1, done = -1, slow = 0;
    const t0 = performance.now();
    for (let m = 0; m < 240 && done < 0 && performance.now() - t0 < 50000; m++) {
      const a = performance.now();
      step(g, 30, () => { for (const e of g.events) if (e.type === 'enraged') enraged = g.playTime; g.events.length = 0; });
      slow = Math.max(slow, (performance.now() - a) / (30 / DT));
      if (K.remaining <= 0.5) done = g.playTime;
    }
    console.log(`   enragées à ${(enraged / 60).toFixed(1)} min, fini à ${(done / 60).toFixed(1)} min, reste ${K.remaining}, pire moyenne ${slow.toFixed(2)} ms/pas, relax ${K.relax}`);
    ok(done > 0, 'gâteau mangé à 100 % par les ouvrières');
    ok(g.trophies[0], 'trophée attribué');
    ok(!!g.feveObj, 'fève libérée et posée');
  },
  // grue → tapis → compacteur → four → décorateur → nid
  factory() {
    const g = new GameState(mulberry(5));
    g.money = 1e9;
    for (const k of ['eng', 'planComp', 'planOven', 'planDeco']) g.upg[k] = 1;
    g.upg.turbo = 8; g.upg.oil = 3; g.upg.chefs = 6;
    const f = g.factory, say = (r: string | null) => { if (r) console.log('   refus :', r); return r === null; };
    ok(say(f.build('harv', 14, 41, 1)), 'grue posée');
    ok(f.build('harv', 20, 41, 1) !== null, 'deuxième grue trop proche refusée');
    const h = f.at(14, 41)!, [ox, oz] = h.outCell();
    console.log(`   sortie de la grue en ${ox},${oz}`);
    let x = ox;
    for (; x < ox + 2; x++) say(f.build('belt', x, oz, 1));
    ok(say(f.build('comp', x + 1, oz, 1)), 'compacteur'); x += 3;
    say(f.build('belt', x++, oz, 1));
    ok(say(f.build('oven', x + 1, oz, 1)), 'four'); x += 3;
    say(f.build('belt', x++, oz, 1));
    ok(say(f.build('deco', x + 1, oz, 2)), 'décorateur');
    const d = f.at(x + 1, oz)!, [dx, dz] = d.outCell();
    let z = dz;
    for (; z < 55; z++) say(f.build('belt', dx, z, 2));
    // retour vers le guichet est (7,55) : on passe entre le nid et le bureau en contournant par le nord
    for (const [wx, wz] of [[18, 44], [24, 46], [32, 46], [27, 52]] as const) say(f.build('wheel', wx, wz, 0));
    step(g, 60, () => { g.events.length = 0; });
    console.log(`   états : ${f.list.filter(b => b.type !== 'belt').map(b => `${b.type}:${b.state}:${b.powered}:${Math.round(b.stock)}`).join(' ')}`);
    const types = new Set(f.list.flatMap(b => [b.it?.t, b.outIt?.t]).filter(Boolean));
    console.log(`   objets en route : ${[...types].join(', ')}`);
    ok(types.has('royal'), 'des gâteaux royaux sont produits');
    // ligne directe grue → guichet nord
    const g2 = new GameState(mulberry(6)); g2.money = 1e6; g2.upg.eng = 1; g2.upg.turbo = 4;
    const a = g2.factory;
    ok(say(a.build('harv', -8, 42, 1)), 'grue côté nid');
    const [px, pz] = a.at(-8, 42)!.outCell();
    let q = px;
    for (; q < 0; q++) say(a.build('belt', q, pz, 1));
    for (let zz = pz; zz < 48; zz++) say(a.build('belt', 0, zz, 2));
    say(a.build('wheel', -4, 46, 0));
    step(g2, 40, () => { g2.events.length = 0; });
    ok(g2.income() > 0, `les tapis vendent au nid (${g2.income().toFixed(1)} /s)`);
    const refund = a.demolish(-8, 42);
    ok(refund === 125 && !a.at(-7, 43), 'démolition remboursée à 50 %');
  },
  // sauvegarde → chargement : même état
  save() {
    const g = new GameState(mulberry(9));
    g.upg.recruit = 20; g.upg.train = 8; g.upg.eng = 1; g.money = 5e4;
    g.colony.sync();
    g.factory.build('store', 20, 45, 0);
    step(g, 240, () => { g.events.length = 0; });
    for (let n = 0; n < 4; n++) for (let c = 2000; c < 2500; c++) g.cakes[0].eat(c + n * AREA, 1e9, 'me');
    step(g, 0.3);
    const s = g.serialize(), h = new GameState(mulberry(1));
    ok(h.load(s), `chargement (${(s.length / 1024).toFixed(1)} Ko, ${g.cakes[0].falling.length} blocs en chute)`);
    step(g, 3); 
    let diff = 0;
    const a = new GameState(mulberry(9)); a.load(s);
    for (let b = 0; b < BLOCKS; b++) if (a.cakes[0].cake[b] !== h.cakes[0].cake[b]) diff++;
    ok(diff === 0 && Math.abs(a.money - h.money) < 1e-6, 'chargement reproductible');
    const s2 = h.serialize(), j1 = JSON.parse(s), j2 = JSON.parse(s2);
    ok(j1.cakes[0].d === j2.cakes[0].d && j1.cakes[0].c === j2.cakes[0].c && j1.money === j2.money, 'aller-retour identique');
    ok(h.factory.list.length === 1 && h.colony.workers.length === 20, 'bâtiments et ouvrières restaurés');
    ok(!new GameState().load('{"v":1,"cakes":[{}]}'), 'sauvegarde abîmée refusée sans planter');
  },
  // ce que fait la joueuse : croquer, vendre, fève, déblocage, éboulements
  player() {
    const g = new GameState(mulberry(11)), K = g.cakes[0];
    const total = K.remaining;
    ok(total === K.total && total > 3e6, `gâteau de ${Math.round(total)} miettes`);
    let b = -1;
    for (let c = 0; c < AREA; c++) if (K.colTop[c] >= 10) { b = c + K.colTop[c] * AREA; break; }
    const r = g.playerBite(K, b);
    ok(r.taken === 1 && g.player.bag === 1, 'une bouchée = 1 miette au niveau 0');
    ok(g.playerSell() === 1 && g.money >= 1, 'vente au nid');
    ok(!g.buy('mand') && ((g.money = 100), g.buy('mand')) && g.stats().bite === 2, 'achat de mandibules');
    const f = K.feve; let n = 0;
    while (K.feve === f && n < 100) { g.playerBite(K, f); n++; }
    ok(n === 6 && !!g.feveObj, `fève dégagée en ${n} bouchées`);
    ok(g.pickupFeve(), 'fève ramassée');
    g.player.pos = { x: NEST.x, y: 2, z: NEST.z };
    step(g, 0.1);
    ok(K.found && g.cakes[1].unlocked && g.crowns === 1, 'fève rapportée : gâteau 2 débloqué');
    // on vide un disque au sol : le dessus s'écroule
    const before = K.remaining;
    let dug = 0;
    for (let k = 34; k < 46; k++) for (let i = 34; i < 46; i++) dug += K.eat(i + k * 78, 1e9, 'me');
    step(g, 2);
    ok(g.events.some(e => e.type === 'collapse'), 'effondrement');
    const lost = before - dug - K.remaining;
    ok(lost > 0 && K.falling.length === 0, `éboulis posés, ${Math.round(lost)} miettes perdues`);
    let floating = 0;
    for (let q = AREA; q < BLOCKS; q++) if (K.cake[q] && !K.stab[q]) floating++;
    ok(floating === 0, 'aucun bloc en lévitation');
  },
};

export function run(names: string[]) {
  void LAYERS; void CAKE_POS; void NB_CAKES;
  for (const n of names.length ? names : Object.keys(tests)) { console.log(`— ${n}`); tests[n](); }
  return failed;
}
