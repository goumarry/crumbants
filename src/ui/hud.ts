// ─────────────────────────────────────────────────────────────
// Interface de jeu : pastilles du haut, collier de fèves, encadrés,
// boutons latéraux, barre d'outils, messages, bannières, infobulles.
// Les fenêtres (boutique, prix, aide, gestionnaire) sont dans windows.ts.
// ─────────────────────────────────────────────────────────────
import { BUILDINGS, BUILD_ORDER, NB_CAKES, type BuildType } from '../core/cfg';
import { F, T, fmt, keyName, lang, num } from '../core/lang';
import { play } from '../core/audio';
import { settings } from '../core/settings';
import type { Mode, Tip } from '../player/build';
import type { GameState } from '../sim/game';
import { el, icon, iconUrl, meter, set, tip, tx } from './dom';
import { Windows } from './windows';

export type SideId = 'shop' | 'prices' | 'xray' | 'sound' | 'help';
export interface Pt { x: number; y: number }
const SIDE: [SideId, string, string, string][] = [['shop', 'cart', 'KeyB', 'Boutique'], ['prices', 'tag', 'KeyP', 'Prix'], ['xray', 'eye', 'KeyG', 'Radiographie'], ['sound', 'sound', 'KeyM', 'Son'], ['help', 'help', 'KeyH', 'Aide']];

// L'interface garde ses proportions de 1600 × 900, sans devenir illisible dans une petite fenêtre
export let uiScale = 1;
export function fitUi() {
  uiScale = Math.min(1.7, Math.max(0.62, Math.min(innerWidth / 1600, innerHeight / 900)));
  document.documentElement.style.fontSize = 10 * uiScale + 'px';
  document.getElementById('ui')!.classList.toggle('small', innerWidth / uiScale < 1250);
}

export class Hud {
  readonly root = el('.hud');
  readonly win: Windows;
  onTool: (m: Mode) => void = () => {};
  onSide: (s: SideId) => void = () => {};
  private readonly money = el('b'); private readonly income = el('span'); private readonly moneyPill: HTMLElement;
  private readonly bag = el('b'); private readonly bagBar = meter(); private readonly bagPill: HTMLElement;
  private readonly cakeName = el('b'); private readonly cakeSub = el('span'); private readonly cakeBar = meter('.gold');
  private readonly beans: HTMLImageElement[] = []; private readonly beanState: string[] = [];
  private readonly rates: HTMLElement[]; private readonly colony: HTMLElement[];
  private readonly feedBox = el('.feed'); private readonly bannerBox = el('.banner');
  private readonly hint = el('.hint.sticker'); private readonly cross = el('.cross');
  private readonly tipBox = el('.at.tip.card'); private readonly wh = el('.at.whint.card', el('span.kbd', 'E'), el('span')); private readonly find = el('.at.find', icon('feve_found', 28), el('span')); private readonly arrow = el('.at.arrow');
  private readonly fps = el('.fps');
  private readonly tools: { m: Mode; b: HTMLElement; cost: HTMLElement; coin: HTMLElement }[] = [];
  private readonly side = {} as Record<SideId, HTMLElement>;
  private slow = 0; private lastMoney = 0; private toolSig = ''; private tipSig = ''; private fpsT = 0; private frames = 0; private readonly keys: [HTMLElement, string][] = [];

  constructor(private readonly game: GameState, layer: HTMLElement) {
    const R = this.root;
    this.moneyPill = el('.pill.money', icon('coin', 60), el('div', this.money, this.income));
    this.moneyPill.lastElementChild!.addEventListener('click', () => this.win.open('prices'));
    this.bagPill = el('.pill.bag', icon('bag', 50), el('div', this.bag, this.bagBar[0]));
    R.append(el('.top', this.moneyPill, this.bagPill, el('.pill.cake', icon('cake', 50), el('div', this.cakeName, this.cakeSub, this.cakeBar[0]))));
    const neck = el('.neck'); for (let i = 0; i < NB_CAKES; i++) { const b = icon('feve_locked', 34); this.beans.push(b); neck.append(b); } R.append(neck);
    const box = (side: string, title: string, ic: string, rows: [string, string][]) => { const vals = rows.map(() => el('b')); R.append(el(`.box.card.${side}`, el('h3', icon(ic, 24), tx(title)), ...rows.map(([i, l], k) => el('.li', icon(i, 22), tx(l), vals[k])))); return vals; };
    this.rates = box('l', 'Miettes récoltées', 'crumb', [['you', 'Toi'], ['ant_worker', 'Ouvrières'], ['harv', 'Grues']]);
    this.colony = box('r', 'Colonie', 'ant', [['feve_found', 'Fèves'], ['recruit', 'Ouvrières'], ['gear', 'Bâtiments'], ['trophy', 'Trophées'], ['clock', 'Temps de jeu']]);
    const side = el('.side');
    for (const [id, ic, key, t] of SIDE) {
      const k = el('span.kbd', keyName(key)), b = tip(el<'button'>('button', icon(ic, 40), k), t);
      this.keys.push([k, key]); this.side[id] = b; side.append(b);
      b.addEventListener('click', () => { b.blur(); play('jump', -12, 1.5); this.onSide(id); });
    }
    R.append(side);
    // barre d'outils
    const tray = el('.tray'), modes: Mode[] = ['harvest', ...BUILD_ORDER, 'demolish'];
    modes.forEach((m, i) => {
      const cost = el('span'), coin = icon('coin', 14), b = el<'button'>('button.tool', icon(m, 42), el('span', coin, cost), el('span.kbd', String(i + 1)));
      coin.hidden = m === 'harvest' || m === 'demolish';
      b.addEventListener('click', () => { b.blur(); this.onTool(m); });
      tray.append(b); this.tools.push({ m, b, cost, coin });
    });
    this.arrow.innerHTML = "<svg viewBox='0 0 26 26'><path d='M13 2 L24 22 L13 17 L2 22 Z' fill='#f2a71b' stroke='#3b2414' stroke-width='2.5' stroke-linejoin='round'/></svg>";
    for (const e of [this.tipBox, this.wh, this.find, this.arrow, this.cross, this.fps]) e.hidden = true;
    R.append(tray, this.feedBox, this.bannerBox, this.hint, this.cross, this.find, this.arrow, this.wh, this.tipBox, this.fps);
    this.win = new Windows(game, R);
    layer.append(R);
    this.lastMoney = game.money;
  }
  refreshKeys() { for (const [e, k] of this.keys) set(e, keyName(k)); set(this.wh.firstElementChild as HTMLElement, keyName('KeyE')); }
  get panelOpen() { return this.win.isOpen; }

