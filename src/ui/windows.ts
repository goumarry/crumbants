// Fenêtres : boutique, prix, aide, gestion des ouvrières.
import { ANT_COLORS, FX, ITEMS, ITEM_TYPES, NB_CAKES, PUB_STEP, UPG } from '../core/cfg';
import { F, P, T, fmt, keyName, lang, moveKeys, num } from '../core/lang';
import { play } from '../core/audio';
import { crazy } from '../core/crazy';
import type { GameState } from '../sim/game';
import { GIFTS, HATS } from '../sim/hats';
import { ACHIEVEMENTS, BOOST_TIME, GOALS, PERKS, PERK, type Mood, type PerkId } from '../sim/meta';
import { bonusRows, bonusSig } from './bonus';
import { button, el, icon, meter, svgOf, tip, tx, type Kid } from './dom';
import { isTouch } from './touch';

export type Tab = 'shop' | 'goals' | 'look' | 'cakes' | 'royal' | 'prices' | 'help' | 'away' | 'taxi';
const TABS: [Tab, string, string][] = [['shop', 'Boutique', 'cart'], ['goals', 'Objectifs', 'goal'], ['look', 'Ma fourmi', 'hat_noeud'], ['cakes', 'Gâteaux', 'cake'], ['royal', 'Gelée royale', 'jelly'], ['prices', 'Colonie', 'chart'], ['help', 'Aide', 'help']];
const ICON: Record<string, string> = { mand: 'harvest', sac: 'bag', mach: 'lightning', pattes: 'boot', recruit: 'recruit', train: 'train', eng: 'gear', turbo: 'turbo', oil: 'oil', planComp: 'planComp', planOven: 'planOven', planDeco: 'planDeco', chefs: 'chef', pub: 'tv', guard: 'guard', fang: 'fang', planCream: 'planCream', soin: 'soin', piment: 'piment', armure: 'armure', taxi: 'taxi', miel: 'miel', geant: 'geant' };
const GROUPS: [string, string, string[]][] = [
  ['Ta fourmi', 'ant', ['mand', 'sac', 'mach', 'pattes', 'taxi', 'armure', 'geant']], ['Les ouvrières', 'recruit', ['recruit', 'train']],
  ["L'usine", 'gear', ['eng', 'turbo', 'oil', 'planComp', 'planOven', 'planDeco', 'chefs']], ['Défendre le nid', 'guard', ['guard', 'fang', 'soin', 'planCream', 'piment']], ['Commerce', 'tv', ['pub', 'miel']],
];
// valeur actuelle → valeur suivante (§ … § : la nouvelle, en vert)
const g = (s: string | number) => `§${s}§`;
const EFFECT: Record<string, (l: number) => string> = {
  mand: l => F('Morsure : {0} → {1} miettes', fmt(FX.bite(l)), g(fmt(FX.bite(l + 1)))),
  sac: l => F('Sac : {0} → {1} miettes', fmt(FX.cap(l)), g(fmt(FX.cap(l + 1)))),
  mach: l => F('Entre deux morsures : {0} s → {1} s', num(FX.cooldown(l), 2), g(num(FX.cooldown(l + 1), 2))),
  pattes: l => F('Vitesse : {0} → {1}', num(FX.speed(l), 1), g(num(FX.speed(l + 1), 1))),
  recruit: l => F('Ouvrières : {0} → {1}', l, g(l + 1)),
  train: l => F('Charge {0} → {1} · cadence {2}/s → {3}/s', fmt(FX.wLoad(l)), g(fmt(FX.wLoad(l + 1))), num(FX.wRate(l), 1, true), g(num(FX.wRate(l + 1), 1, true))),
  turbo: l => F('Grues : {0}/s → {1}/s · portée {2} → {3}', num(FX.hRate(l), 1, true), g(num(FX.hRate(l + 1), 1, true)), FX.hRange(l), g(FX.hRange(l + 1))),
  oil: l => F('Tapis : {0} → {1} cases/s', num(FX.belt(l), 1), g(num(FX.belt(l + 1), 1))),
  chefs: l => F('Usines : ×{0} → ×{1}', num(FX.factory(l), 1), g(num(FX.factory(l + 1), 1))),
  guard: l => F('Guerrières : {0} → {1}', l, g(l + 1)),
  fang: l => F('Force ×{0} → ×{1} · vie {2} → {3}', num(1.32 ** l, 1), g(num(1.32 ** (l + 1), 1)), 90 + 45 * l, g(135 + 45 * l)),
  soin: l => F('Chances de survie : {0} % → {1} %', 10 * l, g(10 * (l + 1))),
  piment: l => F('Cadence +{0} % → +{1} % · portée {2} → {3}', 15 * l, g(15 * (l + 1)), num(18 + 1.5 * l, 1, true), g(num(19.5 + 1.5 * l, 1, true))),
  armure: l => F('Cœurs : {0} → {1}', 5 + l, g(6 + l)),
  miel: l => F('Coccinelles +{0} % → +{1} % · frénésie {2} s → {3} s', 15 * l, g(15 * (l + 1)), 25 + 3 * l, g(28 + 3 * l)),
  geant: l => F('Morsure et sac : ×{0} → ×{1}', num(1.5 ** l, 1), g(num(1.5 ** (l + 1), 1))),
  pub: l => F('Tous les prix : +{0} % → +{1} %', Math.round(100 * PUB_STEP * l), g(Math.round(100 * PUB_STEP * (l + 1)))),
};
const rich = (s: string) => el('p', ...s.split('§').map((x, i) => (i & 1 ? el('b', x) : x)));
const cat = (title: string, ic: string) => el('.cat', icon(ic, 32), el('span', title));

