// ─────────────────────────────────────────────────────────────
// Interface de jeu : pastilles du haut, collier de fèves, encadrés,
// boutons latéraux, barre d'outils, messages, bannières, infobulles.
// Les fenêtres (boutique, prix, aide, gestionnaire) sont dans windows.ts.
// ─────────────────────────────────────────────────────────────
import { BUILDINGS, BUILD_ORDER, NB_CAKES, type BuildType } from '../core/cfg';
import { F, P, T, fmt, keyName, lang, num } from '../core/lang';
import { play } from '../core/audio';
import { crazy } from '../core/crazy';
import { settings } from '../core/settings';
import type { Mode, Tip } from '../player/build';
import type { GameState } from '../sim/game';
import { BOOST_TIME, GOALS, MOODS, PERKS, guide } from '../sim/meta';
import { FOE } from '../sim/war';
import { bonusRows, bonusSig } from './bonus';
import { el, icon, iconUrl, meter, set, tip, tx } from './dom';
import { buzz, isTouch } from './touch';
import { Windows } from './windows';

export type SideId = 'goals' | 'royal' | 'coop' | 'shop' | 'cakes' | 'prices' | 'xray' | 'sound' | 'help' | 'menu';
export interface Pt { x: number; y: number }
type SideBtn = [SideId, string, string, string, (g: GameState) => boolean]; // un bouton n'apparaît qu'une fois utile
const SIDE: SideBtn[] = [
  ['shop', 'cart', 'KeyB', 'Boutique', g => g.earned > 0 || g.crowns > 0], ['goals', 'goal', 'KeyO', 'Objectifs', g => g.meta.goal > 1], ['cakes', 'cake', 'KeyT', 'Gâteaux', g => g.cakes[1].unlocked],
  ['royal', 'jelly', 'KeyJ', 'Gelée royale', g => g.meta.jelly > 0 || g.meta.picnic > 0 || g.crowns > 2], ['xray', 'eye', 'KeyG', 'Radiographie', g => g.upg.recruit > 0], ['coop', 'coop', 'KeyC', 'Jouer à plusieurs', g => g.earned > 100 && !crazy.offline], ['menu', 'gear', 'Escape', 'Menu', () => true],
];

// L'interface garde ses proportions de 1600 × 900, sans devenir illisible dans une petite fenêtre
export let uiScale = 1;
export function fitUi() {
  const touch = document.documentElement.classList.contains('touch');
  // au doigt, la taille se règle sur le petit côté de l'écran : des boutons d'au moins 9 mm
  // à la souris, jamais en dessous de 0,8 : le plus petit texte (1,4 rem) reste à 11 pixels dans une fenêtre de 800 × 450
  uiScale = touch ? Math.min(1.15, Math.max(0.64, Math.min(innerWidth, innerHeight) / 560)) : Math.min(1.7, Math.max(0.8, Math.min(innerWidth / 1500, innerHeight / 840)));
  document.documentElement.style.fontSize = 10 * uiScale + 'px';
  const w = innerWidth / uiScale, h = innerHeight / uiScale, c = document.documentElement.classList; document.getElementById('ui')!.classList.toggle('small', touch || w < 1250);
  c.toggle('tall', h > w); c.toggle('short', touch && h < 700 && w > h); c.toggle('narrow', touch && w < 1050); c.toggle('slim', !touch && w < 1345); c.toggle('mid-w', touch && w > h && w < 1150);
}

