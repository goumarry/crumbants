// Développement seulement : essais automatiques et captures (tools/gpu.mjs).
//   ?play : entre directement en jeu · ?new : partie neuve (remplace la sauvegarde) · ?remote
import * as THREE from 'three';
import type { App } from './app';
import { isMuted, setMuted } from './core/audio';
import { settings } from './core/settings';
import { mesherIdle } from './render/cakeview';
import { tint } from './render/ants';

export function dev(app: App) {
  const q = new URLSearchParams(location.search); let shot: ((b: Blob) => void) | null = null;
  const d = {
    app, e: app.engine, g: app.game, bv: app.buildings, fx: app.fx, tint, THREE, settings, isMuted, setMuted,
    get cpu() { return app.cpu; },
    set cam(c: number[] | null) { app.cam.override = c ? { pos: new THREE.Vector3(c[0], c[1], c[2]), look: new THREE.Vector3(c[3], c[4], c[5]) } : null; },
    snap: () => new Promise<Blob>(r => { shot = r; }),
    wait: (ms: number) => new Promise(r => setTimeout(r, ms)),
    // maintient des touches pendant ms, puis donne la position
    async hold(keys: string, ms: number) { const k = keys.split(','); k.forEach(x => app.input.down.add(x)); await d.wait(ms); k.forEach(x => app.input.down.delete(x)); const p = app.game.player.pos; return [p.x, p.y, p.z].map(v => +v.toFixed(2)); },
  };
  (window as unknown as { dbg: typeof d }).dbg = d;
  app.onFrame = () => { if (shot) { const f = shot; shot = null; app.engine.renderer.domElement.toBlob(b => f(b!), 'image/jpeg', 0.9); } };
  // F9 : un million de pièces pour essayer
  window.addEventListener('keydown', e => { if (e.code !== 'F9' || app.menus.open) return; e.preventDefault(); app.game.money += 1e6; app.hud.feed('+1M (essai)', '#ffe39a', 'cart'); });
  if (q.has('play')) { app.menus.show(null); app.start(q.has('new'), 'Fourmi', 0); }
  const ready = () => mesherIdle();
  if (q.has('remote')) void import('../tools/remote').then(m => m.remote(ready));
  (window as unknown as { ready: boolean }).ready = true;
}