export class Windows {
  tab: Tab | null = null;
  onChange: (open: boolean) => void = () => {};
  private readonly overlay = el('.overlay'); private readonly head = el('header'); private readonly body = el('.scroll'); private sig = ''; private cake = 0;
  onPicnic: (mood: string) => void = () => {}; isGuest: () => boolean = () => false;
  away: { v: number; s: number; full: boolean } | null = null; private mood = '';
  wish = '';                                   // l'achat que réclame l'objectif en cours
  stand = 0;                                   // le bourdon à qui l'on parle : 0 au nid, k au gâteau k
  onReward: (what: 'away' | 'snack' | 'troops') => void = () => {}; onFly: (k: number) => void = () => {};
  private hold = 0; private held = false;
  constructor(private readonly game: GameState, root: HTMLElement) {
    this.overlay.append(el('.panel', this.head, this.body)); this.overlay.hidden = true;
    this.overlay.addEventListener('pointerdown', e => { if (e.target === this.overlay) this.close(); });
    root.append(this.overlay);
    for (const n of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(n, () => { clearTimeout(this.hold); this.hold = 0; });
  }
  get isOpen() { return this.tab !== null; }
  toggle(t: Tab) { if (this.tab === t) this.close(); else this.open(t); }
  open(t: Tab) {
    const was = this.isOpen, moved = this.tab !== t;
    this.mood = ''; this.tab = t; this.overlay.hidden = false; this.overlay.classList.toggle('mini', t === 'away' || t === 'taxi'); this.sig = ''; this.refresh();
    if (moved) this.body.scrollTop = 0;
    if (!was) this.onChange(true);
  }
  close() { if (!this.isOpen) return; this.tab = null; this.overlay.hidden = true; this.onChange(false); }

  refresh() {
    if (!this.tab) return;
    const G = this.game, C = G.colony;
    const M = G.meta;
    const sig = this.tab === 'help' || this.tab === 'away' ? lang() + this.tab : this.tab === 'goals' ? [lang(), M.goal, fmt(GOALS[M.goal]?.val(G) ?? 0), M.got.size, M.streak, M.gifts, M.giftReady, M.daily.map(d => `${d.text}${M.progress(d)}`)].join() : this.tab === 'look' ? [lang(), M.hats.size, G.player.hat, G.player.color, HATS.map(h => (h.c && !M.hats.has(h.id) ? fmt(M.counts[h.c]) : ''))].join() : this.tab === 'royal' ? [lang(), M.jelly, Object.values(M.perks), bonusSig(G), this.mood, G.war.boss, G.trophyCount].join() : [lang(), this.tab, this.wish, crazy.canReward, Math.ceil(M.boost / 5), M.boostWait > 0, M.jelly, G.war.lost, G.war.active, this.tab === 'prices' ? Math.floor(G.playTime / 2) : '', this.tab === 'cakes' ? '' : fmt(G.money), Object.values(G.upg), C.alloc, C.recruitTo, this.cake, G.trophyCount, G.cakes.map(K => `${+K.unlocked}${+K.found}${+K.feveHint}${+K.enraged}${this.tab === 'cakes' ? fmt(K.remaining) : ''}`), C.workers.filter(w => w.at !== w.cake).length].join();
    if (sig === this.sig) return;
    // un bouton en train d'être cliqué ne doit pas disparaître sous la souris
    if (this.sig && !this.held && this.body.querySelector('.btn:active')) return;
    this.sig = sig;
    this.head.replaceChildren(...(this.tab === 'away' ? [button('cream', tx('Pendant ton absence'), () => {}, 'clock', 30)] : this.tab === 'taxi' ? [button('cream', tx('Taxi bourdon'), () => {}, 'taxi', 30)] : TABS.filter(([id]) => (id !== 'cakes' || G.cakes[1].unlocked) && (id !== 'look' || (!G.mirror && (M.hats.size > 0 || M.goal > 3))) && (id !== 'royal' || M.jelly || M.picnic || G.crowns > 0)).map(([id, l, ic]) => { const b = button('cream', tx(l), () => this.open(id), ic, 28); b.classList.add('tab'); b.title = T(l); if (id === this.tab) b.classList.add('on'); return b; })), this.closeBtn());
    const top = this.body.scrollTop;
    this.body.replaceChildren(...{ shop: () => this.shop(), prices: () => this.prices(), help: () => this.help(), cakes: () => this.cakes(), goals: () => this.goals(), look: () => this.look(), royal: () => this.royal(), away: () => this.awayCard(), taxi: () => this.taxi() }[this.tab]());
    this.body.scrollTop = top;
  }
  private closeBtn() { const b = button('red', null, () => this.close(), 'close', 24); b.classList.add('x'); return b; }
  touch() { this.redraw(); }
  private redraw() { this.sig = ''; setTimeout(() => this.refresh()); }

  // ───── Boutique ─────
  private shop(): Node[] {
    const G = this.game, n = G.trophyCount, out: Node[] = [], soon: HTMLElement[] = [], done: HTMLElement[] = [], chip = (id: string, t: string) => el('.chip', icon(ICON[id], 30), el('div', el('b', T(UPG[id].name)), el('small', t)));
    out.push(...this.offers());
    for (const [t, ic, ids] of GROUPS) {
      const now = ids.filter(id => {
        const u = UPG[id], why = G.canBuy(id).why;
        if (why === 'max') { done.push(chip(id, T(u.max === 1 ? 'acquis' : 'niveau maximum'))); return false; }
        // ce qui n'est pas encore débloqué se résume à une vignette, si c'est pour bientôt
        if (why === 'req') { if (u.req!.startsWith('cake') ? +u.req!.slice(4) <= G.crowns + 2 : G.canBuy(u.req!).why !== 'req') soon.push(chip(id, T(u.reqText!))); return false; }
        return true;
      });
      if (now.length) out.push(cat(T(t), ic), el('.ups', ...now.map(id => this.upgrade(id))));
    }
    if (soon.length) out.push(cat(T('Bientôt'), 'lock'), el('.chiprow.off', ...soon));
    if (done.length) out.push(cat(T('Terminé'), 'star'), el('.chiprow', ...done));
    out.push(cat(F('Trophées · {0} / 6 · +{1} % sur tous les gains', n, 10 * n), 'trophy'), el('.tro', ...G.cakes.map((K, i) => {
      const has = G.trophies[i], e = el('div', icon('trophy', 40), has ? T(K.theme.name) : F('Gâteau {0}', i + 1), el('small', has ? '+10 %' : F('{0} % mangé', Math.floor(100 * (1 - K.remaining / K.total)))));
      if (has) e.className = 'has'; return e;
    })));
    return out;
  }
  // coups de pouce : contre une gelée, ou une vidéo quand il y en a
  private offers(): Node[] {
    const G = this.game, M = G.meta, out: Node[] = [], guest = this.isGuest();
    if (guest) return out;
    const free = crazy.canReward && M.boostWait <= 0;
    if (M.boost > 0 || free || M.jelly > 0) {
      const [m, f] = meter('.gold'); f(M.boost / BOOST_TIME);
      const e = el('.up.offer', el('.tile', icon('gouter', 44)), el('.grow', el('h4', T('Le goûter de la reine')), el('p', T('Tous les gains ×2 pendant 10 minutes')), M.boost > 0 ? el('.row', m, F('{0} min', Math.ceil(M.boost / 60))) : null));
      if (free) e.append(button('green', T('Regarder'), () => this.onReward('snack'), 'video', 30));
      if (M.jelly > 0) { const b = button('gold', '1', () => { if (M.snack(false)) play('pickup'); else play('error'); this.redraw(); }, 'jelly', 28); b.disabled = M.boost > BOOST_TIME * 2; e.append(b); }
      out.push(e);
    }
    if (G.war.lost > 0 && crazy.canReward && !G.war.active && G.war.boss !== 1) out.push(el('.up.offer', el('.tile', icon('soin', 44)), el('.grow', el('h4', T('Renforts')), el('p', P(G.war.lost, 'Remplace la guerrière tombée au dernier raid', 'Remplace les {0} guerrières tombées au dernier raid'))), button('green', T('Regarder'), () => this.onReward('troops'), 'video', 30)));
    return out;
  }
  private buy(id: string) { const ok = this.game.buy(id); play(ok ? 'buy' : 'error'); this.sig = ''; return ok; }
  private upgrade(id: string) {
    const G = this.game, u = UPG[id], l = G.upg[id], c = G.canBuy(id), single = u.max === 1;
    const mid = el('.grow', el('h4', T(u.name)), rich(EFFECT[id]?.(l) ?? T(u.desc)));
    const b = button(c.ok ? 'green' : 'gold', fmt(c.cost), () => { if (!this.held) this.buy(id); this.held = false; setTimeout(() => this.refresh()); }, 'coin', 24);
    b.disabled = !c.ok;
    // garder le bouton enfoncé achète en rafale
    if (!single) b.addEventListener('pointerdown', () => { this.held = false; const again = () => { if (!this.hold) return; this.held = true; if (this.buy(id)) { this.refresh(); this.hold = window.setTimeout(again, 110); } else { this.hold = 0; this.held = false; this.refresh(); } }; clearTimeout(this.hold); this.hold = window.setTimeout(again, 420); });
    const e = el('.up', el('.tile', icon(ICON[id], 44), single ? null : el('small', String(l))), mid, b); if (c.ok) e.classList.add('can'); if (id === this.wish) { e.classList.add('wish'); e.dataset.wish = T('Objectif'); }
    if (!single) e.style.setProperty('--lv', `${(100 * l) / u.max}%`); e.title = single ? '' : F('Niveau {0} / {1}', l, u.max);
    return e;
  }

  // ───── Ma fourmi : couleur et chapeaux ─────
  private look(): Node[] {
    const G = this.game, M = G.meta, p = G.player, svg = svgOf('ant');
    const cols = el('.cols', ...ANT_COLORS.map((c, i) => { const img = icon('ant', 38); img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replaceAll('#c0392b', c)); const b = el<'button'>('button', img); b.type = 'button'; b.classList.toggle('on', i === p.color); b.addEventListener('click', () => { b.blur(); play('click', -5, 1.2); p.color = i; this.redraw(); }); return b; }));
    return [
      cat(T('Sa couleur'), 'ant'), cols, cat(F('Ses chapeaux · {0} / {1}', M.hats.size, HATS.length), 'hat_noeud'),
      el('.hats', ...[null, ...HATS].map(h => {
        const id = h?.id ?? '', has = !h || M.hats.has(id), on = p.hat === id, v = h?.c ? Math.min(h.n, M.counts[h.c]) : 0;
        const b = el<'button'>('button.hat', icon(h ? 'hat_' + id : 'ant', 62), el('b', T(h?.name ?? 'Tête nue')), has ? el('small', T(on ? 'Porté' : 'Mettre')) : el('small', F(h.how, fmt(h.n))));
        if (h?.c && !has && h.n > 1) { const [m, f] = meter('.gold'); f(v / h.n); m.title = `${fmt(Math.floor(v))} / ${fmt(h.n)}`; b.append(m); }
        b.type = 'button'; b.disabled = !has; b.classList.toggle('on', on); b.addEventListener('click', () => { b.blur(); play('pickup', -4, 1.1); p.hat = id; this.redraw(); }); return b;
      })),
    ];
  }

