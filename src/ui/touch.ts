// ─────────────────────────────────────────────────────────────
// Téléphone et tablette. Pouce gauche : joystick flottant, là où le
// doigt se pose. Pouce droit : la caméra partout, et trois boutons.
// On peut garder « Croquer » enfoncé et glisser pour tourner la vue.
// Deux doigts : tourner et zoomer. En construction, un doigt place.
// ─────────────────────────────────────────────────────────────
import { T, onLang } from '../core/lang';
import { crazy } from '../core/crazy';
import { settings } from '../core/settings';
import type { Input } from '../input';
import type { Mode } from '../player/build';
import { el, icon, tx } from './dom';

export interface TouchHooks {
  playing(): boolean; mode(): Mode; fp(): boolean;
  look(dx: number, dy: number): void; zoom(k: number): void;
  bite(on: boolean): void; tap(x: number, y: number): void; act(a: 'interact' | 'view' | 'rotate' | 'cancel'): void;
  buildStart(x: number, y: number): void; buildMove(x: number, y: number): void; buildEnd(): void; buildOk(): void; stopBuild(): void;
}
interface Finger { x: number; y: number; x0: number; y0: number; t: number; role: 'stick' | 'look' | 'build' | 'wait'; far: boolean }

// CrazyGames connaît l'appareil mieux que le navigateur ; ailleurs, on regarde le pointeur
export const isTouch = () => /[?&]touch\b/.test(location.search) || (crazy.device ? crazy.device !== 'desktop' : matchMedia('(pointer: coarse)').matches);
export const buzz = (ms: number | number[]) => { if (settings.haptics && document.documentElement.classList.contains('touch')) { try { navigator.vibrate?.(ms); } catch { /* non pris en charge */ } } };
const svg = (d: string, extra = '') => { const e = el('span.g'); e.innerHTML = `<svg viewBox="0 0 48 48" fill="none" stroke="#3b2414" stroke-linecap="round" stroke-linejoin="round" stroke-width="5">${d}${extra}</svg>`; return e; };
const JUMP = 'M11 27 24 13l13 14M24 14v23', ROT = 'M38 24a14 14 0 1 1-4.6-10.4M35 6v9h-9', OK = 'M9 25l10 10 20-22', NO = 'M13 13l22 22M35 13 13 35';
const path = (d: string, c: string, w = 9) => `<path d="${d}" stroke="#3b2414" stroke-width="${w}"/><path d="${d}" stroke="${c}" stroke-width="${w - 4.5}"/>`;

export class Touch {
  on = false;
  private readonly fingers = new Map<number, Finger>(); private pinch = 0;
  private readonly root = el('.touchpad'); private readonly base = el('.stick', el('i')); private readonly knob = this.base.firstElementChild as HTMLElement;
  private readonly bite = this.big('bite', icon('harvest', 74)); private readonly jump = this.big('jump', svg(path(JUMP, '#fff8ea')));
  private readonly use = this.big('use', icon('feve_found', 46)); private readonly view = this.big('view', icon('eye', 40)); private readonly tools = this.big('tools', icon('gear', 44));
  private readonly rot = this.big('rot', svg(path(ROT, '#ffc93c'))); private readonly ok = this.big('ok', svg(path(OK, '#8ff2a8', 10))); private readonly no = this.big('no', svg(path(NO, '#ff8d86', 10)));
  private readonly tip = tx('Tourne ton téléphone : on voit bien mieux le gâteau en largeur', 'p.turn.card');
  private sig = ''; private home = { x: 0, y: 0 };