export class Hud {
  readonly root = el('.hud');
  readonly win: Windows;
  onTool: (m: Mode) => void = () => {};
  onSide: (s: SideId) => void = () => {}; onPause: () => void = () => {}; onUse: () => void = () => {};
  private readonly money = el('b'); private readonly income = el('span'); private readonly moneyPill: HTMLElement;
  private readonly bag = el('b'); private readonly bagBar = meter(); private readonly bagPill: HTMLElement;
  private readonly cakeName = el('b'); private readonly cakeSub = el('span'); private readonly cakeBar = meter('.gold');
  private readonly cakePill: HTMLElement; private readonly mood = el('span.moodic'); private cakeN = -1; private readonly cakeIc = el('span.slice');
  private readonly beans: HTMLImageElement[] = []; private readonly beanState: string[] = [];
  private readonly coach = el('.coach.card'); private coachSig = ''; private readonly badge = {} as Record<SideId, HTMLElement>; private shown = new Set<SideId>(); private fresh = true; private guided: HTMLElement | null = null; private readonly coins = el('.coins');
  private readonly feedBox = el('.feed'); private readonly bannerBox = el('.banner');
  private readonly hint = el('.hint.sticker'); private readonly cross = el('.cross');
  private readonly tipBox = el('.at.tip.card'); private readonly wh = el('.at.whint.card', el('span.kbd', 'E'), el('span')); private readonly find = el('.at.find', icon('feve_found', 28), el('span')); private readonly arrow = el('.at.arrow');
  private readonly fps = el('.fps');
  private readonly goalBox = el('.goal.card'); private readonly goalText = el('p'); private readonly goalBar = meter('.gold'); private readonly goalN = el('small'); private readonly goalWin = el('small.win'); private goalIc!: HTMLImageElement; private goalSig = ''; private goalHold = 0;
  private readonly toasts = el('.toasts'); private readonly pain = el('.pain');
  private readonly boss = el('.boss'); private readonly bossBar = meter('.red'); private readonly bossNote = el('small');
  private readonly raid = el('.raid', icon('spider', 28), el('span'), el('i.troop', icon('guard', 26), el('b'))); private readonly tray = el('.tray'); private shownMoney = 0; private readonly hearts = el('.hearts'); private readonly buffs = el('.buffs'); private hpSig = ''; private buffSig = ''; private moodSig = '';
  private readonly tools: { m: Mode; b: HTMLElement; cost: HTMLElement; coin: HTMLElement }[] = [];
  private readonly side = {} as Record<SideId, HTMLElement>;
  private giftTold = false; private slow = 0; private lastMoney = 0; private toolSig = ''; private tipSig = ''; private fpsT = 0; private frames = 0; private readonly keys: [HTMLElement, string][] = [];