  // ───── Cadeau du jour : sept cases, une par jour de jeu ─────
  private gifts(): Node[] {
    const M = this.game.meta, ready = M.giftReady, n = GIFTS.length, last = M.gifts - (ready ? 0 : 1), base = Math.max(0, last - (((last % n) + n) % n));
    return [cat(T('Cadeau du jour'), 'gift'), el('.gifts', ...GIFTS.map((q, i) => {
      const got = base + i < M.gifts, now = ready && base + i === M.gifts, k = q.hat && M.hats.has(q.hat) && !got ? 'jelly' : q.k;
      const val = got ? null : el('small', k === 'coins' ? '+' + fmt(M.giftCoins(q.n)) : k === 'jelly' ? '+' + q.n : k === 'snack' ? T('gains ×2') : T('chapeau'));
      const e = el(`.gift${got ? '.got' : now ? '.now' : ''}`, el('i', String(i + 1)), icon(got ? 'star' : k === 'jelly' ? 'jelly' : q.icon, 44), val);
      if (now) { const b = button('green', T('Ouvrir'), () => { if (M.openGift()) this.redraw(); }); e.append(b); }
      return e;
    })), ...(ready ? [] : [el('p.para', T('Reviens demain pour la case suivante. Si tu manques un jour, elle t’attend.'))])];
  }

