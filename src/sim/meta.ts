// ─────────────────────────────────────────────────────────────
// Ce qui donne envie de revenir : objectifs guidés, succès, défis du
// jour, gelée royale et bonus permanents, pique-niques à l'infini,
// coccinelle dorée, gains pendant l'absence.
// ─────────────────────────────────────────────────────────────
import { BUILDINGS, NEST, UPG, type BuildType } from '../core/cfg';
import { TAU, clamp, mulberry, v3, type V3 } from '../core/math';
import type { GameState } from './game';
import { GIFTS, HATS } from './hats';

// compteurs de toute une vie de fourmi
export const COUNTERS = ['hand', 'bites', 'kills', 'raids', 'boss', 'drops', 'loose', 'lady', 'buys', 'built', 'royal', 'sold', 'collapse', 'trophies', 'feves', 'coop', 'time', 'sweets'] as const;
export type Counter = (typeof COUNTERS)[number];

export interface Perk { id: PerkId; name: string; desc: string; icon: string; max: number; base: number; step: number }
export type PerkId = 'gourmet' | 'croc' | 'gelee' | 'soldat' | 'heritage' | 'escorte' | 'plans' | 'flair' | 'nuit';
const K = (id: PerkId, name: string, desc: string, icon: string, max: number, base: number, step: number): Perk => ({ id, name, desc, icon, max, base, step });
export const PERKS: Perk[] = [
  K('gourmet', 'Palais royal', '+20 % sur tous les gains', 'crown', 50, 3, 1),
  K('croc', 'Mandibules de famille', '+25 % de morsure et de sac, +15 % en combat', 'harvest', 20, 2, 1),
  K('gelee', 'Élevées à la gelée', 'Ouvrières +10 % plus rapides et plus fortes', 'train', 20, 3, 1),
  K('soldat', 'Sang de guerrière', 'Guerrières +20 % de vie et de force', 'guard', 10, 3, 2),
  K('heritage', 'Héritage', 'Chaque pique-nique commence avec un trésor de pièces', 'coin', 8, 2, 1),
  K('escorte', 'Vieilles amies', 'Chaque pique-nique commence avec 2 ouvrières de plus', 'recruit', 10, 2, 1),
  K('plans', 'Mémoire des plans', 'Commence avec Ingénierie, puis Compacteur, Four, Décorateur', 'gear', 4, 5, 3),
  K('flair', 'Flair', 'Pépites et amandes +50 % plus fréquentes', 'pepite', 10, 2, 1),
  K('nuit', "L'équipe de nuit", 'Pendant ton absence : +10 % de rendement et +2 h', 'clock', 6, 2, 2),
];
export const PERK = Object.fromEntries(PERKS.map(p => [p.id, p])) as Record<PerkId, Perk>;

// Humeurs d'un pique-nique : chacune change la façon de jouer
export type ModKey = 'gain' | 'drops' | 'raids' | 'loot' | 'belt' | 'worker' | 'wload' | 'bite' | 'cap' | 'speed' | 'factory' | 'lady' | 'keep';
export interface Mood { id: string; name: string; desc: string; icon: string; m: Partial<Record<ModKey, number>> }
export const MOODS: Mood[] = [
  { id: 'pepites', name: 'Pluie de pépites', desc: 'Pépites et amandes ×5, mais tout se vend 20 % moins cher', icon: 'pepite', m: { drops: 5, gain: 0.8 } },
  { id: 'vent', name: 'Grand vent', desc: 'Ouvrières et tapis +40 % plus rapides, raids deux fois plus fréquents', icon: 'boot', m: { worker: 1.4, belt: 1.4, raids: 2 } },
  { id: 'moelleux', name: 'Pâte moelleuse', desc: 'Morsures ×2, éboulements sans perte. Ouvrières : charge −20 %', icon: 'cake', m: { bite: 2, keep: 2, wload: 0.8 } },
  { id: 'patissier', name: 'Concours de pâtisserie', desc: 'Usines deux fois plus rapides, mais tout se vend 15 % moins cher', icon: 'royal', m: { factory: 2, gain: 0.85 } },
  { id: 'nuee', name: 'La nuée', desc: 'Raids trois fois plus fréquents, butin ×5', icon: 'spider', m: { raids: 3, loot: 5 } },
  { id: 'geante', name: 'Fourmi géante', desc: 'Toi : morsure ×2, sac ×3, vitesse +25 %. Ouvrières : charge −40 %', icon: 'you', m: { bite: 2, cap: 3, speed: 1.25, wload: 0.6 } },
  { id: 'doree', name: 'Bonne étoile', desc: 'Coccinelles dorées trois fois plus fréquentes, tout se vend 10 % plus cher', icon: 'ladybug', m: { lady: 3, gain: 1.1 } },
];

