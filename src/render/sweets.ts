// ─────────────────────────────────────────────────────────────
// Friandises prises dans la pâte : on ne les voit que lorsqu'une face
// de leur bloc est à nu, à moitié sorties de la paroi, avec un petit
// éclat pour attirer l'œil. Trois modèles, trois appels de dessin au plus.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { AREA, CW, LAYERS } from '../core/cfg';
import type { V3 } from '../core/math';
import type { GameState } from '../sim/game';
import { propMat } from './gfx';
import { Builder, defMat } from './models';
import { Pool, at } from './pool';

function models() {
  const c = new Builder(), h = new Builder(), s = new Builder();
  const red = defMat('#c4001f', { kind: 11, rough: 0.42 }), sugar = defMat('#ffd9df', { rough: 0.6 }), nut = defMat('#7a3f12', { kind: 11, rough: 0.5 }), cara = defMat('#c4660c', { kind: 11, rough: 0.35 }), star = defMat('#ffb81f', { rough: 0.4, glow: 0.35 });
  c.at(new THREE.SphereGeometry(0.3, 22, 16), red, 0, 0, 0, 0, 0, 0, 1, 0.94, 1); for (let i = 0; i < 26; i++) { const y = 1 - (2 * (i + 0.5)) / 26, r = Math.sqrt(1 - y * y), a = i * 2.4; c.at(new THREE.OctahedronGeometry(0.018), sugar, Math.cos(a) * r * 0.302, y * 0.285, Math.sin(a) * r * 0.302, i, i * 2); }
  h.at(new THREE.SphereGeometry(0.29, 20, 14), nut, 0, 0, 0, 0, 0, 0, 1, 1.12, 1); h.at(new THREE.SphereGeometry(0.3, 20, 9, 0, Math.PI * 2, 0, 1.45), cara, 0, 0.035, 0, 0, 0, 0, 1.04, 1.1, 1.04); for (let i = 0; i < 9; i++) { const a = (i * Math.PI * 2) / 9; h.at(new THREE.SphereGeometry(0.055, 9, 7), cara, Math.cos(a) * 0.3, 0.02 - 0.05 * (i % 3), Math.sin(a) * 0.3, 0, 0, 0, 1, 1.5, 1); }
  const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 + Math.PI / 2, r = i % 2 ? 0.19 : 0.4; if (i) sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); } sh.closePath();
  s.at(new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.07, bevelSegments: 3 }), star, 0, 0, -0.05);
  return [c, h, s].map(b => b.build());
}
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]] as const, R = 10;

export class SweetsView {
  private readonly pools: Pool[]; private t = 0; private gleam = 0; private readonly list: { x: number; y: number; z: number; k: number; yaw: number }[] = [];
  constructor(private readonly game: GameState, scene: THREE.Scene, private readonly spark: (p: V3, kind: number) => void) { this.pools = models().map(g => new Pool(scene, g, propMat())); }
  private scan(p: V3) {
    const L = this.list, K = this.game.cakeNear(p.x, p.z, R); L.length = 0; if (!K || !K.unlocked) return;
    const x0 = Math.floor(p.x), z0 = Math.floor(p.z);
    for (let z = z0 - R; z <= z0 + R; z++) for (let x = x0 - R; x <= x0 + R; x++) {
      if (!K.onCake(x, z)) continue; const c = K.idxW(x, 0, z), i = c % CW;
      for (let y = 1; y < LAYERS - 1; y++) {
        const b = c + y * AREA, k = K.sweet(b); if (!k) continue;
        // première face à nu ; la moitié du bonbon dépasse
        const open = [i < CW - 1 && !K.cake[b + 1], i > 0 && !K.cake[b - 1], !K.cake[b + CW], !K.cake[b - CW], !K.cake[b + AREA]], f = open.indexOf(true); if (f < 0) continue;
        const [dx, dy, dz] = DIRS[f]; L.push({ x: x + 0.5 + dx * 0.62, y: y + 0.5 + dy * 0.62, z: z + 0.5 + dz * 0.62, k, yaw: Math.atan2(dx, dz) });
      }
    }
  }
  update(dt: number, time: number, cam: THREE.Vector3) {
    const p = this.game.player.pos;
    if ((this.t -= dt) <= 0) { this.t = 0.2; this.scan(p); }
    for (const q of this.pools) q.begin();
    for (const s of this.list) this.pools[s.k - 1].add(at(s.x, s.y, s.z, s.yaw + (s.k === 3 ? 0.25 * Math.sin(time * 2 + s.x) : s.x * 3), s.k === 3 ? 1 + 0.06 * Math.sin(time * 4) : 1.15));
    for (const q of this.pools) q.flush(cam);
    if (this.list.length && (this.gleam -= dt) <= 0) { this.gleam = 0.35 + Math.random() * 0.5; const s = this.list[Math.floor(Math.random() * this.list.length)]; this.spark(s, s.k); }
  }
}
