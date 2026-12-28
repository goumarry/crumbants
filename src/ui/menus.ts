// Menus : écran titre (nom et couleur de la fourmi), pause, options.
import { ANT_COLORS } from '../core/cfg';
import { CODES, F, NAMES, T, fmt, keyName, lang, moveKeys, onLang, setLang } from '../core/lang';
import { applyVolumes, isMuted, play, setMuted } from '../core/audio';
import { crazy } from '../core/crazy';
import { saveSettings, settings } from '../core/settings';
import type { GameState } from '../sim/game';
import type { Session } from '../net/link';
import { button, el, icon, set, svgOf, tx } from './dom';
import { buzz, isTouch } from './touch';

export type Screen = 'title' | 'pause' | 'options' | 'coop' | 'ending' | null;
const MSG: Record<string, string> = { network: 'Impossible de joindre le service de mise en relation. Vérifie ta connexion.', notfound: 'Aucune partie avec ce code. Vérifie-le avec ton hôte.', full: 'Cette colonie est complète (4 fourmis maximum).', version: 'Vos jeux n’ont pas la même version : rechargez la page tous les deux.' };
export class Menus {
  screen: Screen = null;
  onStart: (fresh: boolean, name: string, color: number) => void = () => {};
  onPause: (on: boolean) => void = () => {};
  onTitle: () => void = () => {};
  onQuality: () => void = () => {};
  onHost: () => Promise<void> = async () => {}; onJoin: (code: string, name: string, color: number) => Promise<void> = async () => {}; onLeave: () => void = () => {}; net: () => Session | null = () => null;
  onHelp: () => void = () => {}; private leave: () => void = () => {};
  onEnding: (royal: boolean) => void = () => {};
  notice = ''; private busy = false; private code = new URLSearchParams(location.search).get('salon') ?? '';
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
    this.screen = s; this.box.hidden = !s; this.layer.classList.toggle('title', s === 'title' || ((s === 'options' || s === 'coop') && this.from === 'title'));
    this.box.className = 'menu' + (s === 'title' ? '' : ' dim');
    if (s === 'title') this.title(same); else if (s === 'pause') this.pause(); else if (s === 'options') this.options(); else if (s === 'coop') this.coop(); else if (s === 'ending') this.ending();
  }
  escape() {
    if (this.screen === 'title') return;
    if (this.screen === 'ending') { this.onEnding(false); return; }
    if (this.box.querySelector('.load')) return;
    if (this.screen === 'coop') { this.leaveScreen(); return; }
    if (this.screen === 'options') this.back();
    else if (this.screen === 'pause') { this.leave(); this.show(null); this.onPause(false); }
    else { this.show('pause'); this.onPause(true); }
  }

  // on attend une réponse du réseau
  wait(text: string) { this.show('pause'); this.box.replaceChildren(tx('À plusieurs', 'h2.sticker'), el('.card', el('p.para', text), el('.meter.gold.load', el('i')))); }
  private who() { const n = this.name.value.trim(); return n && n !== T('Fourmi') ? n : 'Fourmi'; }
  // nom et couleur de la fourmi
  private antCard(name: string, color: number): Node[] {
    this.name.value = name === 'Fourmi' ? T('Fourmi') : name; this.color = color; this.name.placeholder = T('Son nom');
    const cols = el('.cols'), svg = svgOf('ant'), paint = () => cols.childNodes.forEach((b, i) => (b as HTMLElement).classList.toggle('on', i === this.color));
    ANT_COLORS.forEach((c, i) => {
      const img = icon('ant', 34); img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replaceAll('#c0392b', c));
      const b = el<'button'>('button', img); b.type = 'button'; b.addEventListener('click', () => { b.blur(); this.color = i; paint(); play('click', -5, 1.2); }); cols.append(b);
    });
    paint();
    return [tx('Ta fourmi', 'b'), this.name, cols];
  }
  private title(keep: boolean) {
    const p = this.game.player;
    const me = this.antCard(keep ? this.name.value : p.name, keep ? this.color : p.color);
    const start = (fresh: boolean) => { const n = this.name.value.trim(); this.name.blur(); this.show(null); play('buy'); this.onStart(fresh, n && n !== T('Fourmi') ? n : 'Fourmi', this.color); };
    const card = el('.card', ...me);
    if (this.hasSave) {
      const G = this.game, chip = (i: string, s: string) => el('span', icon(i, 26), s), go = button('green', tx('Continuer'), () => start(false)); go.classList.add('big');
      const label = tx('Nouvelle partie'), nb = button('gold', label, () => { if (nb.classList.contains('red')) start(true); else { nb.className = 'btn red mid'; label.dataset.t = 'Sûr ? La partie sera effacée'; label.textContent = T(label.dataset.t); } }); nb.classList.add('mid');
      card.append(el('.chips', chip('coin', fmt(G.money)), chip('crown', `${G.crowns} / 6`), chip('clock', F('{0} min', Math.floor(G.playTime / 60)))), go, nb);
    } else { const go = button('green', tx('Jouer'), () => start(true)); go.classList.add('big'); card.append(go); }
    const who = () => this.who();
    card.append(el('.duo', ...(crazy.offline ? [] : [button('cream', tx('Jouer à plusieurs'), () => { p.name = who(); p.color = this.color; this.openCoop('title'); }, 'coop', 32)]), button('cream', tx('Options'), () => { this.from = 'title'; this.show('options'); }, 'gear', 30)));
    if (this.notice) { card.prepend(el('.notice', icon('warn', 28), el('span', this.notice))); this.notice = ''; }
    this.box.replaceChildren(el('h1.logo.sticker', icon('crown', 84), 'Crumbants'), tx('Un gâteau géant. Des millions de miettes. Une seule fève.', 'p.pitch.sticker'), card,
      el('p.tiny.sticker', isTouch() ? T('Pouce gauche pour marcher · bouton Croquer pour manger · glisse à droite pour regarder') : F('{0} pour marcher · clic gauche pour croquer · {1} boutique · {2} aide', moveKeys(), keyName('KeyB'), keyName('KeyH'))));
  }
  refreshKeys() { const t = this.box.querySelector<HTMLElement>('.tiny'); if (t && !isTouch()) set(t, F('{0} pour marcher · clic gauche pour croquer · {1} boutique · {2} aide', moveKeys(), keyName('KeyB'), keyName('KeyH'))); }

  private pause() {
    const r = button('green', tx('Reprendre'), () => this.escape()); r.classList.add('big');
    const p = this.game.player, me = this.antCard(p.name, p.color), keep = () => { p.name = this.who(); p.color = this.color; };
    const mute = button('cream', tx(isMuted() ? 'Son coupé' : 'Son activé'), () => { setMuted(!isMuted()); this.show('pause'); }, isMuted() ? 'mute' : 'sound', 30);
    r.addEventListener('click', keep); this.leave = keep;
    this.box.replaceChildren(tx('Pause', 'h2.sticker'), el('.card', r, el('.duo', mute, button('cream', tx('Options'), () => { keep(); this.from = 'pause'; this.show('options'); }, 'gear', 30)), el('.duo', button('cream', tx('Aide'), () => { keep(); this.show(null); this.onPause(false); this.onHelp(); }, 'help', 30), ...(crazy.offline ? [] : [button('cream', tx('À plusieurs'), () => { keep(); this.onPause(false); this.openCoop('game'); }, 'coop', 30)])), ...me, button('gold', tx("Sauvegarder et revenir à l'écran titre"), () => { keep(); this.onTitle(); })));
  }
  // ───── Coop ─────
  openCoop(from: 'title' | 'game') { this.from = from === 'title' ? 'title' : null; this.show('coop'); }
  syncCoop() { if (this.screen === 'coop') this.show('coop'); }
  private leaveScreen() { if (this.busy) return; this.show(this.from === 'title' && !this.net() ? 'title' : null); }
  private coop(err = '') {
    const s = this.net(), G = this.game, back = button('cream', tx('Retour'), () => this.leaveScreen()), note = (t: string, cls = '') => el('p.para' + cls, T(t));
    let body: Node[];
    if (s) {
      const dot = (c: number) => { const e = el('.dot'); e.style.background = ANT_COLORS[c] ?? ANT_COLORS[0]; return e; }, name = (n: string) => (n === 'Fourmi' ? T('Fourmi') : n);
      const link = crazy.inviteLink(s.code) || `${location.origin}${location.pathname}?salon=${s.code}`, copy = (label: string, text: string, ic: string) => { const b = button('gold', tx(label), () => { void navigator.clipboard?.writeText(text).then(() => { b.lastElementChild!.textContent = T('Copié !'); }, () => {}); }, ic, 26); return b; };
      body = [el('.code', el('small', T('Code de ta colonie')), el('b', s.code)), el('.duo', copy('Copier le code', s.code, 'tag'), ...(crazy.on || window.top === window ? [copy('Copier le lien', link, 'coop')] : [])),
        el('.who', ...G.players().slice().sort((a, b) => a.id - b.id).map(p => el('.mgr', dot(p.color), el('h4', name(p.name)), el('span.soft', p === G.player ? T('toi') : p.id === 0 ? T('hôte') : '')))),
        note(s.guest ? 'Tu joues dans la colonie de ton hôte. Ta propre partie t’attend, intacte.' : 'Donne ce code à tes amis (3 au maximum). Ils arrivent quand ils veulent, même en plein raid. Garde cet onglet au premier plan : c’est lui qui fait tourner la partie.'),
        button('green', tx('Retour au jeu'), () => this.show(null)), button('red', tx(s.guest ? 'Quitter cette colonie' : 'Fermer la colonie aux invités'), () => { this.onLeave(); if (this.screen === 'coop') this.show('coop'); })];
    } else {
      const inp = el<'input'>('input'); inp.type = 'text'; inp.maxLength = 8; inp.placeholder = T('Code de la colonie'); inp.value = this.code; inp.spellcheck = false; inp.autocomplete = 'off'; inp.className = 'codein'; inp.addEventListener('input', () => { this.code = inp.value; });
      const run = (f: () => Promise<void>) => { if (this.busy) return; this.busy = true; for (const b of this.box.querySelectorAll('button')) b.disabled = true; state.textContent = T('Connexion…'); state.hidden = false; f().then(() => { this.busy = false; }, e => { this.busy = false; const k = String((e as Error)?.message); this.coop(k in MSG ? k : 'network'); }); };
      const join = () => { if (!this.code.trim()) { inp.focus(); return; } run(async () => { await this.onJoin(this.code, G.player.name, G.player.color); }); };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
      const state = el('p.state.idle'); state.hidden = true; if (err) { state.hidden = false; state.className = 'state nopower'; state.textContent = T(MSG[err]); }
      const h = button('green', tx('Inviter dans ma partie'), () => run(async () => { await this.onHost(); this.from = null; this.show('coop'); }), 'crown', 30); h.classList.add('big');
      body = [note('Jusqu’à 4 fourmis dans la même colonie : mêmes gâteaux, même usine, mêmes araignées.'), h, el('.sep', el('span', T('ou'))), el('.duo', inp, button('gold', tx('Rejoindre'), join, 'coop', 28)), state,
        note('Les joueurs sont reliés directement entre eux : chacun peut donc voir l’adresse IP des autres. Un service public (PeerJS) sert à se trouver avec le code. Joue avec des gens que tu connais.', '.fine')];
    }
    this.box.replaceChildren(tx('À plusieurs', 'h2.sticker'), el('.card.wide', ...body, ...(s ? [] : [back])));
  }

  // ───── La fin ─────
  private ending() {
    const G = this.game, M = G.meta, W = G.war, t = Math.max(0, Math.round(W.fightT)), chip = (ic: string, l: string, v: string) => el('.stat', icon(ic, 34), el('b', v), el('small', T(l)));
    const royal = button('green', tx('Un nouveau pique-nique'), () => this.onEnding(true), 'picnic', 32); royal.classList.add('big');
    this.box.className = 'menu ending';
    this.box.replaceChildren(el('.medal', ...[1, 2, 3].map(i => { const e = icon('star', i === 2 ? 96 : 74); if (i > W.medal) e.classList.add('off'); return e; })), tx('Le festin est sauvé !', 'h2.sticker'),
      tx('Arachna a détalé sans demander son reste. Ce soir, toute la colonie dîne sur la nappe, et la reine a retrouvé ses six fèves.', 'p.pitch.sticker'),
      el('.card.wide', el('.stats', chip('clock', 'pour la vaincre', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`), chip('crumb', 'miettes croquées', fmt(G.crumbsEaten)), chip('spider', 'araignées battues', fmt(M.counts.kills)), chip('gear', 'bâtiments', String(G.factory.list.length)), chip('trophy', 'gâteaux finis', `${G.trophyCount} / 6`), chip('coin', 'pièces gagnées', fmt(G.earned))),
        el('p.para', T('Et maintenant ? Étale une nouvelle nappe : gâteaux entiers, gains ×2,5, une humeur différente à chaque fois et une Arachna vexée. Ou reste ici finir les miettes.')), royal, button('cream', tx('Rester encore un peu'), () => this.onEnding(false))));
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
      slider('Effets sonores', 'crumb', settings.effects, v => { settings.effects = v; }), slider(isTouch() ? 'Sensibilité caméra' : 'Sensibilité souris', 'eye', settings.sensitivity / 2, v => { settings.sensitivity = Math.max(0.1, v * 2); }),
      choice('Qualité', 'star', ['Rapide', 'Belle', 'Sublime'].map(T), settings.quality, i => { settings.auto = false; if (settings.quality !== i) { settings.quality = i; this.onQuality(); } }),
      choice('Langue', 'help', NAMES, CODES.indexOf(lang()), i => { settings.lang = CODES[i]; setLang(CODES[i]); }),
      ...(document.fullscreenEnabled && !crazy.on ? [full[0]] : []), ...(isTouch() ? [toggle('Vibrations', 'lightning', settings.haptics, on => { settings.haptics = on; saveSettings(); buzz(20); })[0], toggle('Commandes pour gaucher', 'ant', settings.lefty, on => { settings.lefty = on; saveSettings(); })[0]] : [fps[0]]), back));
  }
  syncFps() { if (this.screen === 'options') this.fps.checked = settings.showFps; }
}