  // ───── Objectifs, défis, succès ─────
  private goals(): Node[] {
    const G = this.game, M = G.meta, q = GOALS[M.goal], out: Node[] = [];
    const line = (ic: string, title: string, v: number, need: number, win: string, winIc: string, done = false) => { const [m, f] = meter(done ? '.green' : '.gold'); f(v / need); const e = el('.up', el('.tile', icon(ic, 40)), el('.grow', el('h4', title), el('.row', m, `${fmt(Math.floor(v))} / ${fmt(need)}`)), done ? icon('star', 42) : el('.gain', icon(winIc, 24), win)); if (done) e.classList.add('ok'); return e; };
    if (!G.mirror && M.day) out.push(...this.gifts());
    out.push(cat(F('Objectif {0} / {1}', Math.min(GOALS.length, M.goal + 1), GOALS.length), 'goal'));
    out.push(q ? line(q.icon, T(q.text), Math.min(q.need, q.val(G)), q.need, '+' + fmt(q.reward * M.costMul), 'coin') : el('p.para', T('Tous les objectifs sont remplis. La colonie te doit une statue en sucre.')));
    out.push(cat(T('Défis du jour'), 'calendar'), el('p.para', F('{0} de suite · chaque défi rapporte 1 gelée royale, de nouveaux défis arrivent à minuit', P(Math.max(1, M.streak), '{0} jour', '{0} jours'))));
    for (const d of M.daily) out.push(line(d.icon, F(d.text, fmt(d.n)), M.progress(d), d.n, '+1', 'jelly', d.done));
    out.push(cat(F('Succès · {0} / {1} · +{0} % sur tous les gains', M.got.size, ACHIEVEMENTS.length), 'star'), el('.ach', ...ACHIEVEMENTS.map(a => {
      const has = M.got.has(a.id), v = Math.min(a.n, M.counts[a.c]), [m, f] = meter('.gold'); f(v / a.n);
      const e = el(has ? '.has' : '', icon(a.icon, 34), el('.grow', el('b', T(a.name)), el('small', F(a.desc, fmt(a.n))), has ? null : m)); e.title = `${fmt(Math.floor(v))} / ${fmt(a.n)}`; return e;
    })));
    return out;
  }

