// Fenêtres : boutique, prix, aide, gestion des ouvrières.
import { FX, ITEMS, ITEM_TYPES, NB_CAKES, UPG, upgCost } from '../core/cfg';
import { F, P, T, fmt, keyName, lang, moveKeys, num } from '../core/lang';
import { play } from '../core/audio';
import type { GameState } from '../sim/game';
import { button, el, icon, meter, tx, type Kid } from './dom';

export type Tab = 'shop' | 'prices' | 'help' | 'manager';
const TABS: [Tab, string, string][] = [['shop', 'Boutique', 'cart'], ['prices', 'Prix', 'tag'], ['help', 'Aide', 'help']];
const ICON: Record<string, string> = { mand: 'harvest', sac: 'bag', mach: 'lightning', pattes: 'boot', recruit: 'recruit', train: 'train', eng: 'gear', turbo: 'turbo', oil: 'oil', planComp: 'planComp', planOven: 'planOven', planDeco: 'planDeco', chefs: 'chef', pub: 'tv' };
const GROUPS: [string, string, string[]][] = [
  ['Ta fourmi', 'ant', ['mand', 'sac', 'mach', 'pattes']], ['Les ouvrières', 'recruit', ['recruit', 'train']],
  ["L'usine", 'gear', ['eng', 'turbo', 'oil', 'planComp', 'planOven', 'planDeco', 'chefs']], ['Commerce', 'tv', ['pub']],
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
  pub: l => F('Tous les prix : +{0} % → +{1} %', 25 * l, g(25 * (l + 1))),
};
const rich = (s: string) => el('p', ...s.split('§').map((x, i) => (i & 1 ? el('b', x) : x)));
const cat = (title: string, ic: string) => el('.cat', icon(ic, 32), el('span', title));

export class Windows {
  tab: Tab | null = null;
  onChange: (open: boolean) => void = () => {};
  private readonly overlay = el('.overlay'); private readonly head = el('header'); private readonly body = el('.scroll'); private sig = ''; private cake = 0;
  constructor(private readonly game: GameState, root: HTMLElement) {
    this.overlay.append(el('.panel', this.head, this.body)); this.overlay.hidden = true;
    this.overlay.addEventListener('pointerdown', e => { if (e.target === this.overlay) this.close(); });
    root.append(this.overlay);
  }
  get isOpen() { return this.tab !== null; }
  toggle(t: Tab) { if (this.tab === t) this.close(); else this.open(t); }
  open(t: Tab) {
    const was = this.isOpen, moved = this.tab !== t;
    this.tab = t; this.overlay.hidden = false; this.sig = ''; this.refresh();
    if (moved) this.body.scrollTop = 0;
    if (!was) this.onChange(true);
  }
  close() { if (!this.isOpen) return; this.tab = null; this.overlay.hidden = true; this.onChange(false); }

  refresh() {
    if (!this.tab) return;
    const G = this.game, C = G.colony;
    const sig = this.tab === 'help' ? lang() + 'help' : [lang(), this.tab, this.tab === 'manager' ? '' : fmt(G.money), Object.values(G.upg), C.alloc, C.recruitTo, this.cake, G.trophyCount, G.cakes.map(K => `${+K.unlocked}${+K.found}${+K.feveHint}${+K.enraged}${this.tab === 'manager' ? fmt(K.remaining) : ''}`), C.workers.filter(w => w.at !== w.cake).length].join();
    if (sig === this.sig) return;
    // un bouton en train d'être cliqué ne doit pas disparaître sous la souris
    if (this.sig && this.body.querySelector('.btn:active')) return;
    this.sig = sig;
    this.head.replaceChildren(...(this.tab === 'manager' ? [button('cream', tx('Gestion des ouvrières'), () => {}, 'manager', 30)] : TABS.map(([id, l, ic]) => { const b = button('cream', tx(l), () => this.open(id), ic, 28); b.classList.add('tab'); if (id === this.tab) b.classList.add('on'); return b; })), this.closeBtn());
    const top = this.body.scrollTop;
    this.body.replaceChildren(...{ shop: () => this.shop(), prices: () => this.prices(), help: () => this.help(), manager: () => this.manager() }[this.tab]());
    this.body.scrollTop = top;
  }
  private closeBtn() { const b = button('red', null, () => this.close(), 'close', 24); b.classList.add('x'); return b; }
  private redraw() { this.sig = ''; setTimeout(() => this.refresh()); }

