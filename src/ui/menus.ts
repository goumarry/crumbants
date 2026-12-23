// Menus : écran titre (nom et couleur de la fourmi), pause, options.
import { ANT_COLORS } from '../core/cfg';
import { CODES, F, NAMES, T, fmt, keyName, lang, moveKeys, onLang, setLang } from '../core/lang';
import { applyVolumes, play } from '../core/audio';
import { saveSettings, settings } from '../core/settings';
import type { GameState } from '../sim/game';
import { button, el, icon, set, svgOf, tx } from './dom';

export type Screen = 'title' | 'pause' | 'options' | null;
export class Menus {
  screen: Screen = null;
  onStart: (fresh: boolean, name: string, color: number) => void = () => {};
  onPause: (on: boolean) => void = () => {};
  onTitle: () => void = () => {};
  onQuality: () => void = () => {};
  private from: Screen = null; private color = 0;
  private readonly name = el<'input'>('input'); private readonly box = el('.menu'); private fps!: HTMLInputElement;
  constructor(private readonly game: GameState, private readonly layer: HTMLElement, public hasSave: boolean) {
    this.name.type = 'text'; this.name.maxLength = 18; this.name.spellcheck = false; this.name.autocomplete = 'off';
    layer.append(this.box); this.box.hidden = true;
    onLang(() => { if (this.screen) this.show(this.screen); });
    document.addEventListener('fullscreenchange', () => { if (this.screen === 'options') this.show('options'); });
  }
  get open() { return this.screen !== null; }
  show(s: Screen) {
    const same = s === this.screen;
    this.screen = s; this.box.hidden = !s; this.layer.classList.toggle('title', s === 'title' || (s === 'options' && this.from === 'title'));
    this.box.className = 'menu' + (s === 'title' ? '' : ' dim');
    if (s === 'title') this.title(same); else if (s === 'pause') this.pause(); else if (s === 'options') this.options();
  }
  escape() {
    if (this.screen === 'title') return;
    if (this.screen === 'options') this.back();
    else if (this.screen === 'pause') { this.show(null); this.onPause(false); }
    else { this.show('pause'); this.onPause(true); }
  }