  // ───── Gelée royale et nouveau pique-nique ─────
  private royal(): Node[] {
    const G = this.game, M = G.meta, guest = this.isGuest(), out: Node[] = [];
    out.push(el('.say', icon('jelly', 64), el('div', el('b', F('Gelée royale : {0}', M.jelly)), el('p.soft', T('Elle paie des bonus gardés pour toujours. On en gagne avec les pique-niques, les défis du jour et les coccinelles dorées.')))));
    const mine = bonusRows(G); out.push(cat(T('Tes bonus actifs'), 'star'), mine.length ? el('.bons', ...mine) : el('p.para', T('Aucun pour l’instant : achète un bonus permanent plus bas, ou termine un pique-nique.')));
    out.push(cat(F('Pique-nique n°{0}', M.picnic + 1), 'picnic'));
    if (G.war.boss !== 2) out.push(el('p.para', T('Trouve les six fèves et bats Arachna : tu pourras alors étaler une nouvelle nappe. Les gâteaux reviennent entiers, tout vaut 2,5 fois plus cher, et chaque pique-nique a son humeur.')));
    else if (guest) out.push(el('p.para', T('Seul l’hôte peut lancer un nouveau pique-nique.')));
    else {
      out.push(el('p.para', T('Choisis l’humeur du prochain pique-nique. Tu repars de zéro (pièces, boutique, bâtiments), mais tu gardes la gelée, ses bonus et tes succès, et tous les gains sont multipliés par 2,5.')));
      out.push(el('.moods', ...M.moodChoices().map((m: Mood) => {
        const sure = this.mood === m.id, b = button(sure ? 'red' : 'green', T(sure ? 'Sûr ? On remballe tout !' : 'Étaler la nappe'), () => { if (sure) this.onPicnic(m.id); else { this.mood = m.id; this.redraw(); } });
        return el('.mood', icon(m.icon, 58), el('b', T(m.name)), el('p.soft', T(m.desc)), el('.gain', icon('jelly', 24), '+' + M.jellyReward()), b);
      })));
    }
    out.push(cat(T('Bonus permanents'), 'crown'));
    for (const p of PERKS) out.push(this.perk(p.id, guest));
    return out;
  }
  private perk(id: PerkId, guest: boolean) {
    const M = this.game.meta, p = PERK[id], l = M.perks[id], max = l >= p.max, [m, f] = meter('.violet'); f(l / p.max);
    const mid = el('.grow', el('h4', T(p.name), el('small', F('niv {0}', l))), el('p', T(p.desc)), el('.row', m, `${l} / ${p.max}`));
    if (max) return el('.up', el('.tile', icon(p.icon, 44)), mid, icon('star', 42));
    const b = button(M.canPerk(id) ? 'green' : 'gold', String(M.perkCost(id)), () => { play(M.buyPerk(id) ? 'pickup' : 'error'); this.redraw(); }, 'jelly', 26); b.disabled = guest || !M.canPerk(id);
    return el('.up', el('.tile', icon(p.icon, 44)), mid, b);
  }

