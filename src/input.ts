// ─────────────────────────────────────────────────────────────
// Clavier (touches PHYSIQUES : ZQSD sur AZERTY = WASD sur QWERTY),
// souris (pointeur capturé en vue fourmi) et manette.
// ─────────────────────────────────────────────────────────────
import { learnKey } from './core/lang';

export type Action = 'shop' | 'help' | 'view' | 'interact' | 'mute' | 'cancel' | 'xray' | 'prices' | 'fps' | 'rotate' | 'goals' | 'cakes' | 'royal' | 'coop' | `tool${number}` | 'bite' | 'release';
const KEYS: Record<string, Action> = { KeyB: 'shop', KeyH: 'help', KeyV: 'view', KeyE: 'interact', Escape: 'cancel', KeyG: 'xray', KeyP: 'prices', F3: 'fps', KeyR: 'rotate' };
for (let n = 1; n <= 9; n++) KEYS['Digit' + n] = KEYS['Numpad' + n] = `tool${n}`;
KEYS.Digit0 = KEYS.Numpad0 = 'tool10'; Object.assign(KEYS, { KeyO: 'goals', KeyT: 'cakes', KeyJ: 'royal', KeyC: 'coop' });
// boutons de manette (disposition standard)
const PAD: Record<number, Action> = { 2: 'interact', 3: 'shop', 4: 'xray', 8: 'help', 9: 'cancel', 11: 'view' };

export class Input {
  readonly down = new Set<string>();
  mx = innerWidth / 2; my = innerHeight / 2;
  // déplacement demandé (x : droite, y : avant), rotation de caméra au clavier/stick, saut
  moveX = 0; moveY = 0; camX = 0; camY = 0; jump = false;
  padBite = false; padAim = 0; pad = false;
  right = false;
  touch = false; stickX = 0; stickY = 0; touchJump = false; // écran tactile (ui/touch.ts)
  onAction: (a: Action) => void = () => {};
  onLook: (dx: number, dy: number, captured: boolean) => void = () => {};
  onGesture: () => void = () => {};             // premier geste : le son peut démarrer
  onKeysLearnt: () => void = () => {};
  private padPrev: boolean[] = [];
  private lostAt = 0; captured = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', e => {
      this.onGesture();
      if (learnKey(e)) this.onKeysLearnt();
      const typing = e.target instanceof HTMLInputElement && e.target.type === 'text';
      if (typing) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3', 'Tab'].includes(e.code) && !(e.target instanceof HTMLElement && e.target.closest('.panel, .menu') && e.code !== 'F3')) e.preventDefault();
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      this.down.add(e.code);
      const a = e.key.toLowerCase() === 'm' ? 'mute' : KEYS[e.code]; // M : la lettre, pas la place (AZERTY)
      if (a) this.onAction(a);
    });
    window.addEventListener('keyup', e => this.down.delete(e.code));
    const clear = () => { this.down.clear(); this.right = false; this.onAction('release'); };
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
    window.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { (document.activeElement as HTMLElement | null)?.blur?.(); return; } // géré par ui/touch.ts
      this.onGesture(); this.move(e);
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (e.button === 2 || e.button === 1) { this.right = true; e.preventDefault(); }
      else if (e.button === 0) this.onAction('bite');
    });
    window.addEventListener('pointerdown', () => this.onGesture(), true);
    window.addEventListener('pointerup', e => { if (e.pointerType === 'touch') return; if (e.button === 0) this.onAction('release'); else this.right = false; });
    window.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      this.move(e);
      if (this.captured) this.onLook(e.movementX, e.movementY, true);
      else if (this.right) this.onLook(e.movementX, e.movementY, false);
    });
    document.addEventListener('pointerlockchange', () => {
      const on = document.pointerLockElement === canvas;
      if (this.captured && !on) this.lostAt = performance.now();
      this.captured = on;
    });
  }
  overUi = false;
  private move(e: PointerEvent) { this.mx = e.clientX; this.my = e.clientY; this.overUi = e.target !== this.canvas; }
  capture(on: boolean) {
    if (on && this.touch) return;
    if (on && !this.captured) { try { const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* refusé par le navigateur */ } }
    else if (!on && this.captured) document.exitPointerLock();
  }
  // Échap libère d'abord le pointeur (géré par le navigateur) : cette frappe-là ne doit pas ouvrir le menu
  get justReleased() { return performance.now() - this.lostAt < 250; }

  poll(dt: number) {
    const D = this.down, k = (...c: string[]) => (c.some(x => D.has(x)) ? 1 : 0);
    this.moveX = k('KeyD') - k('KeyA'); this.moveY = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
    this.camX = k('ArrowLeft') - k('ArrowRight'); this.camY = 0; this.jump = !!k('Space') || this.touchJump;
    if (this.stickX || this.stickY) { this.moveX = this.stickX; this.moveY = this.stickY; }
    this.padAim = Math.max(0, this.padAim - dt);
    const g = navigator.getGamepads?.().find(p => p && p.mapping === 'standard' && p.connected);
    this.pad = !!g;
    if (!g) { this.padBite = false; return; }
    const ax = (i: number) => (Math.abs(g.axes[i] ?? 0) > 0.2 ? g.axes[i] : 0);
    if (ax(0) || ax(1)) { this.moveX = ax(0); this.moveY = -ax(1); }
    this.camX -= ax(2) * 1.2; this.camY = ax(3);
    const btn = (i: number) => g.buttons[i]?.pressed || (g.buttons[i]?.value ?? 0) > 0.4;
    if (btn(0)) this.jump = true;
    this.padBite = btn(7) || btn(5);
    if (this.padBite) this.padAim = 0.3;
    for (const i in PAD) { const on = btn(+i); if (on && !this.padPrev[i]) { this.onGesture(); this.onAction(PAD[i]); } this.padPrev[i] = on; }
  }
}
