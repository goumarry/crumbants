// ─────────────────────────────────────────────────────────────
// Les taxis bourdons : un par station (devant le nid, et au pied de
// chaque gâteau sauf la galette, voisine du nid), posé sur sa marguerite à côté du poteau à damier.
// Il dort jusqu'à la première fève, et tant que son gâteau est sous cloche.
// En vol, il attrape la fourmi, la dépose à la station voulue, puis repart.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { BEES } from '../core/cfg';
import { TAU, lerpAngle, smoothstep, type V3 } from '../core/math';
import type { PlayerController } from '../player/player';
import { BEE_Y } from '../player/route';
import type { GameState } from '../sim/game';
import { beeModel, critterMat, wingGeo, wingMat } from './critters';
import { castShadow, gfx, markShadows, propMat } from './gfx';
import { Zzz } from './manager';
import { Builder, defMat } from './models';
import { label } from './world';

const REST = 1.17; // hauteur du bourdon posé sur sa fleur
interface Bee { g: THREE.Group; wings: THREE.Mesh[]; fur: THREE.Mesh | null; yaw: number; back: number }

export class TaxiView {
  private readonly bee: Bee; private readonly posts: Bee[]; private readonly zzz: Zzz; private away = 9; private from = 0; private flying = false; private readonly v = new THREE.Vector3(); private readonly w = new THREE.Vector3();
  constructor(scene: THREE.Scene, private readonly game: GameState) {
    const gold = defMat('#ffbe1f', { rough: 0.5 }), dark = defMat('#2a1a10', { rough: 0.8 }), sign = defMat('#ffd84a', { rough: 0.3 }), M = beeModel(), wg = wingGeo(1.25, 0.34), wm = wingMat();
    const make = (): Bee => {
      const g = new THREE.Group(), wings: THREE.Mesh[] = [], fur = M.fur && new THREE.Mesh(M.fur, critterMat()); g.add(new THREE.Mesh(M.body, critterMat())); if (fur) g.add(fur);
      for (const s of [-1, 1]) for (const k of [0, 1]) { const w = new THREE.Mesh(wg, wm); w.position.set(s * 0.24, 0.44, 0.26 - 0.26 * k); w.scale.setScalar(k ? 0.75 : 1.1); w.renderOrder = 6; w.userData = { s, k }; g.add(w); wings.push(w); }
      scene.add(g); return { g, wings, fur, yaw: 0, back: 1 };
    };
    this.bee = make(); this.bee.g.visible = false;
    // la station : une marguerite pour se poser, et le poteau à damier
    const p = new Builder(), Q = gfx.quality, petal = defMat('#fff8ea', { kind: 10, scale: 0.5, rough: 0.7 }), heart = defMat('#f2b01e', { kind: 9, scale: 0.12, rough: 0.8, bump: 1.2 }), wood = defMat('#a87b48', { kind: 1, scale: 0.35, rough: 0.8 });
    const pg = new THREE.SphereGeometry(1, [10, 14, 18][Q], [6, 8, 8][Q]);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, q = i & 1; p.at(pg, petal, Math.sin(a) * 1.18, 0.05 + 0.03 * q, Math.cos(a) * 1.18, 0.06, a, 0, 0.24, 0.045, 0.62); }
    p.at(new THREE.SphereGeometry(0.82, [18, 26, 34][Q], 8, 0, TAU, 0, Math.PI / 2), heart, 0, 0.02, 0, 0, 0, 0, 1, 0.2, 1);
    const X = 1.55, Z = -0.75; p.at(new THREE.CylinderGeometry(0.07, 0.09, 2.7, 10), wood, X, 1.3, Z); p.at(new THREE.SphereGeometry(0.13, 14, 10), gold, X, 2.72, Z); p.at(new THREE.BoxGeometry(1.5, 0.86, 0.1), dark, X, 2.12, Z + 0.1);
    for (let i = 0; i < 10; i++) for (const r of [0, 1]) for (const f of [-1, 1]) if ((i + r) & 1) p.at(new THREE.BoxGeometry(0.14, 0.1, 0.02), sign, X - 0.63 + i * 0.14, 1.77 + r * 0.1, Z + 0.1 + f * 0.055);
    const post = p.build(), txt = label(256, 96, () => 'TAXI', { bg: '#ffd02e', color: '#2a1a10', size: 78 }), tg = new THREE.PlaneGeometry(1.4, 0.52);
    this.posts = BEES.map(s => {
      const r = new THREE.Group(), m = new THREE.Mesh(post, propMat()); r.position.set(s.x, 0, s.z); r.rotation.y = s.yaw; r.add(m); castShadow(m); scene.add(r);
      for (const f of [1, -1]) { const t = new THREE.Mesh(tg, txt); t.position.set(X, 2.25, Z + 0.1 + f * 0.056); if (f < 0) t.rotation.y = Math.PI; r.add(t); }
      const o = make(); o.yaw = s.yaw; o.g.position.set(s.x, REST, s.z); castShadow(o.g.children[0] as THREE.Mesh); return o;
    });
    this.zzz = new Zzz(scene);
  }
  // réveillé : première fève trouvée, et son gâteau n'est plus sous cloche
  awake(i: number) { return this.game.cakes[1].unlocked && this.game.cakes[i].unlocked; }
  update(dt: number, time: number, p: PlayerController, me: V3) {
    const near = (x: number, z: number) => { let b = 0; BEES.forEach((s, i) => { if (Math.hypot(s.x - x, s.z - z) < Math.hypot(BEES[b].x - x, BEES[b].z - z)) b = i; }); return b; };
    const r = p.ride, g = this.bee.g; if (r && !this.flying) this.from = near(p.disp.x, p.disp.z); this.flying = !!r;
    this.away = r ? 0 : this.away + dt; g.visible = !!r || this.away < 2.2;
    if (r) {
      // il quitte sa fleur, se place au-dessus de la fourmi, et l'emporte
      const s = BEES[this.from], k = smoothstep(0, 0.7, r.t); this.v.set(p.disp.x, p.disp.y + BEE_Y + 0.08 * Math.sin(time * 9), p.disp.z); this.w.set(s.x, REST + 1.2 * Math.sin(k * Math.PI), s.z);
      g.position.copy(this.w).lerp(this.v, k); g.rotation.set(0.12 * Math.cos(Math.PI * Math.min(1, r.t / r.dur)), lerpAngle(this.posts[this.from].yaw, p.yaw, k), 0.08 * Math.sin(time * 4), 'YXZ');
    } else if (g.visible) { const k = this.away; g.position.addScaledVector(this.v.set(Math.sin(g.rotation.y + 1.2 * k), 0.9 + k, Math.cos(g.rotation.y + 1.2 * k)), dt * (3 + 9 * k)); g.rotation.y += dt * 1.1; g.rotation.x = -0.35; }
    if (g.visible) this.flap(this.bee, 0.3 + 0.8 * Math.sin(time * 85), 0);
    let nap: V3 | null = null, best = 45;
    this.posts.forEach((o, i) => {
      const s = BEES[i], d = Math.hypot(s.x - me.x, s.z - me.z), up = this.awake(i), out = g.visible && this.from === i;
      if (o.g.visible === out) { o.g.visible = !out; markShadows(); }
      if (o.fur) o.fur.visible = d < 32;
      if (out) { o.back = 0; return; } if (d > 90) return;
      o.back = Math.min(1, o.back + dt * 2.5);
      // éveillé, il suit la fourmi du regard et agite les ailes quand elle approche
      const buzz = up && d < 7 ? Math.max(0, Math.sin(time * 1.7 + i)) : 0; o.yaw = lerpAngle(o.yaw, up && d < 9 ? Math.atan2(me.x - s.x, me.z - s.z) : s.yaw, Math.min(1, dt * 3));
      o.g.position.y = REST + 0.02 * Math.sin(time * (up ? 2.6 : 1.1)) + 0.12 * buzz + 3 * (1 - o.back) ** 2; o.g.rotation.set(up ? -0.05 : 0.1 + 0.02 * Math.sin(time * 1.1), o.yaw, 0, 'YXZ'); o.g.scale.setScalar(0.4 + 0.6 * o.back);
      this.flap(o, buzz > 0.05 || o.back < 1 ? 0.3 + 0.8 * Math.sin(time * 85) : 0.12 + 0.03 * Math.sin(time * 2 + i), buzz > 0.05 ? 0 : 0.75);
      if (!up && d < best) { best = d; nap = { x: s.x + Math.sin(o.yaw) * 0.8, y: REST + 0.2, z: s.z + Math.cos(o.yaw) * 0.8 }; }
    });
    this.zzz.update(nap, time);
  }
  // fold : ailes repliées vers l'arrière
  private flap(o: Bee, a: number, fold: number) { for (const w of o.wings) { const { s, k } = w.userData as { s: number; k: number }; w.rotation.set(0, s * (1.05 + 0.5 * k - fold), s * a); } }
}