  // ───── Retour après une absence ─────
  private awayCard(): Node[] {
    const w = this.away!, h = Math.floor(w.s / 3600), m = Math.floor(w.s / 60) % 60, b = button('green', T('Merci les filles !'), () => { play('coin'); this.close(); }, 'coin', 30); b.classList.add('big');
    const more = crazy.canReward ? button('gold', T('Tripler'), () => this.onReward('away'), 'video', 30) : null; more?.classList.add('big');
    return [el('.away', icon('recruit', 90), el('p.para', F('Tes ouvrières ont continué au ralenti pendant {0}.', h ? F('{0} h {1} min', h, m) : F('{0} min', m))), el('.sum', icon('coin', 54), el('b', '+' + fmt(w.v))), w.full ? el('p.soft', T('Les réserves étaient pleines : le bonus « L’équipe de nuit » en prolonge la durée.')) : null, el('.duo', more, b))];
  }

  // ───── Prix ─────
  private prices(): Node[] {
    const G = this.game, KC = G.cakes[this.cake], m = G.gmult() * KC.vm;
    const pick = el('.row', el('b', T('Miettes du gâteau :')), ...G.cakes.map((K, i) => { const b = button(i === this.cake ? 'gold' : 'cream', String(i + 1), () => { this.cake = i; this.redraw(); }); b.disabled = !K.unlocked; return b; }));
    // d'où viennent les miettes, en ce moment
    const r = G.crumbRate(), tot = Math.max(1e-6, r.me + r.workers + r.cranes), src = ([['you', 'Toi', r.me], ['ant_worker', 'Ouvrières', r.workers], ['harv', 'Grues', r.cranes]] as [string, string, number][]).map(([ic, l, v]) => { const [mt, f] = meter('.gold'); f(v / tot); return el('.stat', icon(ic, 40), el('small', T(l)), el('b', F('{0} /s', fmt(v))), mt); });
    const st = ([['coin', 'pièces par seconde', fmt(G.income())], ['recruit', 'ouvrières', String(G.colony.wanted)], ['guard', 'guerrières', String(G.upg.guard)], ['gear', 'bâtiments', String(G.factory.list.length)], ['spider', 'araignées battues', fmt(G.meta.counts.kills)], ['clock', 'temps de jeu', `${Math.floor(G.playTime / 3600)} h ${String(Math.floor(G.playTime / 60) % 60).padStart(2, '0')}`]] as [string, string, string][]).map(([ic, l, v]) => el('.stat', icon(ic, 34), el('b', v), el('small', T(l))));
    const big = el('b', F('Multiplicateur : ×{0}', num(m, 2, true))); big.style.fontSize = '2.4rem';
    return [
      cat(T('Miettes récoltées'), 'crumb'), el('.stats.three', ...src), el('.stats', ...st), cat(T('Prix de vente'), 'tag'),
      pick, el('.row', icon('coin', 36), big), el('p.soft', F('Gâteau ×{0} · Pub +{1} % · trophées +{2} %', fmt(KC.vm), Math.round(100 * PUB_STEP * G.upg.pub), 10 * G.trophyCount) + ` · ${F('bonus ×{0}', num(G.meta.gain(), 2, true))}`),
      table(['Objet', 'Valeur', 'Miettes', 'Par miette'], ITEM_TYPES.map(t => [el('.row', icon(t, 24), T(ITEMS[t].name)), fmt(ITEMS[t].value * m), fmt(ITEMS[t].crumbs), '×' + num(ITEMS[t].value / ITEMS[t].crumbs, 2, true)])),
      cat(T('Les six gâteaux'), 'cake'),
      table(['Gâteau', 'Miettes', 'Valeur', 'Fève'], G.cakes.map(K => [el('.row', icon(K.found ? 'feve_found' : K.unlocked ? 'feve_hunt' : 'lock', 24), `${K.n} · ${T(K.theme.name)}`), fmt(K.total), '×' + fmt(K.vm), T(K.found ? 'trouvée' : K.unlocked ? (K.feveHint ? 'signalée' : 'à chercher') : 'sous cloche')])),
    ];
  }