  constructor(private readonly input: Input, layer: HTMLElement, private readonly hud: HTMLElement, private readonly canvas: HTMLCanvasElement, private readonly H: TouchHooks) {
    this.root.append(this.base, this.view, this.tools, this.use, this.jump, this.bite, this.rot, this.ok, this.no, this.tip); layer.append(this.root); this.root.hidden = true;
    const label = () => { for (const [b, t] of [[this.bite, 'Croquer'], [this.jump, 'Sauter'], [this.use, 'Agir'], [this.view, 'Vue'], [this.tools, 'Construire'], [this.rot, 'Tourner'], [this.ok, 'Poser'], [this.no, 'Annuler']] as const) { b.ariaLabel = T(t); b.lastElementChild!.textContent = T(t); } }; label(); onLang(label);
    canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { this.enable(); this.start(e); } });
    canvas.addEventListener('pointermove', e => { if (e.pointerType === 'touch') this.move(e); });
    for (const n of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(n, e => { if (e.pointerType === 'touch') this.end(e, n === 'pointerup'); });
    // premier contact n'importe où (menus compris) : l'interface tactile apparaît ; la souris la retire
    window.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.enable(); else if (e.pointerType === 'mouse' && this.on && !isTouch()) this.enable(false); }, true);
    for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, e => e.preventDefault());
    const off = () => this.reset(); window.addEventListener('blur', off); document.addEventListener('visibilitychange', off);
    this.hold(this.bite, on => { H.bite(on); if (on) buzz(8); }, true); this.hold(this.jump, on => { this.input.touchJump = on; if (on) buzz(6); }, true);
    this.click(this.use, () => H.act('interact')); this.click(this.view, () => H.act('view')); this.click(this.rot, () => H.act('rotate')); this.click(this.ok, () => H.buildOk()); this.click(this.no, () => H.stopBuild());
    this.click(this.tools, () => this.openTools(!this.hud.classList.contains('tools')));
    if (isTouch()) this.enable();
  }
  private big(cls: string, ic: HTMLElement) { const b = el<'button'>(`button.tb.${cls}`, ic, el('small')); b.type = 'button'; return b; }
  openTools(on: boolean) { this.hud.classList.toggle('tools', on); this.tools.classList.toggle('on', on); }

  enable(on = true) {
    if (this.on === on) return;
    this.on = on; this.input.touch = on; this.root.hidden = !on; document.documentElement.classList.toggle('touch', on);
    if (!on) this.reset(); dispatchEvent(new Event('resize'));
  }
  // bouton maintenu ; le doigt peut glisser dessus pour tourner la caméra
  private hold(b: HTMLElement, f: (on: boolean) => void, look: boolean) {
    let id = -1, x = 0, y = 0; const stop = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; b.classList.remove('down'); f(false); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (id >= 0) return; id = e.pointerId; x = e.clientX; y = e.clientY; try { b.setPointerCapture(id); } catch { /* doigt déjà levé */ } b.classList.add('down'); f(true); });
    b.addEventListener('pointermove', e => { if (e.pointerId !== id) return; if (look) this.H.look(e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; });
    b.addEventListener('pointerup', stop); b.addEventListener('pointercancel', stop); b.addEventListener('lostpointercapture', stop);
    this.offs.push(() => { if (id >= 0) { id = -1; b.classList.remove('down'); f(false); } });
  }
  private readonly offs: (() => void)[] = [];
  private click(b: HTMLElement, f: () => void) { b.addEventListener('pointerdown', () => { b.classList.add('down'); buzz(6); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => b.classList.remove('down')); b.addEventListener('click', () => { b.blur(); f(); }); }

  private rem() { return parseFloat(document.documentElement.style.fontSize) || 10; }
  private get building() { return this.H.mode() !== 'harvest'; }
  // zone du joystick : la moitié gauche ; réduite à son coin quand on construit
  private inStick(x: number, y: number) {
    if (settings.lefty) x = innerWidth - x;
    return this.building ? Math.hypot(x - (settings.lefty ? innerWidth - this.home.x : this.home.x), y - this.home.y) < 13 * this.rem() : x < innerWidth * 0.44 && y > innerHeight * 0.22;
  }
  private start(e: PointerEvent) {
    if (!this.H.playing()) return;
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* doigt déjà levé */ }
    const x = e.clientX, y = e.clientY, stick = [...this.fingers.values()].some(f => f.role === 'stick'), f: Finger = { x, y, x0: x, y0: y, t: performance.now(), role: 'look', far: false };
    if (!stick && this.inStick(x, y)) { f.role = 'stick'; const m = 8 * this.rem(); f.x0 = Math.min(innerWidth - m, Math.max(m, x)); f.y0 = Math.min(innerHeight - m, y); this.base.classList.add('on'); this.place(f.x0, f.y0); this.steer(f); }
    else if (this.building) f.role = 'wait';
    this.fingers.set(e.pointerId, f);
    // deuxième doigt du même côté : zoom, et la pose en attente est oubliée
    const two = this.free(); if (two.length === 2) { for (const q of two) { if (q.role === 'build') this.H.buildEnd(); q.role = 'look'; q.far = true; } this.pinch = Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y); }
  }
  private free() { return [...this.fingers.values()].filter(f => f.role !== 'stick'); }
  private move(e: PointerEvent) {
    const f = this.fingers.get(e.pointerId); if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
    if (Math.hypot(f.x - f.x0, f.y - f.y0) > 10) f.far = true;
    if (f.role === 'stick') { this.steer(f); return; }
    const two = this.free();
    if (two.length >= 2) { const d = Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y); if (this.pinch > 0 && d > 0) this.H.zoom(d / this.pinch); this.pinch = d; this.H.look(dx * 0.5, dy * 0.5); return; }
    if (f.role === 'wait' && f.far) { f.role = 'build'; this.H.buildStart(f.x0, f.y0); }
    if (f.role === 'build') this.H.buildMove(f.x, f.y); else if (f.role === 'look' && (f.far || Math.abs(dx) + Math.abs(dy) > 3)) this.H.look(dx, dy);
  }
  private end(e: PointerEvent, tap: boolean) {
    const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); this.pinch = 0;
    if (f.role === 'stick') { this.input.stickX = this.input.stickY = 0; this.base.classList.remove('on'); this.rest(); return; }
    if (f.role === 'wait' && tap) { this.H.buildStart(f.x, f.y); f.role = 'build'; }
    if (f.role === 'build') this.H.buildEnd(); else if (tap && !f.far && performance.now() - f.t < 320) this.H.tap(f.x, f.y);
  }
  private steer(f: Finger) {
    const R = 5.6 * this.rem(); let dx = f.x - f.x0, dy = f.y - f.y0; const l = Math.hypot(dx, dy);
    if (l > R * 1.5) { const k = (l - R * 1.5) / l; f.x0 += dx * k; f.y0 += dy * k; this.place(f.x0, f.y0); dx = f.x - f.x0; dy = f.y - f.y0; } // le socle suit un pouce qui s'éloigne
    const d = Math.hypot(dx, dy), k = Math.min(1, d / R), v = k < 0.16 ? 0 : Math.min(1, (k - 0.16) / 0.62), u = d || 1;
    this.input.stickX = (dx / u) * v; this.input.stickY = (-dy / u) * v; this.knob.style.transform = `translate(${(dx / u) * k * R}px, ${(dy / u) * k * R}px)`;
  }
  private place(x: number, y: number) { this.base.style.left = x + 'px'; this.base.style.top = y + 'px'; }
  private rest() { this.base.style.left = this.base.style.top = ''; this.knob.style.transform = ''; const r = this.base.getBoundingClientRect(); this.home = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  reset() { for (const f of this.fingers.values()) if (f.role === 'build') this.H.buildEnd(); this.fingers.clear(); this.input.stickX = this.input.stickY = 0; for (const f of this.offs) f(); this.base.classList.remove('on'); this.rest(); }
  resized() { if (this.on) { this.reset(); this.sig = ''; } }

  private turnT = 0;
  // act : action possible ici (icône), sinon ''
  update(dt: number, act: string, foe: boolean, engineer: boolean) {
    if (!this.on) return;
    const m = this.H.mode(), play = this.H.playing(), build = m !== 'harvest', s = [play, m, act, foe, engineer, innerWidth > innerHeight, settings.lefty].join(); this.turnT += play ? dt : 0;
    const turn = play && innerHeight > innerWidth && this.turnT < 6; if (this.tip.hidden === turn) this.tip.hidden = !turn;
    if (s === this.sig) return; this.sig = s; if (!play) this.reset();
    this.root.classList.toggle('off', !play); this.root.classList.toggle('foe', foe); document.documentElement.classList.toggle('lefty', settings.lefty);
    this.use.hidden = !act; if (act) (this.use.firstElementChild as HTMLImageElement).src = act;
    this.bite.hidden = this.view.hidden = build; this.rot.hidden = !build || m === 'demolish'; this.ok.hidden = !build || m === 'belt' || m === 'demolish'; this.no.hidden = !build; this.jump.hidden = build && innerHeight > innerWidth; this.tools.hidden = !engineer || (build && !this.hud.classList.contains('tools'));
    if (build) this.openTools(true);
    requestAnimationFrame(() => { if (!this.fingers.size) this.rest(); });
  }
}
// plein écran couché sur téléphone, sauf dans la page d'un portail qui s'en charge ; l'écran reste allumé
export function goFull() {
  if (!isTouch()) return;
  const w = navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<unknown> } }; void w.wakeLock?.request('screen').catch(() => {});
  if (crazy.on || window.top !== window || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => {});
}