  feed(text: string, color = '#fff', ic?: string) {
    const e = el('div', ic ? el('.ic', icon(ic, 22)) : null, el('span', text)); e.style.color = color;
    this.feedBox.append(e);
    while (this.feedBox.childElementCount > 6) this.feedBox.firstElementChild!.remove();
    e.addEventListener('animationend', () => e.remove());
  }
  banner(title: string, sub: string, time = 2.8, ic = 'crown') {
    const b = this.bannerBox;
    b.replaceChildren(icon(ic, 72), el('h2.sticker', title), ...(sub ? [el('p.card', sub)] : []));
    b.classList.remove('go'); void b.offsetWidth; b.style.setProperty('--d', time + 0.9 + 's'); b.classList.add('go');
  }
  clearMessages() { this.feedBox.replaceChildren(); this.bannerBox.classList.remove('go'); }
  setHint(s: string) { set(this.hint, s); }
  setCross(on: boolean, hot: boolean) { this.cross.hidden = !on; this.cross.classList.toggle('hot', hot); }
  setSide(id: SideId, on: boolean, ic?: string) { this.side[id].classList.toggle('on', on); if (ic) this.side[id].querySelector('img')!.src = iconUrl(ic); }

  worldHint(text: string, p: Pt | null) {
    this.wh.hidden = !p || !text;
    if (!p || !text) return;
    set(this.wh.lastElementChild as HTMLElement, text);
    this.wh.style.transform = `translate(${p.x}px, ${p.y + Math.sin(performance.now() / 220) * 4}px) translate(-50%, -100%)`;
  }
  // sur la fève si elle est à l'écran, sinon au bord avec une flèche
  feveIndicator(text: string, p: Pt | null, onScreen: boolean) {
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
    const w = this.tipBox.offsetWidth, h = this.tipBox.offsetHeight;
    this.tipBox.style.transform = `translate(${x + 20 + w > innerWidth - 8 ? x - w - 16 : x + 20}px, ${y + 20 + h > innerHeight - 8 ? y - h - 16 : y + 20}px)`;
  }

  toolbar(cur: Mode) {
    const g = this.game, f = g.factory, sig = [lang(), cur, fmt(g.money), f.version, g.upg.eng, g.upg.planComp, g.upg.planOven, g.upg.planDeco].join();
    if (sig === this.toolSig) return;
    this.toolSig = sig;
    for (const { m, b, cost, coin } of this.tools) {
      const build = m !== 'harvest' && m !== 'demolish', t = m as BuildType, locked = build && !f.unlocked(t);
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
    set(this.money, fmt(g.money));
    if (g.money > this.lastMoney + 0.5 && !this.moneyPill.classList.contains('pop')) { this.moneyPill.classList.add('pop'); setTimeout(() => this.moneyPill.classList.remove('pop'), 260); }
    this.lastMoney = g.money;
    set(this.bag, `${fmt(p.bag)} / ${fmt(st.cap)}`); this.bagBar[1](p.bag / st.cap); this.bagPill.classList.toggle('full', p.bag >= st.cap);
    if ((this.slow -= dt) > 0) return;
    this.slow = 0.25;
    set(this.income, `+${fmt(g.income())} /s`);
    const K = g.currentCake(p.pos.x, p.pos.z);
    set(this.cakeName, F('Gâteau {0} · {1}', K.n, T(K.theme.name))); set(this.cakeSub, F('{0} miettes · ×{1} par miette', fmt(K.remaining), fmt(K.vm))); this.cakeBar[1](K.remaining / K.total);
    g.cakes.forEach((C, i) => {
      const s = C.found ? 'found' : C.unlocked ? 'hunt' : 'locked';
      if (this.beanState[i] !== s) { this.beanState[i] = s; this.beans[i].src = iconUrl('feve_' + s); this.beans[i].className = 'ico ' + s; }
    });
    const r = g.crumbRate();
    [r.me, r.workers, r.cranes].forEach((v, i) => set(this.rates[i], `${fmt(v)} /s`));
    [`${g.crowns} / 6`, `${g.colony.wanted}`, `${g.factory.list.length}`, `${g.trophyCount} / 6`, `${Math.floor(g.playTime / 3600)} h ${String(Math.floor(g.playTime / 60) % 60).padStart(2, '0')}`].forEach((v, i) => set(this.colony[i], v));
    this.win.refresh();
  }
}
