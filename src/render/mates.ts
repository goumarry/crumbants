// Les amies de la coop : leur fourmi, leur couleur, leur nom au-dessus.
import * as THREE from 'three';
import { ANT_COLORS, crumbColor } from '../core/cfg';
import { TAU, clamp } from '../core/math';
import { views } from '../net/sync';
import type { GameState, Player } from '../sim/game';
import { STRIDE, tint, type AntSwarm } from './ants';

interface S { d: THREE.Vector3; q: THREE.Quaternion; gait: number; walk: number; bite: number; n: number; el: HTMLElement }
export class MatesView {
  private readonly list = new Map<Player, S>(); private readonly q = new THREE.Quaternion(); private readonly v = new THREE.Vector3();
  constructor(private readonly game: GameState, private readonly swarm: AntSwarm, private readonly layer: HTMLElement) {}
  pose(id: number) { for (const [p, s] of this.list) if (p.id === id) return { p: s.d, q: s.q }; return null; }
  update(dt: number, time: number, cam: THREE.PerspectiveCamera) {
    const g = this.game, cap = g.stats().cap;
    for (const [p, s] of this.list) if (!g.mates.includes(p)) { s.el.remove(); this.list.delete(p); }
    for (const p of g.mates) {
      let s = this.list.get(p); const v = views.get(p);
      if (!s) { const el = document.createElement('div'); el.className = 'mate'; el.style.setProperty('--c', ANT_COLORS[p.color]); this.layer.prepend(el); this.list.set(p, (s = { d: new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z), q: new THREE.Quaternion(), gait: 0, walk: 0, bite: 0, n: v?.biteN ?? 0, el })); }
      const x = s.d.x, y = s.d.y, z = s.d.z; this.v.set(p.pos.x, p.pos.y, p.pos.z);
      if (this.v.distanceTo(s.d) > 8) s.d.copy(this.v); else s.d.lerp(this.v, Math.min(1, dt * 11));
      if (v) { this.q.set(...v.q).normalize(); s.q.slerp(this.q, Math.min(1, dt * 12)); if (v.biteN !== s.n) { s.n = v.biteN; s.bite = 1; } }
      const mv = Math.hypot(s.d.x - x, s.d.y - y, s.d.z - z); s.gait += (mv / STRIDE) * TAU; s.walk += ((mv / Math.max(dt, 1e-4) > 0.4 ? 1 : 0) - s.walk) * Math.min(1, dt * 8); s.bite = Math.max(0, s.bite - dt * 5.5);
      this.swarm.add({ x: s.d.x, y: s.d.y, z: s.d.z, scale: 1, q: s.q, gait: s.gait, walk: s.walk, bite: s.bite, load: clamp(p.bag / cap, 0, 1), loadColor: tint(crumbColor(p.bagCake)), time, stun: p.ko > 0 ? 1 : Math.min(1, v?.stun ?? 0), color: tint(ANT_COLORS[p.color] ?? ANT_COLORS[0]), hat: p.hat });
      this.v.set(s.d.x, s.d.y + 1.5, s.d.z).project(cam); const on = this.v.z < 1 && Math.abs(this.v.x) < 1.1 && Math.abs(this.v.y) < 1.1;
      s.el.hidden = !on; if (on) { if (s.el.textContent !== p.name) s.el.textContent = p.name; s.el.style.transform = `translate(${((this.v.x + 1) * innerWidth) / 2}px, ${((1 - this.v.y) * innerHeight) / 2}px) translate(-50%, -100%)`; }
    }
  }
}
