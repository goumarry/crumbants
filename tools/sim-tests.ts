// Vérifications de la simulation, sans rendu : node tools/sim.mjs
import { BEES, BUILD_ORDER, BURROWS, CAKE_R, MANAGER, SPAWN, CAVE, AREA, BLOCKS, CAKE_POS, LAYERS, NB_CAKES, NEST } from '../src/core/cfg';
import { mulberry } from '../src/core/math';
import { fmt } from '../src/core/lang';
import { COMBO } from '../src/sim/game';
import { GIFTS, HATS, hatNo, hatOf } from '../src/sim/hats';
import { GameState } from '../src/sim/game';
import { groundAt, inMoveArea } from '../src/sim/terrain';
import { Guest, Host, views, type Msg } from '../src/net/sync';

const DT = 1 / 20;
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? '  ok ' : 'RATÉ '} ${m}`); if (!c) failed++; };
const step = (g: GameState, s: number, each?: () => void) => { for (let n = 0; n < s / DT; n++) { g.tick(DT); each?.(); } };

function inSolid(g: GameState, deep = false) {
  let n = 0;
  for (const w of g.colony.workers) {
    const p = w.pos, K = g.cakeNear(p.x, p.z, 0);
    if (!K) continue;
    const x = Math.floor(p.x), y = Math.floor(p.y + 0.3), z = Math.floor(p.z);
    // un seul bloc : elle est à mi-marche d'une rampe ; deux : elle est vraiment dans la pâte
    if (K.solidAt(x, y, z) && (!deep || K.solidAt(x, y + 1, z)) && K.idxW(x, y, z) !== K.feve && w.stun <= 0) n++;
  }
  return n;
}

const tests: Record<string, () => void> = {
  // friandises dans la pâte, bouchées en rythme, chapeaux, cadeau du jour
  treats() {
    const g = new GameState(mulberry(5)), K = g.cakes[0], all: number[] = []; for (let b = 0; b < BLOCKS; b++) if (K.sweet(b)) all.push(b);
    ok(all.length > 250 && all.length < 1500, `friandises dans la galette (${all.length})`);
    const g2 = new GameState(mulberry(99)); let same = 0; for (const b of all) if (g2.cakes[0].sweet(b) || g2.cakes[0].feve === b) same++;
    ok(same === all.length, 'mêmes places d’une machine à l’autre (coop)');
    g.upg.mand = 12; g.upg.sac = 20; const b = all[0], m0 = g.money; let found = 0; for (let i = 0; i < 9 && K.cake[b]; i++) found += g.playerBite(K, b).found.filter(f => ['cerise', 'noisette', 'etoile'].includes(f.drop.id)).length;
    ok(found === 1 && g.money > m0 && g.meta.counts.sweets === 1 && K.sweet(b) === 0, 'une friandise trouvée une seule fois, payée aussitôt');
    K.cake[b] = K.cpv; ok(K.sweet(b) === 0, 'un éboulis retombé là n’en refait pas une');
    const h = new GameState(mulberry(1)); ok(h.load(g.serialize()) && h.cakes[0].gone.has(b) && h.cakes[0].sweet(all[1]) > 0, 'sauvegardée');
    const r = new GameState(mulberry(2)), P = r.player, R = r.cakes[0]; r.upg.sac = 20; const t: number[] = []; for (let i = 0; i < COMBO + 1; i++) { t.push(r.playerBite(R, 40 + 40 * 78 + 5 * AREA).taken); r.playTime += 0.45; }
    ok(t[COMBO - 1] === 2 * t[0] && t[COMBO] === t[0], 'la huitième bouchée compte double'); r.playTime += 5; r.playerBite(R, 40 + 40 * 78 + 5 * AREA); ok(P.combo === 1, 'une pause casse le rythme');
    // chapeaux
    r.meta.count('sweets', 3); step(r, 1); ok(r.meta.hats.has('cerise') && P.hat === 'cerise', 'premier chapeau gagné et porté'); r.meta.count('kills', 25); step(r, 1); ok(r.meta.hats.has('viking') && P.hat === 'cerise', 'le suivant ne remplace pas celui qu’elle porte');
    const l = new GameState(mulberry(3)); ok(l.load(r.serialize()) && l.player.hat === 'cerise' && l.meta.hats.size === 2, 'garde-robe sauvegardée'); ok(HATS.every((q, i) => hatNo(q.id) === i + 1 && hatOf(i + 1) === q.id) && hatOf(99) === '' && hatOf('x') === '', 'numéros de chapeaux pour la coop');
    const old = JSON.parse(r.serialize()); delete old.meta.h; delete old.meta.gn; delete old.meta.gd; delete old.player.hat; for (const c of old.cakes) delete c.t; ok(new GameState(mulberry(4)).load(JSON.stringify(old)), 'ancienne sauvegarde lue');
    // cadeaux
    const d0 = Date.UTC(2027, 0, 4, 12), M = l.meta; let n = 0; M.checkDay(d0); for (let i = 0; i < 9; i++) { M.checkDay(d0 + i * 2 * 864e5); if (M.openGift()) n++; if (M.openGift()) n = -99; }
    ok(n === 9 && M.gifts === 9, 'un cadeau par jour de jeu, sans rien perdre à sauter un jour'); ok(GIFTS.filter(q => q.hat).every(q => M.hats.has(q.hat!)), 'les chapeaux de fête sont dans les cadeaux');
    ok([999, 1000, 2000, 1250, 50e6, 0.5, 15000].map(fmt).join() === '999,1k,2k,1,25k,50M,0,5,15k', 'nombres sans zéros inutiles');
  },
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
    step(g, 1);
    ok(done > 0, 'gâteau mangé à 100 % par les ouvrières');
    ok(g.trophies[0], 'trophée attribué');
    ok(!!g.feveObj, 'fève libérée et posée');
  },
  // grue → tapis → compacteur → four → décorateur → nid
  // plus de passage à vide : personne n'attend, et l'enragement vient à la moitié du gâteau
  flow() {
    const g = new GameState(mulberry(7)), K = g.cakes[0]; g.upg.recruit = 60; g.upg.train = 12; g.colony.sync();
    const rates: number[] = []; let idle = 0, seen = 0, rageAt = 0, looseR = 0, wall = 0, last = K.remaining, stuck = 0, out = 0;
    for (let m = 0; m < 26; m++) {
      step(g, 60, () => { for (const w of g.colony.workers) { seen++; if (w.state === 'rest' && w.idleT > 0) idle++; if (w.wall) wall++; } });
      stuck = Math.max(stuck, inSolid(g, true)); for (const w of g.colony.workers) if (!Number.isFinite(w.pos.x + w.pos.y + w.pos.z) || w.pos.y < -0.5 || w.pos.y > LAYERS + 5) out++;
      rates.push(last - K.remaining); last = K.remaining; const eaten = 1 - K.remaining / K.total;
      if (K.enraged && !rageAt) rageAt = eaten; if (K.enraged) looseR = Math.max(looseR, g.loose.list.length); g.events.length = 0;
    }
    const body = rates.slice(2, 22), top = Math.max(...body), low = Math.min(...body);
    console.log('   miettes/min (milliers) : ' + rates.map(v => (v / 1000).toFixed(0)).join(' '));
    ok(low > top * 0.3, `jamais au ralenti : ${(low / 1000).toFixed(0)} au pire, ${(top / 1000).toFixed(0)} au mieux`);
    ok(idle / seen < 0.03, `${((100 * idle) / seen).toFixed(1)} % du temps à attendre`);
    ok(rageAt >= 0.5 && rageAt < 0.56, `enragées à ${(100 * rageAt).toFixed(0)} % du gâteau`);
    ok(looseR > 20, `des miettes à ramasser même après (${looseR})`);
    ok(wall > 0 && stuck <= 2 && !out, `elles grimpent aux parois sans traverser la pâte (${stuck} au pire)`);
  },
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
    ok(say(a.build('harv', -8, 39, 1)), 'grue côté nid');
    const [px, pz] = a.at(-8, 39)!.outCell();
    let q = px;
    for (; q < 0; q++) say(a.build('belt', q, pz, 1));
    for (let zz = pz; zz < 48; zz++) say(a.build('belt', 0, zz, 2));
    say(a.build('wheel', -4, 46, 0));
    step(g2, 40, () => { g2.events.length = 0; });
    ok(g2.income() > 0, `les tapis vendent au nid (${g2.income().toFixed(1)} /s)`);
    const refund = a.demolish(-8, 39);
    ok(refund === 125 && !a.at(-7, 40), 'démolition remboursée à 50 %');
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
  // araignées, guerrières, canons, Arachna, puis un nouveau pique-nique
  war() {
    const g = new GameState(mulberry(5));
    step(g, 200); ok(g.war.raids === 0, 'aucun raid avant le gâteau 2');
    g.cakes[0].found = true; g.cakes[1].unlocked = true; g.crowns = 1; g.money = 1e4;
    step(g, 145); const m0 = g.money;
    const hole = (p: { x: number; z: number }) => Math.min(...BURROWS.map(b => Math.hypot(p.x - b.x, p.z - b.z))), seen = new Set<number>(); let far = 0, back = 0, lost = 0;
    const watch = () => { for (const f of g.war.foes) if (!seen.has(f.id)) { seen.add(f.id); if (hole(f.pos) > 1) far++; } for (const e of g.events) if (e.type === 'stolen') { if (hole(e.pos!) < 6) back++; else lost++; } };
    step(g, 7, watch); ok(g.war.raids === 1 && g.war.foes.length > 0, `premier raid (${g.war.foes.length} araignées)`);
    step(g, 60, () => { watch(); g.events.length = 0; });
    ok(seen.size > 0 && far === 0 && back > 0 && lost === 0, `sorties d’un terrier : ${seen.size}, rentrées avec leur butin : ${back}`);
    ok(!g.factory.canPlace('belt', BURROWS[0].x, BURROWS[0].z), 'on ne bâtit pas sur un terrier');
    ok(g.money < m0 && g.money > m0 * 0.6, `sans défense, elles volent un peu (${Math.round(m0 - g.money)} sur ${m0})`);
    g.upg.guard = 6; g.upg.fang = 2; g.upg.eng = g.upg.planCream = 1; g.money = 1e9;
    ok(g.factory.build('cream', 9, 62, 0) === null && g.factory.build('wheel', 12, 62, 0) === null, 'canon posé et alimenté');
    let dead = 0, over = 0, cream = 0, ghost = 0;
    step(g, 900, () => { for (const e of g.events) { if (e.type === 'foeDead') dead++; if (e.type === 'raidOver') over++; if (e.type === 'creamLand') cream++; } for (const q of g.war.guards) if (g.cakeNear(q.pos.x, q.pos.z, -1)) ghost++; g.events.length = 0; });
    ok(over >= 2 && dead > 4 && cream > 0, `raids repoussés : ${over}, araignées battues : ${dead}, tirs : ${cream}`);
    ok(ghost === 0, 'les guerrières contournent les gâteaux');
  },
  boss() {
    const g = new GameState(mulberry(6));
    g.upg.guard = 14; g.upg.fang = 8; g.upg.mand = 30; g.crowns = 6; g.cakes.forEach(c => { c.found = c.unlocked = true; });
    g.war.summon(); step(g, 45.5); const q0 = g.war.queen; ok(!!q0 && q0.state === 'rise' && Math.abs(q0.pos.x - CAVE.x) < 1 && q0.pos.z > CAVE.z && !q0.out, 'Arachna part du fond de sa grotte');
    step(g, 5); ok(g.war.queen!.out && g.war.queen!.pos.z < CAVE.z - 8, 'elle débouche devant sa grotte');
    ok(Array.from({ length: 80 }, (_, i) => NEST.z + 7 + (i / 79) * (CAVE.z + 1 - NEST.z - 7)).every(z => inMoveArea(CAVE.x, z) && inMoveArea(CAVE.x + 3, z)), 'le chemin du nid à la grotte est ouvert');
    ok(inMoveArea(CAVE.x, CAVE.z + 2) && !inMoveArea(CAVE.x, CAVE.z + 6) && !inMoveArea(CAVE.x + 8, CAVE.z - 6) && groundAt(CAVE.x, CAVE.z) === 0, 'on entre dans la grotte, pas dans la roche');
    const seen = new Set<string>(); let hearts = 0, t = 0;
    while (g.war.boss === 1 && t < 600) {
      const q = g.war.queen; if (q) { seen.add(q.state); if (q.state === 'tired' && t % 0.3 < DT) g.war.hit(q, g.war.playerHit(), 'me'); g.player.pos = { x: q.pos.x + 9 * Math.sin(t / 3), y: 0, z: q.pos.z + 9 * Math.cos(t / 3) }; }
      g.tick(DT); t += DT; for (const e of g.events) if (e.type === 'hurt') hearts++; g.events.length = 0;
    }
    ok(g.war.boss === 2 && g.war.medal > 0, `Arachna vaincue en ${Math.round(g.war.fightT)} s (médaille ${g.war.medal}, ${hearts} coups reçus)`);
    ok(['windup', 'charge', 'spit', 'tired', 'roar'].every(s => seen.has(s)), `attaques vues : ${[...seen].join(' ')}`);
    const j = g.nextPicnic('vent');
    ok(j > 10 && g.meta.jelly === j && g.meta.picnic === 1 && !g.cakes[1].unlocked && g.war.boss === 0 && g.upg.mand === 0, `pique-nique 2 : ${j} gelées royales`);
    ok(g.meta.buyPerk('heritage') && g.meta.buyPerk('gourmet') && g.meta.gain() > 2.9, 'bonus permanents');
    const s = g.serialize(), h = new GameState(mulberry(1));
    ok(h.load(s) && h.meta.picnic === 1 && h.meta.perks.gourmet === 1 && h.meta.mood === 'vent', 'pique-nique sauvegardé');
  },
  // mort des guerrières, infirmerie, renforts, rôdeuses, odeur de fève, prérequis, goûter, taxi
  rules() {
    const g = new GameState(mulberry(11)), W = g.war, strike = (q: unknown) => (W as unknown as { strikeGuard(q: unknown, d: number): void }).strikeGuard(q, 1e9);
    const seen: Record<string, number> = {}, run = (s: number) => step(g, s, () => { for (const e of g.events) seen[e.type] = (seen[e.type] ?? 0) + 1; g.events.length = 0; });
    g.money = 1e12; ok(!g.canBuy('guard').ok && !g.canBuy('taxi').ok, 'guerrières et taxi verrouillés avant le gâteau 2');
    g.money = 0; g.earned = 5000; run(40); ok(seen.prowl === 1 && W.raids === 0, 'une rôdeuse avant la première fève, sans compter comme un raid');
    g.cakes[0].found = g.cakes[1].unlocked = true; g.crowns = 1; g.money = 1e12;
    ok(g.canBuy('guard').ok && g.canBuy('taxi').ok && !g.canBuy('soin').ok, 'débloqués au gâteau 2, l’infirmerie attend le 3');
    for (let i = 0; i < 5; i++) g.buy('guard'); run(1); const n = W.guards.length, price = g.canBuy('guard').cost;
    strike(W.guards[0]); run(30);
    ok(n === 5 && W.guards.length === 4 && g.upg.guard === 4 && seen.guardDead === 1 && g.canBuy('guard').cost < price, 'une guerrière sans vie meurt pour de bon');
    W.lost = 1; ok(W.rally() === 1 && g.upg.guard === 5 && W.rally() === 0, 'renforts : seulement celles qui sont tombées');
    g.upg.soin = 6; let live = 0; for (let i = 0; i < 400; i++) { run(DT); const q = W.guards[0]; if (!q) { g.upg.guard = 5; continue; } const c = W.guards.length; q.ko = 0; strike(q); if (W.guards.length === c) { live++; q.ko = 0; q.hp = 1; } else g.upg.guard++; }
    ok(live > 200 && live < 280, `infirmerie au maximum : ${live / 4} % de survie`);
    const K = g.cakes[1]; K.remaining = K.total * 0.8; run(0.2); ok(K.feveHint && seen.feveHint >= 1, 'la fève se sent quand le gâteau est bien entamé');
    const v = g.meta.gain(); g.meta.jelly = 1; ok(g.meta.snack(false) && g.meta.jelly === 0 && g.meta.gain() === 2 * v && !g.meta.snack(false), 'goûter de la reine : gains ×2 contre une gelée');
    ok(g.meta.snack(true) && !g.meta.snack(true), 'goûter offert : une fois, puis il faut attendre');
    const s = g.serialize(), h = new GameState(mulberry(1)); ok(h.load(s) && h.meta.boost > 1100 && h.meta.boostWait > 0 && h.upg.soin === 6, 'goûter et infirmerie sauvegardés');
    const free = g.cakes.every((c, k) => { const p = g.landing(k); return !g.cakeNear(p.x, p.z, 0) && Math.hypot(p.x - c.cx, p.z - c.cz) < 60; }); ok(free, 'le taxi se pose au bord, jamais dans la pâte');
    ok(BEES.length === g.cakes.length && BEES.every((b, i) => { const p = g.landing(i), d = Math.hypot(p.x - b.x, p.z - b.z); return d > 2 && d < 5 && !g.insideCloche(b.x, b.z, 1.5); }), 'un bourdon devant le nid et un par gâteau sauf le premier, hors des cloches ; on atterrit à côté');
    ok(BEES.every(b => g.factory.reserved(Math.floor(b.x), Math.floor(b.z)) === 'desk') && g.factory.reserved(Math.floor(MANAGER.x), Math.floor(MANAGER.z)) === 'desk', 'rien ne se bâtit sur un bourdon ni sur le bureau');
    ok(BEES.slice(1).every((b, i) => CAKE_POS.every((_, k) => Math.hypot(b.x - CAKE_POS[k].x, b.z - CAKE_POS[k].z) > CAKE_R + 4) && Math.hypot(b.x - CAKE_POS[i + 1].x, b.z - CAKE_POS[i + 1].z) < CAKE_R + 14), 'chaque bourdon attend au pied de son gâteau ; aucun à la galette');
    // partie d'avant le recul de la galette : la grue devenue trop loin est rendue au prix payé
    const m = new GameState(mulberry(2)), d = JSON.parse(m.serialize()); delete d.map; d.money = 0; d.buildings = [[BUILD_ORDER.indexOf('harv'), -1, 41, 0], [BUILD_ORDER.indexOf('harv'), -20, 32, 0]]; d.player.pos = [0, 0, 40];
    const w = new GameState(mulberry(2)); ok(w.load(JSON.stringify(d)) && w.factory.refunded.length >= 1 && w.money >= 250 && w.player.pos.z === SPAWN.z, `vieille partie : ${w.factory.refunded.length} grue(s) remboursée(s), ${w.money} pièces, départ devant le nid`);
  },
  // miettes libres, objectifs, défis, absence
  extras() {
    const g = new GameState(mulberry(3)), K = g.cakes[0];
    for (let k = 34; k < 46; k++) for (let i = 34; i < 46; i++) K.eat(i + k * 78, 1e9, 'me');
    g.player.pos = { x: 0, y: 40, z: 0 };
    step(g, 6);
    const L = g.loose.list, n = L.length;
    ok(n > 60 && n <= 260, `${n} morceaux libres après l'éboulement`);
    ok(L.every(c => c.y > 0 && c.y < 13 && !K.solidAt(Math.floor(c.x), Math.floor(c.y), Math.floor(c.z))) || L.filter(c => K.solidAt(Math.floor(c.x), Math.floor(c.y), Math.floor(c.z))).length < n * 0.03, 'posés sur le sol ou la pâte');
    ok(L.filter(c => c.sleep).length > n * 0.7, 'ils finissent par se poser');
    const c = L.find(q => q.sleep)!; g.upg.sac = 20; g.player.pos = { x: c.x, y: c.y - 0.2, z: c.z }; step(g, 1.5);
    ok(g.player.bag > 0, `ramassage au passage (${g.player.bag} miettes)`);
    g.crumbsEaten = 5; step(g, 1.1); ok(g.meta.goal === 1 && g.money >= 5, 'premier objectif rempli');
    g.meta.checkDay(1.7e12); g.meta.checkDay(1.7e12 + 86400000); ok(g.meta.daily.length === 3 && g.meta.streak === 2 && g.meta.jelly === 2, 'défis du jour et série');
    g.passive = 100; const a = g.meta.away(7200)!; ok(a.v === 216000 && g.meta.away(60) === null, 'gains pendant l’absence');
    g.meta.spawnLady(); ok(g.meta.catchLady() && g.meta.counts.lady === 1, 'coccinelle attrapée');
  },
  // une partie à deux, reliée en mémoire avec 100 ms de trajet dans chaque sens
  coop() {
    const h = new GameState(mulberry(5)), a = new GameState(mulberry(9)), host = new Host(h);
    h.money = 1e9; h.upg.recruit = 20; h.upg.train = 4; h.upg.eng = h.upg.planCream = 1; h.colony.sync();
    h.factory.build('wheel', 12, 62, 0); step(h, 30); h.events.length = 0;
    a.player.name = 'Zoé'; a.money = 123; const mine = a.serialize();
    let now = 0, bytes = 0, bye = false; const wire: { at: number; f: () => void }[] = [];
    const post = (f: () => void) => wire.push({ at: now + 0.1, f });
    const guest = new Guest(a, m => { const s = JSON.stringify(m); post(() => host.receive(id, JSON.parse(s) as Msg)); });
    const id = host.join(m => { const s = JSON.stringify(m); if (m.t === 's') bytes += s.length; post(() => { const q = JSON.parse(s) as Msg; if (q.t === 'bye') bye = true; else guest.receive(q); }); }, 'Zoé', 2);
    const pose = { x: 0, y: 0.6, z: 0, w: 0.8 }, got: string[] = [], hostGot: string[] = [];
    const run = (s: number, each?: () => void) => { for (let n = 0; n < s / DT; n++) {
      now += DT; while (wire.length && wire[0].at <= now) wire.shift()!.f();
      h.tick(DT); host.capture(h.events); for (const e of h.events) if (e.pid === id) hostGot.push(e.type); h.events.length = 0; host.me(pose, 0.5, 7); host.update(DT);
      if (a.mirror) { guest.tick(DT); guest.update(DT, a.player.pos, { x: 0, y: 0, z: 0, w: 1 }, 0); } for (const e of a.events) got.push(e.type); a.events.length = 0; each?.();
    } };
    const same = () => h.cakes.reduce((n, K, k) => { for (let b = 0; b < BLOCKS; b++) if (K.cake[b] !== a.cakes[k].cake[b]) n++; return n; }, 0);
    run(1); ok(a.mirror && h.mates.length === 1 && h.mates[0].name === 'Zoé' && a.colony.workers.length === 20, 'invitée arrivée, colonie recopiée');
    const hv = views.get(a.mates[0]); ok(hv?.q[1] === 0.6 && hv.q[3] === 0.8 && hv.stun === 0.5 && hv.biteN === 7, 'la fourmi de l’hôte se tourne chez l’invitée');
    h.player.hat = 'cerise'; a.player.hat = 'viking'; run(1); ok(a.mates[0].hat === 'cerise' && h.mates[0].hat === 'viking' && a.player.hat === 'viking', 'chacune voit le chapeau de l’autre et garde le sien');
    bytes = 0; run(20); const rate = bytes / 20 / 1024;
    ok(rate < 60, `débit vers l'invitée : ${rate.toFixed(1)} Ko/s`);
    // croquer
    const K = a.cakes[0], b = K.found ? 0 : (() => { for (let q = AREA * (LAYERS - 1); q < BLOCKS; q++) if (K.cake[q] && q !== K.feve) return q; return 0; })(), w = K.wpos(b);
    Object.assign(a.player.pos, { x: w.x, y: w.y + 1, z: w.z }); run(0.5);
    const r = a.playerBite(K, b, a.player); ok(r.taken > 0 && a.player.bag === r.taken, `morsure immédiate (${r.taken})`);
    const far = a.cakes[0].cake.findIndex((v, q) => v > 0 && Math.hypot(K.wpos(q).x - w.x, K.wpos(q).z - w.z) > 20), fv = h.cakes[0].cake[far]; a.playerBite(K, far, a.player);
    run(1); ok(h.mates[0].bag === r.taken && a.player.bag === r.taken, `l'hôte confirme (${h.mates[0].bag})`);
    ok(h.cakes[0].cake[far] <= fv && hostGot.filter(e => e === 'bite').length === 1, 'morsure trop lointaine refusée');
    ok(!got.includes('bite') || got.filter(e => e === 'bite').length < 400, 'pas de double effet');
    // vendre, acheter, construire
    Object.assign(a.player.pos, { x: 0.5, y: 0, z: 55.5 }); run(0.5); const v = a.playerSell(); run(1);
    ok(v > 0 && a.player.bag === 0 && h.mates[0].bag === 0, 'sac vendu');
    const m0 = h.upg.mand; ok(a.buy('mand') && a.upg.mand === m0 + 1, 'achat immédiat'); run(1); ok(h.upg.mand === m0 + 1 && a.upg.mand === m0 + 1, 'achat partagé');
    ok(a.factory.build('cream', 9, 62, 0) === null && a.factory.list.length === 2, 'canon posé chez l’invitée'); run(1.5);
    ok(h.factory.list.length === 2 && a.factory.list.length === 2 && a.factory.list.every((q, i) => q.id === h.factory.list[i].id), 'même usine des deux côtés');
    a.factory.demolish(12, 62); run(1.5); ok(h.factory.list.length === 1 && a.factory.list.length === 1, 'démolition partagée');
    // messages farfelus
    for (const m of [{ t: 'bite', a: [99, -5] }, { t: 'build', a: [0, 1e9, 1e9, 7] }, { t: 'buy', s: '__proto__' }, { t: 'mv', a: ['x', null] }, { t: 'hit', a: [NaN] }, { t: 'm', a: [] }, { t: 'zzz' }, { t: 'dir' }]) host.receive(id, m as unknown as Msg);
    run(1); ok(Number.isFinite(h.mates[0].pos.x) && h.factory.list.length === 1, 'messages farfelus sans effet');
    // combat
    h.cakes[0].found = h.cakes[1].unlocked = true; h.crowns = 1; h.war.startRaid(); run(3);
    ok(a.war.foes.length === h.war.foes.length && a.war.foes.length > 0, `araignées visibles (${a.war.foes.length})`);
    const f = a.war.foes[0], hp = h.war.foes.find(q => q.id === f.id)!.hp; Object.assign(a.player.pos, { x: f.pos.x + 1, y: 0, z: f.pos.z }); run(0.4, () => Object.assign(a.player.pos, { x: f.pos.x + 1, z: f.pos.z }));
    a.war.hit(f, 1, 'me'); run(0.6); const f2 = h.war.foes.find(q => q.id === f.id); ok(!f2 || f2.hp < hp, 'coup porté chez l’hôte');
    run(60); ok(same() < 40, `gâteaux identiques à ${same()} blocs près`);
    ok(Math.abs(a.money - h.money) < h.money * 0.01 + 5e4, 'même caisse');
    // nouveau pique-nique puis départ
    h.crowns = 6; h.war.boss = 2; h.nextPicnic('vent'); host.resync(); run(2);
    ok(a.meta.picnic === 1 && a.upg.mand === h.upg.mand && a.factory.list.length === h.factory.list.length && a.player.bag === 0, 'nouveau pique-nique suivi');
    host.stop(); run(0.5); guest.stop(); ok(bye && h.mates.length === 0 && !a.mirror, 'fin de la coop');
    a.reset('Zoé', 0); ok(a.load(mine) && a.money === 123 && a.upg.mand === 0 && a.meta.picnic === 0 && a.colony.workers.length === 0, 'sa propre partie est intacte');
    const c0 = a.cakes[0].remaining; a.upg.recruit = 5; a.colony.sync(); step(a, 40); ok(a.cakes[0].remaining < c0, 'et elle tourne de nouveau seule');
  },
};

export function run(names: string[]) {
  void LAYERS; void CAKE_POS; void NB_CAKES;
  for (const n of names.length ? names : Object.keys(tests)) { console.log(`— ${n}`); const t = performance.now(); tests[n](); console.log(`   (${((performance.now() - t) / 1000).toFixed(1)} s)`); }
  return failed;
}