// Objectifs : un fil rouge du premier coup de mandibule jusqu'à Arachna
export interface Goal { text: string; icon: string; reward: number; val: (g: GameState) => number; need: number }
const has = (t: string) => (g: GameState) => g.factory.countOf(t as never);
const Q = (text: string, icon: string, need: number, reward: number, val: (g: GameState) => number): Goal => ({ text, icon, need, reward, val });
export const GOALS: Goal[] = [
  Q('Croque des miettes du gâteau', 'harvest', 3, 5, g => g.crumbsEaten),
  Q('Rapporte ton sac à la fourmilière', 'bag', 1, 8, g => g.earned),
  Q('Achète un sac à dos plus grand (B)', 'cart', 1, 12, g => g.upg.sac),
  Q('Affûte tes mandibules', 'harvest', 2, 40, g => g.upg.mand),
  Q('Recrute ta première ouvrière', 'recruit', 1, 80, g => g.upg.recruit),
  Q('Réunis une petite équipe d’ouvrières', 'ant_worker', 5, 200, g => g.upg.recruit),
  Q("Découvre l'ingénierie fourmi", 'gear', 1, 700, g => g.upg.eng),
  Q('Pose une grue au bord du gâteau', 'harv', 1, 300, has('harv')),
  Q('Alimente-la avec une roue à fourmi', 'wheel', 1, 300, has('wheel')),
  Q('Livre des miettes au nid par tapis roulant', 'belt', 50, 1500, g => g.factory.delivered),
  Q('Construis un compacteur', 'comp', 1, 5000, has('comp')),
  Q('Déterre la fève et rapporte-la au nid', 'feve_found', 1, 30000, g => g.crowns),
  Q('Recrute une guerrière : des araignées rôdent', 'guard', 1, 200000, g => g.upg.guard),
  Q('Repousse un raid d’araignées', 'spider', 1, 300000, g => g.meta.counts.raids),
  Q('Construis un four', 'oven', 1, 80000, has('oven')),
  Q('Trouve la fève de la Forêt-noire', 'feve_found', 2, 4e5, g => g.crowns),
  Q('Installe un canon à chantilly', 'cream', 1, 5e5, has('cream')),
  Q('Fabrique des gâteaux royaux', 'royal', 10, 1.5e6, g => g.meta.counts.royal),
  Q('Trouve la troisième fève', 'feve_found', 3, 4e6, g => g.crowns),
  Q('Aligne une vraie escouade de guerrières', 'guard', 8, 1.5e7, g => g.upg.guard),
  Q('Mange un gâteau à 100 %', 'trophy', 1, 1e7, g => g.trophyCount),
  Q('Trouve la quatrième fève', 'feve_found', 4, 2e7, g => g.crowns),
  Q('Trouve la cinquième fève', 'feve_found', 5, 8e7, g => g.crowns),
  Q('Trouve la dernière fève', 'feve_found', 6, 3e8, g => g.crowns),
  Q('Défends la couronne contre Arachna', 'boss', 2, 1e9, g => g.war.boss),
];