  constructor(private readonly game: GameState, layer: HTMLElement) {
    const R = this.root;
    this.moneyPill = el('.pill.money', icon('coin', 60), el('div', this.money, this.income));
    this.moneyPill.lastElementChild!.addEventListener('click', () => this.win.open('prices'));
    this.bagPill = el('.pill.bag', icon('bag', 50), el('div', this.bag, this.bagBar[0]));
    // en haut au milieu : le gâteau du moment, son collier de fèves et l'humeur du pique-nique
    const neck = el('.neck', this.mood); for (let i = 0; i < NB_CAKES; i++) { const b = icon('feve_locked', 26); this.beans.push(b); neck.append(b); } this.mood.hidden = true;
    this.cakePill = tip(el('.pill.cake', this.cakeIc, el('div', el('.row', this.cakeName, neck), this.cakeBar[0], this.cakeSub)), 'Les six gâteaux'); this.cakePill.addEventListener('click', () => { play('click', -5); this.onSide('cakes'); });
    this.mood.addEventListener('click', e => { e.stopPropagation(); play('click', -5); this.onSide('royal'); });
    const side = el('.side');
    for (const [id, ic, key, t] of SIDE) {
      const k = el('span.kbd', key === 'Escape' ? '' : keyName(key)), n = el('i.badge'), b = tip(el<'button'>(`button.${id}`, icon(ic, id === 'shop' ? 48 : 38), k, n), t);
      if (key !== 'Escape') this.keys.push([k, key]); else k.hidden = true; n.hidden = true; this.badge[id] = n; this.side[id] = b; side.append(b); b.hidden = true;
      b.addEventListener('click', () => { b.blur(); play('click', -5); this.onSide(id); });
    }
    const more = el<'button'>('button.more', el('i', '•••')); more.ariaLabel = 'Menu'; more.addEventListener('click', () => { more.blur(); play('click', -5); side.classList.toggle('open'); }); side.append(more);
    const pause = el<'button'>('button.pause', el('i', 'II')); pause.ariaLabel = 'Pause'; pause.addEventListener('click', () => { pause.blur(); play('click', -5); this.onPause(); }); side.prepend(pause); this.side.menu.addEventListener('click', e => { e.stopImmediatePropagation(); play('click', -5); this.onPause(); }, true); for (const id in this.side) this.side[id as SideId].addEventListener('click', () => side.classList.remove('open'));
    R.append(side);
    this.wh.addEventListener('click', () => this.onUse());
    // barre d'outils
    const tray = this.tray, modes: Mode[] = ['harvest', ...BUILD_ORDER, 'demolish'];
    modes.forEach((m, i) => {
      const cost = el('span'), coin = icon('coin', 14), b = el<'button'>('button.tool', icon(m, 42), el('span', coin, cost), el('span.kbd', String((i + 1) % 10))); b.hidden = i > 0;
      coin.hidden = m === 'harvest' || m === 'demolish';
      b.addEventListener('click', () => { b.blur(); this.onTool(m); });
      tray.append(b); this.tools.push({ m, b, cost, coin });
    });
    this.arrow.innerHTML = "<svg viewBox='0 0 26 26'><path d='M13 2 L24 22 L13 17 L2 22 Z' fill='#f2a71b' stroke='#3b2414' stroke-width='2.5' stroke-linejoin='round'/></svg>";
    for (const e of [this.tipBox, this.wh, this.find, this.arrow, this.cross, this.fps]) e.hidden = true;
    this.goalIc = icon('goal', 34); this.goalBox.append(el('.tile', this.goalIc), el('.grow', tx('Objectif', 'b'), this.goalText, el('.row', this.goalBar[0], this.goalN), this.goalWin)); this.goalBox.addEventListener('click', () => { play('click', -5); this.onSide('goals'); });
    this.boss.append(icon('boss', 54), el('.grow', el('b.sticker', 'Arachna'), this.bossBar[0], this.bossNote));
    for (const e of [this.boss, this.raid, this.hearts, this.goalBox, this.tray]) e.hidden = true;
    R.append(this.pain, el('.midtop', this.cakePill, el('.status', this.boss, this.raid, this.hearts)), el('.left', el('.top', this.moneyPill, this.bagPill), this.buffs, this.goalBox), this.toasts, this.coins, this.coach); this.coach.hidden = true;
    R.append(tray, this.feedBox, this.bannerBox, this.hint, this.cross, this.find, this.arrow, this.wh, this.tipBox, this.fps);
    this.win = new Windows(game, R);
    layer.append(R);
    this.lastMoney = game.money;
  }
  refreshKeys() { for (const [e, k] of this.keys) set(e, keyName(k)); set(this.wh.firstElementChild as HTMLElement, keyName('KeyE')); }
  // les pièces d'une vente sautent dans la bourse
  pay(p: Pt | null, n: number) {
    if (!p || document.hidden) return; const r = this.moneyPill.getBoundingClientRect(), tx2 = r.left + 24 * uiScale, ty = r.top + r.height / 2;
    for (let i = 0; i < n; i++) {
      const c = icon('coin', 30), a = Math.random() * 6.3, d = (30 + 50 * Math.random()) * uiScale; this.coins.append(c);
      c.animate([{ transform: `translate(${p.x}px, ${p.y}px) translate(-50%,-50%) scale(.3)`, opacity: 0 }, { transform: `translate(${p.x + Math.cos(a) * d}px, ${p.y + Math.sin(a) * d}px) translate(-50%,-50%) scale(1.1)`, opacity: 1, offset: 0.35, easing: 'ease-in' }, { transform: `translate(${tx2}px, ${ty}px) translate(-50%,-50%) scale(.8)`, opacity: 1 }], { duration: 620 + 260 * Math.random(), delay: i * 35, easing: 'ease-out', fill: 'backwards' }).onfinish = () => { c.remove(); this.pop(); };
    }
  }
  private pop() { const c = this.moneyPill.classList; if (c.contains('pop')) return; c.add('pop'); setTimeout(() => c.remove('pop'), 260); }
  // élément montré du doigt par l'objectif en cours
  private point(e: HTMLElement | null) { if (e === this.guided) return; this.guided?.classList.remove('guide'); this.guided = e; e?.classList.add('guide'); }
  // petit guide en images, seulement pour les tout premiers pas
  setCoach(kind: '' | 'move' | 'bite' | 'sell' | 'shop', text = '', keys: string[] = []) {
    const s = [kind, text, keys.join()].join(); if (s === this.coachSig) return; this.coachSig = s; this.coach.hidden = !kind; if (!kind) return;
    const pic = kind === 'move' ? el('.keys', ...(keys.length ? keys.map(k => el('span.kbd', k)) : [el('i.stickpic')])) : kind === 'bite' ? el(isTouch() ? 'i.fingerpic' : 'i.mousepic') : icon(kind === 'sell' ? 'bag' : 'cart', 54);
    this.coach.replaceChildren(pic, el('b', text)); this.coach.className = 'coach card ' + kind; this.coach.style.animation = 'none'; void this.coach.offsetWidth; this.coach.style.animation = '';
  }
  get coached() { return !!this.coachSig && !this.coach.hidden; }
  get panelOpen() { return this.win.isOpen; }