  // ───── Boutique ─────
  private shop(): Node[] {
    const G = this.game, out: Node[] = [], n = G.trophyCount;
    for (const [t, ic, ids] of GROUPS) out.push(cat(T(t), ic), ...ids.map(id => this.upgrade(id)));
    out.push(cat(F('Trophées · {0} / 6 · +{1} % sur tous les gains', n, 10 * n), 'trophy'), el('.tro', ...G.cakes.map((K, i) => {
      const has = G.trophies[i], e = el('div', icon('trophy', 40), has ? T(K.theme.name) : F('Gâteau {0}', i + 1), el('small', has ? '+10 %' : F('{0} % mangé', Math.floor(100 * (1 - K.remaining / K.total)))));
      if (has) e.className = 'has'; return e;
    })));
    return out;
  }
  private upgrade(id: string) {
    const G = this.game, u = UPG[id], l = G.upg[id], c = G.canBuy(id), locked = c.why === 'req', max = l >= u.max;
    const text = locked ? F('Requiert : {0}', T(u.reqText!)) : max ? (u.max === 1 ? `${T(u.desc)} · ${g(T('acquis'))}` : g(T('Niveau maximum atteint'))) : EFFECT[id]?.(l) ?? T(u.desc);
    const mid = el('.grow', el('h4', T(u.name), u.max > 1 && el('small', F('niv {0}', l))), rich(text));
    if (u.max > 1) { const [m, f] = meter('.green'); f(l / u.max); mid.append(el('.row', m, `${l} / ${u.max}`)); }
    let end: HTMLElement;
    if (max) end = icon('star', 42);
    else {
      const b = button(c.ok ? 'green' : 'gold', fmt(upgCost(id, l)), () => { play(G.buy(id) ? 'buy' : 'error'); this.redraw(); }, 'coin', 26);
      b.disabled = !c.ok; end = b;
    }
    const e = el('.up', el('.tile', icon(ICON[id], 44)), mid, end); if (locked) e.classList.add('off');
    return e;
  }

  // ───── Prix ─────
  private prices(): Node[] {
    const G = this.game, KC = G.cakes[this.cake], m = G.gmult() * KC.vm;
    const pick = el('.row', el('b', T('Miettes du gâteau :')), ...G.cakes.map((K, i) => { const b = button(i === this.cake ? 'gold' : 'cream', String(i + 1), () => { this.cake = i; this.redraw(); }); b.disabled = !K.unlocked; return b; }));
    const big = el('b', F('Multiplicateur : ×{0}', num(m, 2, true))); big.style.fontSize = '2.4rem';
    return [
      pick, el('.row', icon('coin', 36), big), el('p.soft', F('Gâteau ×{0} · Pub +{1} % · trophées +{2} %', fmt(KC.vm), 25 * G.upg.pub, 10 * G.trophyCount)),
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
      table(['Touche', 'Action'], ([
        [`${moveKeys()} · ${T('flèches')}`, "se déplacer (pousse contre un mur pour l'escalader)"], [T('Espace'), 'sauter'],
        [T('Clic gauche maintenu'), 'croquer · construire (glisser pour les tapis) · démolir (glisser : en chaîne)'], [T('Clic droit + glisser'), 'orienter la caméra'],
        [k('KeyV'), 'changer de vue : proche → large (construction) → fourmi'], [k('KeyE'), 'ramasser la fève · parler à la gestionnaire'], [T('1 · 2 à 8 · 9'), 'récolter · bâtiments · démolir'],
        [k('KeyR'), 'tourner un bâtiment'], [k('KeyB', 'KeyP', 'KeyH', 'KeyG', 'KeyM'), 'boutique · prix · aide · radiographie · son'], [T('Échap'), 'fermer · pause'],
      ] as [string, string][]).map(([a, b]) => [el('b', a), T(b)])),
      cat(T('Astuces'), 'sparkle'),
      ...[
        'La gestionnaire, assise à côté du nid, répartit tes ouvrières entre les gâteaux.',
        'Une grue posée au bord du gâteau grignote le dessus : relie-la au nid par des tapis, et alimente le tout avec une roue à fourmi.',
        "Compacteur, puis four, puis décorateur : la même miette vaut jusqu'à 5 fois plus.",
        'Seule ta fourmi trouve des pépites et des amandes en croquant.', 'Chaque gâteau mangé à 100 % rapporte un trophée : +10 % sur tous les gains.',
      ].map(s => p('•  ' + T(s))),
    ];
  }