  // ───── Aide ─────
  private help(): Node[] {
    const k = (...c: string[]) => c.map(keyName).join(' · '), p = (s: string) => el('p.para', s);
    return [
      cat(T('Le but'), 'feve_found'), p(T('Six gâteaux, six fèves. Croque, vends tes miettes à la fourmilière, agrandis ta colonie, et rapporte chaque fève au nid pour débloquer le gâteau suivant.')),
      cat(T('Commandes'), 'gear'),
      isTouch() ? table(['Geste', 'Action'], ([
        ['Pouce gauche', "se déplacer (pousse contre un mur pour l'escalader)"], ['Glisser à droite', 'orienter la caméra'], ['Pincer', 'zoomer'],
        ['Croquer (maintenu)', 'croquer le bloc devant toi, mordre les araignées ; glisse sans lâcher pour tourner'], ['Toucher un bloc', 'le croquer'], ['Construire', 'choisir un bâtiment, toucher la case, puis Poser ; glisser pour les tapis et la démolition'], ['Toucher un bâtiment', 'voir son état'],
      ] as [string, string][]).map(([a, b]) => [el('b', T(a)), T(b)])) : table(['Touche', 'Action'], ([
        [`${moveKeys()} · ${T('flèches')}`, "se déplacer (pousse contre un mur pour l'escalader)"], [T('Espace'), 'sauter'],
        [T('Clic gauche maintenu'), 'croquer · construire (glisser pour les tapis) · démolir (glisser : en chaîne)'], [T('Clic droit + glisser'), 'orienter la caméra'],
        [k('KeyV'), 'changer de vue : proche → large (construction) → fourmi'], [k('KeyE'), 'ramasser la fève · parler (gestionnaire, bourdon) · arracher une toile'], [T('1 · 2 à 9 · 0'), 'récolter · bâtiments · démolir'],
        [k('KeyR'), 'tourner un bâtiment'], [k('KeyB', 'KeyO', 'KeyT', 'KeyJ'), 'boutique · objectifs · gâteaux · gelée royale'], [k('KeyP', 'KeyH', 'KeyG', 'KeyM', 'KeyC'), 'colonie · aide · radiographie · son · jouer à plusieurs'], [T('Échap'), 'fermer · pause'],
      ] as [string, string][]).map(([a, b]) => [el('b', a), T(b)])),
      cat(T('Les araignées'), 'spider'),
      ...['Dès le deuxième gâteau, des araignées attaquent le nid : voleuses de pièces, tisseuses qui engluent tes machines, et grosses brutes.', isTouch() ? 'Approche-toi et garde Croquer enfoncé pour mordre. Tes guerrières et tes canons à chantilly font le reste.' : 'Approche-toi et maintiens le clic pour mordre. Tes guerrières et tes canons à chantilly font le reste.', 'Une voleuse abattue avant de quitter la nappe rend tout son butin.', 'Quand les six fèves sont trouvées, Arachna descend. Fuis les zones rouges, saute quand elle frappe le sol, et mords-la quand elle s’essouffle.'].map(s => p('•  ' + T(s))),
      cat(T('Astuces'), 'sparkle'),
      ...[
        'La gestionnaire, à son bureau devant le nid, répartit tes ouvrières entre les gâteaux.', 'Une fois adopté à la boutique, le taxi bourdon t’emmène d’un gâteau à l’autre : parle à celui qui attend devant le nid ou près d’un gâteau.',
        'À la boutique, garde un bouton enfoncé pour acheter en rafale.',
        'Une grue posée au bord du gâteau grignote le dessus : relie-la au nid par des tapis, et alimente le tout avec une roue à fourmi.',
        "Compacteur, puis four, puis décorateur : la même miette vaut jusqu'à 5 fois plus.", 'Les éboulements éparpillent des morceaux de gâteau : passe dessus pour les ramasser.', 'Une coccinelle dorée passe de temps en temps. Touche-la : pièces, frénésie ou gelée royale.',
        'Seule ta fourmi trouve des pépites et des amandes en croquant.', 'Chaque gâteau mangé à 100 % rapporte un trophée : +10 % sur tous les gains.',
      ].map(s => p('•  ' + T(s))),
    ];
  }