// Succès : +1 % sur tous les gains chacun, gardés à vie
export interface Achievement { id: string; name: string; desc: string; icon: string; c: Counter; n: number }
const A = (id: string, name: string, desc: string, icon: string, c: Counter, n: number): Achievement => ({ id, name, desc, icon, c, n });
export const ACHIEVEMENTS: Achievement[] = [
  A('hand1', 'Première dent', 'Croque {0} miettes toi-même', 'harvest', 'hand', 100), A('hand2', 'Grosse faim', 'Croque {0} miettes toi-même', 'harvest', 'hand', 50000), A('hand3', 'Ogresse', 'Croque {0} miettes toi-même', 'harvest', 'hand', 5e6),
  A('drop1', 'Chercheuse de pépites', 'Trouve {0} pépites ou amandes', 'pepite', 'drops', 10), A('drop2', 'Nez fin', 'Trouve {0} pépites ou amandes', 'amande', 'drops', 500),
  A('sweet1', 'Bec sucré', 'Déniche {0} friandises dans la pâte', 'sweet_cerise', 'sweets', 15), A('sweet2', 'Chasse au trésor', 'Déniche {0} friandises dans la pâte', 'sweet_etoile', 'sweets', 400),
  A('loose1', 'Rien ne se perd', 'Ramasse {0} morceaux tombés', 'crumb', 'loose', 100), A('loose2', 'Balayette', 'Ramasse {0} morceaux tombés', 'crumb', 'loose', 2000),
  A('coll1', 'Attention dessous', 'Provoque {0} éboulements', 'warn', 'collapse', 25), A('coll2', 'Séisme', 'Provoque {0} éboulements', 'warn', 'collapse', 500),
  A('build1', 'Contremaître', 'Pose {0} bâtiments', 'gear', 'built', 50), A('build2', 'Empire industriel', 'Pose {0} bâtiments', 'gear', 'built', 600),
  A('royal1', 'Pâtissière', 'Fabrique {0} gâteaux royaux', 'royal', 'royal', 100), A('royal2', 'Étoilée', 'Fabrique {0} gâteaux royaux', 'royal', 'royal', 10000),
  A('kill1', 'Chasseuse', 'Bats {0} araignées', 'spider', 'kills', 10), A('kill2', 'Terreur à huit pattes', 'Bats {0} araignées', 'spider', 'kills', 250),
  A('raid1', 'Sentinelle', 'Repousse {0} raids', 'guard', 'raids', 5), A('raid2', 'Muraille', 'Repousse {0} raids', 'guard', 'raids', 50),
  A('lady1', 'Porte-bonheur', 'Attrape une coccinelle dorée', 'ladybug', 'lady', 1), A('lady2', 'Volière', 'Attrape {0} coccinelles dorées', 'ladybug', 'lady', 40),
  A('feve1', 'Reine des fèves', 'Rapporte {0} fèves', 'feve_found', 'feves', 6), A('feve2', 'Collier complet', 'Rapporte {0} fèves', 'feve_found', 'feves', 30),
  A('tro1', 'Assiette propre', 'Mange un gâteau entier', 'trophy', 'trophies', 1), A('tro2', 'Plus une miette', 'Mange {0} gâteaux entiers', 'trophy', 'trophies', 12),
  A('boss1', 'Tombeuse de veuve', 'Bats Arachna', 'boss', 'boss', 1), A('boss2', 'Ennemies jurées', 'Bats Arachna {0} fois', 'boss', 'boss', 5),
  A('coop1', 'À plusieurs, c’est meilleur', 'Joue {0} minutes à plusieurs', 'coop', 'coop', 10), A('time1', 'Fidèle au poste', 'Joue {0} minutes en tout', 'clock', 'time', 600),
];

interface DailyDef { text: string; icon: string; c: Counter; n: [number, number, number] }
const DAILY: DailyDef[] = [
  { text: 'Croque {0} miettes toi-même', icon: 'harvest', c: 'hand', n: [400, 8000, 90000] }, { text: 'Trouve {0} pépites ou amandes', icon: 'pepite', c: 'drops', n: [3, 15, 30] },
  { text: 'Ramasse {0} morceaux tombés', icon: 'crumb', c: 'loose', n: [20, 60, 120] }, { text: 'Bats {0} araignées', icon: 'spider', c: 'kills', n: [4, 12, 30] },
  { text: 'Fais {0} achats en boutique', icon: 'cart', c: 'buys', n: [8, 15, 25] }, { text: 'Pose {0} bâtiments', icon: 'gear', c: 'built', n: [10, 20, 40] },
  { text: 'Attrape {0} coccinelles dorées', icon: 'ladybug', c: 'lady', n: [2, 3, 4] }, { text: 'Déniche {0} friandises dans la pâte', icon: 'sweet_cerise', c: 'sweets', n: [5, 15, 30] }, { text: 'Joue {0} minutes', icon: 'clock', c: 'time', n: [10, 20, 30] },
];
export interface Daily { text: string; icon: string; c: Counter; n: number; from: number; done: boolean }
export interface Lady { pos: V3; prev: V3; t: number; a: number; yaw: number }