  // kind : les messages de même sorte se remplacent au lieu de s'empiler (à défaut, les textes identiques)
  feed(text: string, color = '#fff', ic?: string, kind = text) {
    const e = el('div', ic ? el('.ic', icon(ic, 22)) : null, el('span', text)); e.style.color = color; e.dataset.k = kind;
    for (const o of [...this.feedBox.children] as HTMLElement[]) if (o.dataset.k === kind) { o.remove(); e.classList.add('again'); }
    this.feedBox.append(e);
    while (this.feedBox.childElementCount > 4) this.feedBox.firstElementChild!.remove();
    e.addEventListener('animationend', () => e.remove());
  }
  banner(title: string, sub: string, time = 2.8, ic = 'crown') {
    const b = this.bannerBox;
    b.replaceChildren(icon(ic, 72), el('h2.sticker', title), ...(sub ? [el('p.card', sub)] : []));
    b.classList.remove('go'); void b.offsetWidth; b.style.setProperty('--d', time + 0.9 + 's'); b.classList.add('go');
  }
  // petite récompense qui glisse depuis la droite
  toast(title: string, text: string, win: string, ic: string) {
    const e = el('.toast.card', el('.tile', icon(ic, 40)), el('.grow', el('small', title), el('b', text)), win ? el('.gain', win) : null);
    this.toasts.append(e); while (this.toasts.childElementCount > 4) this.toasts.firstElementChild!.remove();
    e.addEventListener('animationend', () => e.remove());
  }
  goalDone(text: string, v: number) { set(this.goalText, text); set(this.goalWin, '+' + fmt(v)); this.goalBar[1](1); set(this.goalN, T('Réussi !')); this.goalBox.hidden = false; this.goalBox.classList.remove('done'); void this.goalBox.offsetWidth; this.goalBox.classList.add('done'); this.goalHold = 2.4; this.goalSig = ''; }
  hurt() { buzz([30, 40, 60]); this.pain.classList.remove('go'); void this.pain.offsetWidth; this.pain.classList.add('go'); }
  private fight() {
    const g = this.game, W = g.war, p = g.player, q = W.queen, n = W.foes.filter(f => f.alive && f.kind !== 'boss').length, warn = !q && W.boss !== 1 && W.on && !W.active && W.next < 14;
    this.boss.hidden = !q && W.boss !== 1;
    if (q) { this.bossBar[1](q.hp / q.max); set(this.bossNote, q.state === 'tired' ? T('Essoufflée : mords-la !') : q.state === 'windup' ? T(q.next === 'slam' ? 'Elle va frapper !' : q.next === 'charge' ? 'Elle va charger !' : 'Elle va cracher !') : T('la Veuve du pique-nique')); this.boss.classList.toggle('weak', q.state === 'tired'); }
    else if (W.boss === 1) { this.bossBar[1](1); set(this.bossNote, F('Elle arrive dans {0} s', Math.max(0, Math.ceil(W.bossT)))); }
    this.raid.hidden = !warn && !n;
    const troop = this.raid.lastElementChild as HTMLElement; troop.hidden = !g.upg.guard; set(troop.lastElementChild as HTMLElement, String(g.upg.guard));
    if (warn || n) set(this.raid.children[1] as HTMLElement, warn ? F('Raid dans {0} s', Math.ceil(W.next)) : P(n, '{0} araignée', '{0} araignées'));
    this.hearts.hidden = !(p.hp < p.maxHp || p.ko > 0 || q || (n && W.foes.some(f => f.alive && Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) < 14 + FOE[f.kind].radius)));
    const s = `${p.hp}/${p.maxHp}`; if (s !== this.hpSig) { this.hpSig = s; this.hearts.replaceChildren(...Array.from({ length: p.maxHp }, (_, i) => icon(i < p.hp ? 'heart' : 'heart_empty', 30))); }
  }
  clearMessages() { this.toasts.replaceChildren(); this.feedBox.replaceChildren(); this.bannerBox.classList.remove('go'); }
  setHint(s: string) { set(this.hint, s); }
  setCross(on: boolean, hot: boolean) { this.cross.hidden = !on; this.cross.classList.toggle('hot', hot); }
  setSide(id: SideId, on: boolean) { this.side[id]?.classList.toggle('on', on); }

  private whKey = ''; private whHalf = 0;
  worldHint(text: string, p: Pt | null) {
    this.wh.hidden = !p || !text;
    if (!p || !text) return;
    set(this.wh.lastElementChild as HTMLElement, text);
    const key = text + innerWidth; if (key !== this.whKey) { this.whKey = key; this.whHalf = this.wh.offsetWidth / 2 + 8; }
    const x = Math.max(this.whHalf, Math.min(innerWidth - this.whHalf, p.x)); // jamais coupée par le bord
    this.wh.style.transform = `translate(${x}px, ${p.y + Math.sin(performance.now() / 220) * 4}px) translate(-50%, -100%)`;
  }
  // sur la fève si elle est à l'écran, sinon au bord avec une flèche
  feveIndicator(text: string, p: Pt | null, onScreen: boolean, ic = 'feve_found') {
    const im = this.find.firstElementChild as HTMLImageElement; if (im.dataset.i !== ic) { im.dataset.i = ic; im.src = iconUrl(ic); }
    this.find.hidden = !p; this.arrow.hidden = !p || onScreen;
    if (!p) return;
    set(this.find.lastElementChild as HTMLElement, text);
    const W = innerWidth, H = innerHeight, u = uiScale, c = { x: W / 2, y: H / 2 }; let { x, y } = p;
    const mx = Math.min(330 * u, W * 0.3), top = 200 * u, bot = 170 * u;
    if (!onScreen) {
      let dx = x - c.x, dy = y - c.y; if (dx * dx + dy * dy < 1) dy = 1;
      const k = Math.min((W / 2 - 110 * u) / Math.max(1, Math.abs(dx)), (H / 2 - 110 * u) / Math.max(1, Math.abs(dy))), l = Math.hypot(dx, dy);
      x = c.x + dx * k; y = c.y + dy * k; dx /= l; dy /= l;
      x = Math.min(W - mx, Math.max(mx, x)); y = Math.min(H - bot, Math.max(top, y));
      this.arrow.style.transform = `translate(${x + dx * 78 * u}px, ${y + dy * 44 * u}px) translate(-50%, -50%) rotate(${Math.atan2(dy, dx) + Math.PI / 2}rad)`;
    } else { x = Math.min(W - mx, Math.max(mx, x)); y = Math.min(H - bot, Math.max(top, y)); }
    this.find.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${1 + 0.05 * Math.sin(performance.now() / 180)})`;
  }
  setTip(t: Tip | null, x: number, y: number) {
    this.tipBox.hidden = !t;
    if (!t) return;
    const sig = JSON.stringify(t);
    if (sig !== this.tipSig) { this.tipSig = sig; this.tipBox.replaceChildren(el('.row', icon(t.icon, 28), el('b', t.title)), el('p', t.body), ...(t.state ? [el(`span.state.${t.kind}`, t.state)] : [])); }
    if (document.documentElement.classList.contains('touch')) { this.tipBox.style.transform = `translate(${innerWidth / 2}px, ${9.6 * 10 * uiScale}px) translate(-50%, 0)`; return; }
    const w = this.tipBox.offsetWidth, h = this.tipBox.offsetHeight;
    this.tipBox.style.transform = `translate(${x + 20 + w > innerWidth - 8 ? x - w - 16 : x + 20}px, ${y + 20 + h > innerHeight - 8 ? y - h - 16 : y + 20}px)`;
  }

  toolbar(cur: Mode) {
    const g = this.game, f = g.factory; this.tray.hidden = !g.upg.eng; if (!g.upg.eng) return;
    const sig = [lang(), cur, fmt(g.money), f.version, g.upg.eng, g.upg.planComp, g.upg.planOven, g.upg.planDeco, g.upg.planCream].join();
    if (sig === this.toolSig) return;
    this.toolSig = sig;
    let teased = false;
    for (const { m, b, cost, coin } of this.tools) {
      const build = m !== 'harvest' && m !== 'demolish', t = m as BuildType, locked = build && !f.unlocked(t);
      // seulement ce qui sert, plus la prochaine machine à débloquer
      b.hidden = locked && teased; if (locked) teased = true;
      b.classList.toggle('on', m === cur); b.classList.toggle('locked', locked); b.classList.toggle('poor', build && !locked && g.money < f.costOf(t));
      coin.hidden = !build || locked;
      set(cost, m === 'harvest' ? T('Croquer') : m === 'demolish' ? '50 %' : locked ? T('Verrouillé') : fmt(f.costOf(t)));
      b.title = m === 'harvest' ? T('Récolter') : m === 'demolish' ? T('Démolir (50 % remboursés)') : `${T(BUILDINGS[t].name)} · ${T(BUILDINGS[t].desc)}`;
    }
  }

  update(dt: number) {
    const g = this.game, p = g.player, st = g.stats();
    this.frames++;
    this.fps.hidden = !settings.showFps;
    if ((this.fpsT += dt) >= 0.4) {
      const v = this.frames / this.fpsT; this.frames = 0; this.fpsT = 0;
      if (settings.showFps) { set(this.fps, F('{0} FPS · {1} ms/image', v.toFixed(0), num(1000 / Math.max(1, v), 1))); this.fps.style.color = v >= 55 ? '#8ef0a6' : v >= 30 ? '#ffd36a' : '#ff8f8f'; }
    }
    // le compteur défile jusqu'à la bonne somme
    this.shownMoney += (g.money - this.shownMoney) * Math.min(1, dt * 9); if (Math.abs(g.money - this.shownMoney) < Math.max(0.6, g.money * 0.002)) this.shownMoney = g.money;
    set(this.money, fmt(this.shownMoney));
    if (g.money > this.lastMoney + Math.max(0.5, this.lastMoney * 0.02)) this.pop();
    this.lastMoney = g.money;
    set(this.bag, `${fmt(p.bag)} / ${fmt(st.cap)}`); this.bagBar[1](p.bag / st.cap); this.bagPill.classList.toggle('full', p.bag >= st.cap);
    this.fight(); this.goalHold = Math.max(0, this.goalHold - dt);
    if ((this.slow -= dt) > 0) return;
    this.slow = 0.25;
    set(this.income, `+${fmt(g.income())} /s`);
    const K = g.currentCake(p.pos.x, p.pos.z);
    set(this.cakeName, F('Gâteau {0} · {1}', K.n, T(K.theme.name))); set(this.cakeSub, F('{0} % mangé · chaque miette vaut ×{1}', Math.floor(100 * (1 - K.remaining / K.total)), fmt(K.vm))); this.cakeBar[1](1 - K.remaining / K.total);
    if (this.cakeN !== K.index) { this.cakeN = K.index; this.cakeIc.innerHTML = slice(K.theme.crust, K.theme.glaze, K.theme.fill, K.theme.accent); }
    g.cakes.forEach((C, i) => {
      const s = C.found ? 'found' : C.unlocked ? 'hunt' : 'locked';
      if (this.beanState[i] !== s) { this.beanState[i] = s; this.beans[i].src = iconUrl('feve_' + s); this.beans[i].className = 'ico ' + s; }
    });
    // objectif en cours, bonus actifs
    const M = g.meta, q = GOALS[M.goal];
    if (this.goalHold <= 0) {
      this.goalBox.hidden = !q; this.goalBox.classList.remove('done');
      if (q) { const v = Math.min(q.need, q.val(g)), sig = [lang(), M.goal, fmt(v)].join(); if (sig !== this.goalSig) { this.goalSig = sig; this.goalIc.src = iconUrl(q.icon); set(this.goalText, T(q.text)); this.goalBar[1](v / q.need); set(this.goalN, q.need > 1 ? `${fmt(Math.floor(v))} / ${fmt(q.need)}` : ''); set(this.goalWin, '+' + fmt(q.reward * M.costMul)); } }
    }
    // les bonus gardés d'un pique-nique à l'autre : un bouton dans le collier, la liste complète au survol
    const ms = bonusSig(g) + lang();
    if (ms !== this.moodSig) { this.moodSig = ms; const L = bonusRows(g, 30); this.mood.hidden = !L.length || !(M.picnic || Object.values(M.perks).some(v => v)); if (!this.mood.hidden) this.mood.replaceChildren(icon(MOODS.find(m => m.id === M.mood)?.icon ?? 'star', 24), el('small', `${T('Bonus')} · ${L.length}`), el('.bonuses.card', el('h4', T('Tes bonus actifs')), ...L)); }
    // multiplicateurs en cours, collés à la bourse qu'ils remplissent
    const bs = [Math.ceil(M.frenzy), Math.ceil(M.boost), lang()].join();
    if (bs !== this.buffSig) {
      this.buffSig = bs; const clock = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : `${Math.ceil(s)} s`), chip = (ic: string, x: string, s: number, max: number, cls = '') => { const e = el('.buff' + cls, icon(ic, 26), el('b', x), el('span', clock(s))); e.style.setProperty('--p', `${Math.min(100, (100 * s) / max)}%`); return e; };
      this.buffs.replaceChildren(...[M.frenzy > 0 && chip('ladybug', '×3', M.frenzy, 25 + 3 * g.upg.miel, '.hot'), M.boost > 0 && chip('gouter', '×2', M.boost, BOOST_TIME)].filter(x => !!x));
    }
    this.buttons();
    this.win.refresh();
  }
  // les boutons arrivent un par un, avec une pastille quand il y a quelque chose à y faire
  private buttons() {
    const g = this.game, M = g.meta;
    for (const [id, , , t, on] of SIDE) if (!this.shown.has(id) && on(g)) { this.shown.add(id); this.side[id].hidden = false; if (!this.fresh && id !== 'menu') { this.side[id].classList.add('new'); setTimeout(() => this.side[id].classList.remove('new'), 9000); this.side[id].dataset.new = T(t); play('hover', 0, 0.8); } }
    this.fresh = false;
    const can = Object.keys(g.upg).filter(k => g.canBuy(k).ok).length, put = (id: SideId, n: number) => { this.badge[id].hidden = n <= 0; set(this.badge[id], n > 9 ? '9+' : String(n)); };
    put('shop', can); put('royal', PERKS.filter(p => M.canPerk(p.id)).length); put('cakes', M.picnic || g.crowns > 0 ? g.colony.resting : 0); put('coop', g.mates.length ? g.mates.length + 1 : 0);
    // cadeau du jour : annoncé une fois par visite, passé les tout premiers pas
    const gift = M.giftReady && M.goal > 3 && !g.mirror; put('goals', gift ? 1 : 0); this.side.goals.classList.toggle('present', gift);
    if (gift && !this.giftTold && !this.panelOpen) { this.giftTold = true; play('find', -4); this.toast(T('Cadeau du jour'), T('Il t’attend dans Objectifs'), '', 'gift'); }
    const q = guide(g), [k, id] = q.split(':');
    this.win.wish = k === 'up' ? id : '';
    this.point(this.panelOpen ? null : k === 'up' && g.canBuy(id).ok ? this.side.shop : k === 'tool' && g.money >= g.factory.costOf(id as BuildType) ? this.tools.find(o => o.m === id)?.b ?? null : null);
  }
  // nouvelle partie : l'interface redevient toute simple
  restart() { this.shown.clear(); this.fresh = true; for (const [id] of SIDE) this.side[id].hidden = true; this.toolSig = ''; this.shownMoney = this.lastMoney = this.game.money; this.slow = 0; }
}
// une part du gâteau en cours, à ses couleurs
const slice = (crust: string, glaze: string, fill: string, accent: string) => `<svg viewBox="0 0 48 48"><g stroke="#3b2414" stroke-width="3" stroke-linejoin="round"><path d="M4 21v17l28 6V27z" fill="${fill}"/><path d="M32 27l12-13v18L32 44z" fill="${crust}"/><path d="M4 21C12 10 28 6 44 14L32 27z" fill="${glaze}"/><path d="M4 29.5l28 6.5" stroke-width="2.6" stroke="${accent}"/><path d="M4 21v17l28 6V27z" fill="none"/></g><circle cx="27" cy="12" r="5" fill="${accent}" stroke="#3b2414" stroke-width="2.6"/></svg>`;