  // ───── Les six gâteaux : où en est chacun, qui y travaille, et comment y aller ─────
  private cakes(): Node[] {
    const G = this.game, C = G.colony, route = new Array(NB_CAKES).fill(0);
    for (const w of C.workers) if (w.cake >= 0 && w.at !== w.cake) route[w.cake]++;
    let shift = false; const by = (n: number) => (shift ? 5 * n : n);
    const act = (kind: 'gold' | 'green' | 'cream', l: Kid, f: () => void, hint: string, ic?: string) => { const b = tip(button(kind, l, () => { f(); this.redraw(); }, ic, 22), hint); b.addEventListener('pointerdown', e => { shift = e.shiftKey; }); return b; };
    const rows = G.cakes.map((K, k) => {
      const eaten = 1 - K.remaining / K.total, rage = K.enraged && K.remaining > 0, dot = el('.dot'); dot.style.background = K.theme.glaze;
      if (!K.unlocked) return el('.mgr.off', dot, el('.grow', el('h4', T(K.theme.name)), el('p', T('Sous cloche'))), icon('lock', 30));
      const [m, f] = meter('.gold'); f(eaten);
      const info = [F('{0} % mangé', Math.floor(100 * eaten)), F('miettes ×{0}', fmt(K.vm)), !K.found && K.feveHint && T('fève signalée !'), route[k] > 0 && F('{0} en route', route[k]), rage && T('ENRAGÉES')].filter(Boolean).join(' · ');
      return el(`.mgr${K === G.currentCake(G.player.pos.x, G.player.pos.z) ? '.here' : ''}`, icon(K.found ? 'feve_found' : 'feve_hunt', 34), el('.grow', el('h4', dot, T(K.theme.name)), el('.row', m), el(rage ? 'p.rage' : 'p', info)),
        act('cream', '−', () => C.move(k, by(-1)), 'Retirer une ouvrière'), el('span.n', String(C.alloc[k])), act('gold', '+', () => C.move(k, by(1)), 'Ajouter une ouvrière'), act('cream', T('Toutes'), () => C.allTo(k), 'Toutes les ouvrières ici'), act(C.recruitTo === k ? 'green' : 'cream', null, () => C.setRecruit(k), 'Les nouvelles recrues iront ici', 'recruit'));
    });
    return [
      el('.row.head', el('.grow', el('b', P(C.wanted, '{0} ouvrière', '{0} ouvrières')), el('span.soft', ' · ' + F('{0} au repos', C.resting))), act('green', T('Répartir équitablement'), () => C.spread(), 'Partager les ouvrières entre les gâteaux')),
      ...rows,
    ];
  }

  // ───── Le bourdon : il propose ses destinations ─────
  private taxi(): Node[] {
    const G = this.game, heavy = !!G.feveObj?.carried && G.feveObj.by === G.player.id;
    if (!G.upg.taxi) return [el('p.para', T('« Bzzz ! Adopte-nous, et nous te porterons d’un gâteau à l’autre. »')), this.upgrade('taxi')];
    const go = (k: number, ic: Kid, name: string, info: string) => {
      const b = button('gold', T('S’envoler'), () => { this.close(); this.onFly(k); }, 'taxi', 30); b.classList.add('fly'); b.disabled = heavy;
      return el('.mgr', ic, el('.grow', el('h4', name), el('p', info)), b);
    };
    return [
      el('p.para', T(heavy ? 'La fève est trop lourde pour le bourdon : rapporte-la à pied !' : '« Bzzz ! Je t’emmène où ? »')),
      ...(this.stand ? [go(-1, icon('ant', 34), `${T('La fourmilière')} · ${T(G.cakes[0].theme.name)}`, T('Vendre son sac, défendre le nid'))] : []),
      ...G.cakes.map((K, k) => { if (!k || !K.unlocked || k === this.stand) return null; // la galette : par le bourdon du nid
        const dot = el('.dot'); dot.style.background = K.theme.glaze; return go(k, dot, T(K.theme.name), F('{0} % mangé', Math.floor(100 * (1 - K.remaining / K.total)))); }).filter(n => n !== null),
    ];
  }
}
function table(head: string[], rows: (Node | string)[][]) {
  return el('.tbl', el('table', el('thead', el('tr', ...head.map(h => el('th', T(h))))), el('tbody', ...rows.map(r => el('tr', ...r.map(c => el('td', c)))))));
}