// Où aller pour l'objectif en cours : « up:… » une amélioration, « tool:… » un bâtiment, « cake » ou « nest »
const AT: Record<number, string> = { 0: 'cake', 1: 'nest', 2: 'up:sac', 3: 'up:mand', 4: 'up:recruit', 5: 'up:recruit', 6: 'up:eng', 7: 'tool:harv', 8: 'tool:wheel', 9: 'tool:belt', 10: 'tool:comp', 12: 'up:guard', 14: 'tool:oven', 16: 'tool:cream', 19: 'up:guard' };
export function guide(g: GameState): string {
  const a = AT[g.meta.goal] ?? '', [k, id] = a.split(':');
  if (k === 'tool' && !g.factory.unlocked(id as never)) { const r = BUILDINGS[id as BuildType].req; return 'up:' + (UPG[r].req && UPG[UPG[r].req!] && !g.upg[UPG[r].req!] ? UPG[r].req : r); }
  // les premières pièces : on croque, on rapporte, jusqu'à pouvoir acheter
  if (g.meta.goal > 0 && g.meta.goal < 5 && !(k === 'up' && g.canBuy(id).ok)) return g.player.bag >= g.stats().cap ? 'nest' : 'cake';
  return a;
}
export const BOOST_TIME = 600;                 // le goûter de la reine : gains ×2 pendant 10 minutes

const DAY = 86400000;
export const today = (now = Date.now()) => Math.floor((now - new Date(now).getTimezoneOffset() * 60000) / DAY);

export class Meta {
  jelly = 0; picnic = 0; mood = '';
  perks = Object.fromEntries(PERKS.map(p => [p.id, 0])) as Record<PerkId, number>;
  counts = Object.fromEntries(COUNTERS.map(c => [c, 0])) as Record<Counter, number>;
  got = new Set<string>();
  hats = new Set<string>();
  gifts = 0; giftDay = 0;                      // cadeaux déjà ouverts, jour du dernier
  goal = 0;
  day = 0; streak = 0; daily: Daily[] = [];
  boost = 0; boostWait = 0;                    // goûter de la reine : secondes restantes, attente avant le prochain offert
  frenzy = 0;                                  // secondes de frénésie (gains ×3)
  lady: Lady | null = null; private ladyT = 70;
  private slow = 0;
  constructor(private readonly g: GameState) {}

  mod(k: ModKey) { const m = this.mood ? MOODS.find(o => o.id === this.mood) : null; return m?.m[k] ?? 1; }
  // tout ce qui multiplie les gains
  gain() { return (1 + 0.2 * this.perks.gourmet) * (1 + 0.01 * this.got.size) * 2.5 ** this.picnic * this.mod('gain') * (this.frenzy > 0 ? 3 : 1) * (this.boost > 0 ? 2 : 1); }
  get costMul() { return 2 ** this.picnic; }
  count(c: Counter, n: number) { this.counts[c] += n; }

  clear() {
    this.jelly = this.picnic = this.goal = this.day = this.streak = this.frenzy = this.boost = this.boostWait = 0; this.mood = ''; this.daily = []; this.got.clear(); this.hats.clear(); this.gifts = this.giftDay = 0; this.lady = null; this.ladyT = 70;
    for (const p of PERKS) this.perks[p.id] = 0;
    for (const c of COUNTERS) this.counts[c] = 0;
  }
  // ───── Bonus permanents ─────
  perkCost(id: PerkId) { const p = PERK[id]; return p.base + p.step * this.perks[id]; }
  canPerk(id: PerkId) { return this.perks[id] < PERK[id].max && this.jelly >= this.perkCost(id); }
  buyPerk(id: PerkId) { if (!this.canPerk(id)) return false; this.jelly -= this.perkCost(id); this.perks[id]++; return true; }

  // ───── Nouveau pique-nique ─────
  jellyReward() { const g = this.g; return 10 + 2 * g.trophyCount + Math.floor(3 * Math.log10(1 + g.earned / this.costMul / 1e8)) + 2 * g.war.medal + 3 * this.picnic; }
  moodChoices(): Mood[] { const r = mulberry(this.picnic * 977 + 13 + this.counts.boss * 31), l = MOODS.filter(m => m.id !== this.mood); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l.slice(0, 3); }
  // ce que les bonus donnent au départ (après remise à zéro de la partie)
  startBonus() {
    const g = this.g, P = this.perks;
    if (P.heritage) g.money = Math.round(200 * 7 ** P.heritage * this.costMul);
    ['eng', 'planComp', 'planOven', 'planDeco'].slice(0, P.plans).forEach(id => { g.upg[id] = 1; });
    g.upg.recruit = 2 * P.escorte;
    if (P.escorte) g.colony.sync();
  }

