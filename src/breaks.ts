// ─────────────────────────────────────────────────────────────
// Publicités. Une pause seulement quand le jeu en fait déjà une (fève
// rapportée, trophée, nouveau pique-nique), jamais avant quelques minutes
// ni en plein combat ; et des vidéos au choix, contre une récompense.
// Sans publicité disponible, rien de tout cela n'apparaît.
// ─────────────────────────────────────────────────────────────
import { version } from '../package.json';
import type { App } from './app';
import { play, setPlatformMute } from './core/audio';
import { crazy } from './core/crazy';
import { F, T, fmt } from './core/lang';
import { el, tx } from './ui/dom';

const FIRST = 240, GAP = 300; // secondes de jeu avant la première, puis entre deux
export class Breaks {
  busy = false;
  private since = 0; private any = false; private wait = 0; private ctxT = 0; private readonly veil = el('.veil', tx('Un instant…', 'b'));
  constructor(private readonly a: App) {
    this.veil.hidden = true; document.body.append(this.veil);
    crazy.onAd = s => {
      if (s === 'ask') { this.busy = true; this.veil.hidden = false; a.input.capture(false); a.player.biteHeld = false; a.build.release(); }
      else if (s === 'start') setPlatformMute(true, 'ad');
      else { setPlatformMute(false, 'ad'); this.busy = false; this.veil.hidden = true; }
    };
  }
  reset() { this.wait = 0; }
  // demande une pause dans quelques secondes, le temps de fêter l'événement
  pause(s: number) { if (crazy.on && !this.a.net && this.since > (this.any ? GAP : FIRST)) this.wait = s; }
  update(dt: number) {
    const a = this.a, g = a.game, W = g.war; if (!crazy.on || this.busy) return;
    const idle = a.menus.open || a.hud.panelOpen; if (!idle) this.since += dt;
    if (this.wait > 0 && !idle && (this.wait -= dt) <= 0) {
      // jamais pendant un combat, un vol ou la fève sur le dos : tant pis pour cette fois
      if (W.active || W.boss === 1 || a.player.ride || g.player.ko > 0 || a.net) return;
      this.since = 0; this.any = true; a.save(); void crazy.midgame();
    }
    if ((this.ctxT -= dt) > 0) return; this.ctxT = 20;
    if (!a.started) return;
    crazy.progress(g.meta.picnic || W.boss === 2 ? 100 : g.crowns * 15 + (g.crowns === 6 ? 5 : 0));
    crazy.context({ version, cake: g.crowns + 1, picnic: g.meta.picnic + 1, minutes: Math.floor(g.playTime / 600) * 10, workers: g.upg.recruit, quality: a.engine.scale.toFixed(1) });
  }
  async reward(what: 'away' | 'snack' | 'troops') {
    const { game: g, hud } = this.a; if (this.busy) return;
    if (await crazy.rewarded() !== 'done') { hud.feed(T('Pas de vidéo pour le moment, réessaie plus tard'), '#ffcf9a', 'video'); hud.win.touch(); return; }
    this.since = 0; play('fanfare', -4);
    if (what === 'away') { const w = hud.win.away; if (w) { g.money += 2 * w.v; hud.win.away = null; hud.win.close(); hud.banner(F('+{0}', fmt(3 * w.v)), T('Gains triplés, merci les filles !'), 2.6, 'coin'); } }
    else if (what === 'snack') { if (g.meta.snack(true)) { hud.win.close(); hud.banner(T('Le goûter de la reine'), T('Tous les gains ×2 pendant 10 minutes'), 2.6, 'gouter'); } }
    else { const n = g.war.rally(); hud.win.close(); hud.banner(T('Renforts !'), F('+{0} guerrières', n), 2.4, 'guard'); }
    this.a.save();
  }
}