  // ───── Gestionnaire ─────
  private manager(): Node[] {
    const G = this.game, C = G.colony, route = new Array(NB_CAKES).fill(0);
    for (const w of C.workers) if (w.cake >= 0 && w.at !== w.cake) route[w.cake]++;
    const say = el('.say', icon('manager', 60), el('div', el('b', `${P(C.wanted, '{0} ouvrière', '{0} ouvrières')} · ${F('{0} au repos', C.resting)}`), el('p.soft', T(G.cakes[1].unlocked ? '« Dites-moi où envoyer tout ce petit monde. »' : '« Zzz… Un seul gâteau, rien à organiser. »'))));
    let shift = false; const by = (n: number) => (shift ? 5 * n : n);
    const act = (kind: 'gold' | 'green' | 'cream', l: Kid, f: () => void, ic?: string) => { const b = button(kind, l, () => { f(); play('jump', -10, 1.3); this.redraw(); }, ic, 22); b.addEventListener('pointerdown', e => { shift = e.shiftKey; }); return b; };
    const rows = G.cakes.map((K, k) => {
      const dot = el('.dot'); dot.style.background = K.theme.glaze;
      const rage = K.enraged && K.remaining > 0;
      const info = !K.unlocked ? T('Sous cloche') : [`×${fmt(K.vm)}`, F('{0} restantes', fmt(K.remaining)), T(K.found ? 'fève trouvée' : K.feveHint ? 'fève signalée !' : 'fève cachée'), route[k] > 0 && F('{0} en route', route[k]), rage && T('ENRAGÉES')].filter(Boolean).join(' · ');
      const row = el('.mgr', dot, el('.grow', el('h4', F('Gâteau {0} · {1}', K.n, T(K.theme.name))), el(rage ? 'p.rage' : 'p', info)));
      if (!K.unlocked) { row.classList.add('off'); row.append(icon('lock', 30)); }
      else row.append(act('cream', '−', () => C.move(k, by(-1))), el('span.n', String(C.alloc[k])), act('gold', '+', () => C.move(k, by(1))), act('cream', T('Toutes'), () => C.allTo(k)), act(C.recruitTo === k ? 'green' : 'cream', T('recrues'), () => { C.recruitTo = k; }, 'recruit'));
      return row;
    });
    return [say, ...rows, el('.row', act('green', T('Répartir équitablement'), () => C.spread()), el('span.soft', T('Maj + clic : par 5')))];
  }
}
function table(head: string[], rows: (Node | string)[][]) {
  return el('.tbl', el('table', el('thead', el('tr', ...head.map(h => el('th', T(h))))), el('tbody', ...rows.map(r => el('tr', ...r.map(c => el('td', c)))))));
}