  // ───── Défis du jour ─────
  checkDay(now = Date.now()) {
    const d = today(now);
    if (d === this.day) return;
    this.streak = d === this.day + 1 ? this.streak + 1 : 1;
    const first = this.day === 0; this.day = d;
    const r = mulberry(d * 7919), l = [...DAILY], lvl = this.g.crowns >= 3 || this.picnic ? 2 : this.g.crowns >= 1 ? 1 : 0;
    this.daily = [];
    while (this.daily.length < 3 && l.length) {
      const q = l.splice(Math.floor(r() * l.length), 1)[0];
      if ((q.c === 'kills' && lvl < 1) || (q.c === 'built' && !this.g.upg.eng)) continue;
      this.daily.push({ text: q.text, icon: q.icon, c: q.c, n: q.n[lvl], from: this.counts[q.c], done: false });
    }
    if (!first) { const j = Math.min(3, this.streak); this.jelly += j; this.g.emit({ type: 'streak', n: this.streak, value: j }); }
  }
  // ───── Cadeau du jour ─────
  get giftReady() { return this.day > 0 && this.day !== this.giftDay; }
  giftCoins(n: number) { const g = this.g; return Math.round(n * Math.max(60 * 6 ** g.crowns * this.costMul, g.passive * 240)); }
  openGift(): boolean {
    if (!this.giftReady) return false;
    const g = this.g, q = GIFTS[this.gifts % GIFTS.length]; this.giftDay = this.day; this.gifts++;
    let k = q.k, n = q.n;
    if (q.hat) { if (this.hats.has(q.hat)) k = 'jelly'; else this.giveHat(q.hat); }
    if (k === 'coins') { n = this.giftCoins(q.n); g.earn(n, null); } else if (k === 'jelly') this.jelly += n; else if (k === 'snack') this.boost += BOOST_TIME;
    g.emit({ type: 'gift', text: k, value: n });
    return true;
  }
  private giveHat(id: string) { this.hats.add(id); if (!this.g.player.hat) this.g.player.hat = id; this.g.emit({ type: 'hat', text: id }); }
  progress(d: Daily) { return clamp(Math.floor(this.counts[d.c] - d.from), 0, d.n); }

  // ───── Absence : la colonie a continué au ralenti ─────
  away(seconds: number) {
    const g = this.g, cap = (4 + 2 * this.perks.nuit) * 3600, s = Math.min(cap, seconds), v = g.passive * s * (0.3 + 0.1 * this.perks.nuit);
    if (seconds < 300 || v < 10) return null;
    return { v: Math.floor(v), s, full: seconds > cap };
  }

  // ───── Goûter de la reine : ×2, contre une gelée royale ou une vidéo ─────
  snack(free: boolean) {
    if (this.boost > BOOST_TIME * 2 || (free ? this.boostWait > 0 : this.jelly < 1)) return false;
    if (free) this.boostWait = BOOST_TIME * 1.5; else this.jelly--;
    this.boost += BOOST_TIME; return true;
  }