  private title(keep: boolean) {
    const p = this.game.player;
    if (!keep) { this.name.value = p.name === 'Fourmi' ? T('Fourmi') : p.name; this.color = p.color; }
    this.name.placeholder = T('Son nom');
    const cols = el('.cols'), svg = svgOf('ant');
    const paint = () => cols.childNodes.forEach((b, i) => (b as HTMLElement).classList.toggle('on', i === this.color));
    ANT_COLORS.forEach((c, i) => {
      const img = icon('ant', 34); img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replaceAll('#c0392b', c));
      const b = el<'button'>('button', img); b.type = 'button'; b.addEventListener('click', () => { b.blur(); this.color = i; paint(); play('jump', -10, 1.4); }); cols.append(b);
    });
    paint();
    const start = (fresh: boolean) => { const n = this.name.value.trim(); this.name.blur(); this.show(null); play('buy'); this.onStart(fresh, n && n !== T('Fourmi') ? n : 'Fourmi', this.color); };
    const card = el('.card', tx('Ta fourmi', 'b'), this.name, cols);
    if (this.hasSave) {
      const G = this.game, chip = (i: string, s: string) => el('span', icon(i, 26), s), go = button('green', tx('Continuer'), () => start(false)); go.classList.add('big');
      const label = tx('Nouvelle partie'), nb = button('gold', label, () => { if (nb.classList.contains('red')) start(true); else { nb.className = 'btn red mid'; label.dataset.t = 'Sûr ? La partie sera effacée'; label.textContent = T(label.dataset.t); } }); nb.classList.add('mid');
      card.append(el('.chips', chip('coin', fmt(G.money)), chip('crown', `${G.crowns} / 6`), chip('clock', F('{0} min', Math.floor(G.playTime / 60)))), go, nb);
    } else { const go = button('green', tx('Jouer'), () => start(true)); go.classList.add('big'); card.append(go); }
    card.append(button('cream', tx('Options'), () => { this.from = 'title'; this.show('options'); }, 'gear', 30));
    this.box.replaceChildren(el('h1.logo.sticker', icon('crown', 84), 'Crumbants'), tx('Un gâteau géant. Des millions de miettes. Une seule fève.', 'p.pitch.sticker'), card,
      el('p.tiny.sticker', F('{0} pour marcher · clic gauche pour croquer · {1} boutique · {2} aide', moveKeys(), keyName('KeyB'), keyName('KeyH'))));
  }
  refreshKeys() { const t = this.box.querySelector<HTMLElement>('.tiny'); if (t) set(t, F('{0} pour marcher · clic gauche pour croquer · {1} boutique · {2} aide', moveKeys(), keyName('KeyB'), keyName('KeyH'))); }

  private pause() {
    const r = button('green', tx('Reprendre'), () => this.escape()); r.classList.add('big');
    this.box.replaceChildren(tx('Pause', 'h2.sticker'), el('.card', r, button('cream', tx('Options'), () => { this.from = 'pause'; this.show('options'); }, 'gear', 30), button('gold', tx("Sauvegarder et revenir à l'écran titre"), () => this.onTitle())));
  }
  private back() { saveSettings(); this.show(this.from ?? 'pause'); }
  private options() {
    const slider = (label: string, ic: string, v: number, f: (v: number) => void) => {
      const s = el<'input'>('input'); s.type = 'range'; s.min = '0'; s.max = '1'; s.step = '0.01'; s.value = String(v); s.ariaLabel = T(label);
      const paint = () => s.style.setProperty('--v', +s.value * 100 + '%'); paint();
      s.addEventListener('input', () => { paint(); f(+s.value); applyVolumes(); });
      return el('.opt', icon(ic, 32), tx(label), s);
    };
    const choice = (label: string, ic: string, names: string[], cur: number, f: (i: number) => void) => el('.opt', icon(ic, 32), tx(label), ...names.map((n, i) => button(i === cur ? 'gold' : 'cream', n, () => { f(i); saveSettings(); this.show('options'); })));
    const toggle = (label: string, ic: string, v: boolean, f: (on: boolean) => void) => { const c = el<'input'>('input.sw'); c.type = 'checkbox'; c.checked = v; c.ariaLabel = T(label); c.addEventListener('change', () => { c.blur(); f(c.checked); }); const e = el('.opt', icon(ic, 32), tx(label), c); (e.children[1] as HTMLElement).style.width = 'auto'; return [e, c] as const; };
    const full = toggle('Plein écran', 'eye', !!document.fullscreenElement, on => { if (on) void document.documentElement.requestFullscreen?.().catch(() => { full[1].checked = false; }); else if (document.fullscreenElement) void document.exitFullscreen(); });
    const fps = toggle('Afficher les FPS (F3)', 'chart', settings.showFps, on => { settings.showFps = on; saveSettings(); }); this.fps = fps[1];
    const back = button('green', tx('Retour'), () => this.back()); back.classList.add('mid');
    this.box.replaceChildren(tx('Options', 'h2.sticker'), el('.card.wide',
      slider('Volume général', 'sound', settings.master, v => { settings.master = v; }), slider('Musique', 'sparkle', settings.music, v => { settings.music = v; }),
      slider('Effets sonores', 'crumb', settings.effects, v => { settings.effects = v; }), slider('Sensibilité souris', 'eye', settings.sensitivity / 2, v => { settings.sensitivity = Math.max(0.1, v * 2); }),
      choice('Qualité', 'star', ['Rapide', 'Belle', 'Sublime'].map(T), settings.quality, i => { settings.auto = false; if (settings.quality !== i) { settings.quality = i; this.onQuality(); } }),
      choice('Langue', 'help', NAMES, CODES.indexOf(lang()), i => { settings.lang = CODES[i]; setLang(CODES[i]); }),
      ...(document.fullscreenEnabled ? [full[0]] : []), fps[0], back));
  }
  syncFps() { if (this.screen === 'options') this.fps.checked = settings.showFps; }
}