  // ───── Coccinelle dorée ─────
  spawnLady() {
    const g = this.g, p = g.players()[Math.floor(g.rand() * g.players().length)].pos, a = g.rand() * TAU, pos = v3(p.x + Math.sin(a) * 26, 7, p.z + Math.cos(a) * 26);
    this.lady = { pos, prev: { ...pos }, t: 0, a: a + Math.PI + (g.rand() - 0.5) * 0.5, yaw: 0 };
    g.emit({ type: 'lady', pos: { ...pos } });
  }
  catchLady(): boolean {
    const g = this.g, L = this.lady;
    if (!L) return false;
    this.lady = null; this.count('lady', 1);
    const r = g.rand(), pos = { ...L.pos };
    if (r < 0.06) { this.jelly++; g.emit({ type: 'ladyGot', text: 'jelly', value: 1, pos }); }
    else if (r < 0.4) { this.frenzy = 25 + 3 * g.upg.miel; g.emit({ type: 'ladyGot', text: 'frenzy', value: this.frenzy, pos }); }
    else { const v = Math.max(30 * 5 ** g.crowns, g.income() * 40); g.earn(v, null); g.emit({ type: 'ladyGot', text: 'coin', value: v, pos }); }
    return true;
  }
  tick(dt: number) {
    const g = this.g, L = this.lady;
    this.frenzy = Math.max(0, this.frenzy - dt); this.boost = Math.max(0, this.boost - dt); this.boostWait = Math.max(0, this.boostWait - dt);
    this.counts.time += dt / 60; if (g.mates.length) this.counts.coop += dt / 60;
    if (!L) { if (g.earned > 50 && (this.ladyT -= dt * this.mod('lady') * (1 + 0.15 * g.upg.miel)) <= 0 && !g.war.queen) { this.ladyT = 110 + g.rand() * 130; this.spawnLady(); } }
    else {
      L.prev = { ...L.pos }; L.t += dt;
      // elle zigzague, se rapproche du sol au milieu de son vol, puis repart
      const a = L.a + 0.9 * Math.sin(L.t * 0.9) + 0.4 * Math.sin(L.t * 2.3), sp = 3.4;
      L.pos.x += Math.sin(a) * sp * dt; L.pos.z += Math.cos(a) * sp * dt; L.yaw = a;
      const over = g.cakeNear(L.pos.x, L.pos.z, 3) ? 12.4 : Math.hypot(L.pos.x - NEST.x, L.pos.z - NEST.z) < 8 ? 3 : 0;
      const want = over + (L.t < 19 ? 1.1 + 0.6 * Math.sin(L.t * 1.7) : 1 + (L.t - 19) * 3); L.pos.y += (want - L.pos.y) * Math.min(1, dt * 1.6);
      if (L.t > 26) this.lady = null;
    }
    if ((this.slow -= dt) > 0) return;
    this.slow = 0.5;
    // objectif atteint : récompense, et on passe au suivant
    const q = GOALS[this.goal];
    if (q && q.val(g) >= q.need) { const v = q.reward * this.costMul; this.goal++; g.money += v; g.emit({ type: 'goal', text: q.text, value: v }); }
    for (const a of ACHIEVEMENTS) if (!this.got.has(a.id) && this.counts[a.c] >= a.n) { this.got.add(a.id); g.emit({ type: 'achievement', text: a.id }); }
    for (const h of HATS) if (h.c && !this.hats.has(h.id) && this.counts[h.c] >= h.n) this.giveHat(h.id);
    for (const d of this.daily) if (!d.done && this.progress(d) >= d.n) { d.done = true; this.jelly++; g.emit({ type: 'dailyDone', text: d.text, n: d.n }); }
  }

  serialize() { return { j: this.jelly, p: this.picnic, m: this.mood, perks: this.perks, c: Object.fromEntries(Object.entries(this.counts).map(([k, v]) => [k, Math.round(v * 100) / 100])), a: [...this.got], g: this.goal, day: this.day, s: this.streak, d: this.daily, b: Math.round(this.boost), bw: Math.round(this.boostWait), h: [...this.hats], gn: this.gifts, gd: this.giftDay }; }
  load(d: ReturnType<Meta['serialize']> | undefined) {
    this.clear();
    if (!d) return;
    const n = (v: unknown, def = 0) => (typeof v === 'number' && isFinite(v) ? v : def);
    this.jelly = n(d.j); this.picnic = n(d.p); this.mood = MOODS.some(m => m.id === d.m) ? d.m : ''; this.goal = n(d.g); this.day = n(d.day); this.streak = n(d.s); this.boost = clamp(n(d.b), 0, 1e4); this.boostWait = clamp(n(d.bw), 0, 1e4);
    for (const p of PERKS) this.perks[p.id] = clamp(n(d.perks?.[p.id]), 0, p.max);
    for (const c of COUNTERS) this.counts[c] = n((d.c as Record<string, number>)?.[c]);
    for (const a of d.a ?? []) if (ACHIEVEMENTS.some(o => o.id === a)) this.got.add(a);
    for (const h of d.h ?? []) if (HATS.some(o => o.id === h)) this.hats.add(h);
    this.gifts = n(d.gn); this.giftDay = n(d.gd);
    this.daily = (Array.isArray(d.d) ? d.d : []).filter(q => (COUNTERS as readonly string[]).includes(q.c)).slice(0, 3);
  }
}
