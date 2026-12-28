// ─────────────────────────────────────────────────────────────
// Les chapeaux de la garde-robe (hats.ts), modelés en quelques formes
// simples et un peu trop grands pour la tête : on les reconnaît de loin.
// Origine : le sommet du crâne ; le visage regarde vers +Z.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { TAU } from '../core/math';
import { propMat } from './gfx';
import { Builder, defMat } from './models';
import { Pool } from './pool';

const ball = (r: number, a = 16, b = 11) => new THREE.SphereGeometry(r, a, b), dome = (r: number, a = 22, b = 9) => new THREE.SphereGeometry(r, a, b, 0, TAU, 0, Math.PI / 2);
const cyl = (r1: number, r0: number, h: number, n = 24) => new THREE.CylinderGeometry(r1, r0, h, n), ring = (R: number, r: number, n = 28) => new THREE.TorusGeometry(R, r, 9, n).rotateX(Math.PI / 2);
const turn = (pts: [number, number][], n = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
const MAKE: Record<string, (b: Builder) => void> = {
  cerise(b) {
    const red = defMat('#d8122c', { kind: 3, rough: 0.12 }), stem = defMat('#5d7a1f', { rough: 0.7 }), leaf = defMat('#4fae2a', { kind: 11, rough: 0.5 });
    b.at(ball(0.125, 22, 16), red, 0, 0.095, 0, 0, 0, 0, 1, 0.92, 1);
    for (let i = 0; i < 5; i++) { const t = i / 4; b.at(cyl(0.009, 0.011, 0.075, 7), stem, 0.012 + 0.05 * t * t, 0.215 + 0.062 * i, 0, 0, 0, -0.35 * t); }
    b.at(ball(0.07, 12, 8), leaf, 0.13, 0.41, 0, 0, 0, 0.35, 1, 0.16, 0.5);
  },
  noeud(b) {
    const pink = defMat('#ff5d9a', { kind: 4, rough: 0.6 }), dot = defMat('#fff3f8', { rough: 0.7 });
    for (const x of [-1, 1]) { b.at(new THREE.ConeGeometry(0.115, 0.21, 18), pink, x * 0.115, 0.09, 0, 0, 0, x * 1.5, 1, 1, 0.5); b.at(ball(0.112, 16, 10), pink, x * 0.21, 0.095, 0, 0, 0, 0, 0.38, 1, 0.5); for (const [dx, y] of [[0.15, 0.13], [0.2, 0.055], [0.12, 0.05]]) b.at(ball(0.015, 8, 6), dot, x * dx, y, 0.05); }
    b.at(ball(0.052, 14, 10), pink, 0, 0.09, 0, 0, 0, 0, 1, 1.15, 1);
  },
  fete(b) {
    const cols = ['#ffcf3a', '#ff5d8f', '#3fb8ff', '#58d06b'].map(c => defMat(c, { rough: 0.45 })), cream = defMat('#fff6e4', { rough: 0.8 });
    for (let i = 0; i < 4; i++) { const r = (k: number) => 0.135 * (1 - k / 4.1); b.at(cyl(r(i + 1), r(i), 0.088, 22), cols[i], 0, 0.044 + 0.088 * i, 0); }
    for (let i = 0; i < 9; i++) b.at(ball(0.034, 9, 7), cream, Math.cos((i * TAU) / 9) * 0.13, 0.015, Math.sin((i * TAU) / 9) * 0.13);
    b.at(ball(0.05, 12, 9), cols[1], 0, 0.375, 0);
  },
  marguerite(b) {
    const w = defMat('#fffdf6', { kind: 11, rough: 0.6 }), y = defMat('#ffb80f', { kind: 9, scale: 0.3, rough: 0.7 });
    for (let i = 0; i < 13; i++) { const a = (i * TAU) / 13; b.at(ball(0.085, 10, 7), w, Math.cos(a) * 0.14, 0.085 + 0.012 * (i % 2), Math.sin(a) * 0.14, 0, -a, 0.42, 1, 0.16, 0.42); }
    b.at(ball(0.068, 16, 10), y, 0, 0.08, 0, 0, 0, 0, 1, 0.7, 1);
  },
  mineuse(b) {
    const y = defMat('#ffbe1f', { rough: 0.3 }), d = defMat('#8a5a10', { rough: 0.6 }), m = defMat('#cfd4dc', { rough: 0.25, metal: 0.7 }), l = defMat('#fff6cf', { glow: 1.6 });
    b.at(dome(0.175, 26, 11), y, 0, 0.0, 0, 0, 0, 0, 1, 0.95, 1.08); b.at(cyl(0.215, 0.215, 0.02, 30), y, 0, 0.008, 0.02, 0.06, 0, 0, 1, 1, 1.1); b.at(new THREE.TorusGeometry(0.172, 0.016, 7, 20, Math.PI).rotateY(Math.PI / 2), y, 0, 0, 0, 0, 0, 0, 1, 1, 1.08);
    b.at(ring(0.178, 0.011), d, 0, 0.03, 0, 0, 0, 0, 1, 1, 1.07); b.at(cyl(0.052, 0.045, 0.06, 18), m, 0, 0.085, 0.185, Math.PI / 2 - 0.2); b.at(cyl(0.041, 0.041, 0.014, 18), l, 0, 0.092, 0.217, Math.PI / 2 - 0.2);
  },
  champignon(b) {
    const cap = defMat('#e0402c', { kind: 11, rough: 0.3 }), foot = defMat('#f7ead2', { kind: 10, rough: 0.8 }), dot = defMat('#fff8ea', { rough: 0.8 });
    b.at(cyl(0.07, 0.085, 0.1, 18), foot, 0, 0.045, 0); b.at(cyl(0.2, 0.09, 0.03, 26), foot, 0, 0.09, 0); b.at(dome(0.215, 28, 12), cap, 0, 0.1, 0, 0, 0, 0, 1, 0.78, 1);
    for (const [a, e, r] of [[0, 0.05, 0.045], [0.5, 0.85, 0.034], [1.9, 0.75, 0.042], [3.1, 0.95, 0.032], [4.2, 0.7, 0.04], [5.4, 0.95, 0.03], [1.2, 1.25, 0.025], [2.6, 1.3, 0.025], [4.8, 1.3, 0.025]]) b.at(ball(r, 10, 7), dot, Math.sin(a) * Math.sin(e) * 0.21, 0.1 + Math.cos(e) * 0.166, Math.cos(a) * Math.sin(e) * 0.21, 0, 0, 0, 1, 0.55, 1);
  },
  viking(b) {
    const iron = defMat('#aeb6c2', { kind: 5, scale: 0.4, rough: 0.35, metal: 0.7 }), gold = defMat('#e9b13a', { rough: 0.28, metal: 0.7 }), horn = defMat('#f4e5c4', { kind: 10, rough: 0.5 });
    b.at(dome(0.175, 26, 11), iron, 0, 0, 0, 0, 0, 0, 1, 1, 1.05); b.at(ring(0.177, 0.022), gold, 0, 0.012, 0, 0, 0, 0, 1, 1.2, 1.05); b.at(new THREE.TorusGeometry(0.176, 0.016, 7, 20, Math.PI).rotateY(Math.PI / 2), gold, 0, 0, 0, 0, 0, 0, 1, 1, 1.05); b.at(ball(0.03, 10, 8), gold, 0, 0.185, 0);
    for (const x of [-1, 1]) for (let i = 0; i < 7; i++) { const t = i / 6, a = 1.45 * t, r = 0.052 * (1 - 0.92 * t); b.at(cyl(Math.max(0.004, r - 0.0075), r, 0.052, 12), horn, x * (0.165 + 0.15 * Math.sin(a) * 0.95), 0.07 + 0.2 * (1 - Math.cos(a)) + 0.02 * i * t, 0, 0, 0, -x * (1.35 - a * 0.95)); }
  },
  paille(b) {
    const s = defMat('#eec565', { kind: 2, scale: 0.05, rough: 0.8 }), r = defMat('#d43a4c', { kind: 4, rough: 0.7 });
    b.at(turn([[0.001, 0.15], [0.09, 0.148], [0.13, 0.125], [0.142, 0.02], [0.2, 0.004], [0.29, 0.018], [0.292, 0.008], [0.2, -0.012], [0.13, -0.006]], 34), s, 0, 0.035, 0); b.at(turn([[0.144, 0.022], [0.15, 0.03], [0.142, 0.066], [0.134, 0.068]], 34), r, 0, 0.035, 0);
  },
  hautforme(b) {
    const k = defMat('#2b2334', { kind: 10, rough: 0.45 }), r = defMat('#c62a46', { kind: 4, rough: 0.6 }), g = defMat('#f1c042', { rough: 0.25, metal: 0.7 });
    b.at(turn([[0.001, 0.3], [0.142, 0.3], [0.152, 0.29], [0.125, 0.03], [0.2, 0.022], [0.232, 0.045], [0.24, 0.038], [0.205, 0.0], [0.11, -0.004]], 34), k, 0, 0, 0); b.at(turn([[0.127, 0.032], [0.134, 0.036], [0.139, 0.088], [0.132, 0.092]], 34), r, 0, 0, 0); b.at(new THREE.BoxGeometry(0.05, 0.05, 0.012), g, 0, 0.06, 0.137);
  },
  toque(b) {
    const w = defMat('#fffdf8', { kind: 4, rough: 0.85 }); b.at(cyl(0.135, 0.125, 0.14, 26), w, 0, 0.065, 0); b.at(ring(0.13, 0.014), w, 0, 0.012, 0);
    for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; b.at(ball(0.085, 14, 10), w, Math.cos(a) * 0.12, 0.2 + 0.012 * (i % 2), Math.sin(a) * 0.12); } b.at(ball(0.13, 16, 11), w, 0, 0.235, 0, 0, 0, 0, 1, 0.75, 1);
  },
  chantilly(b) {
    const w = defMat('#fffaf0', { kind: 8, rough: 0.35 }), red = defMat('#d8122c', { kind: 3, rough: 0.12 }), n = 46;
    for (let i = 0; i < n; i++) { const t = i / (n - 1), a = t * TAU * 3.2, r = 0.118 * (1 - t) ** 0.8; b.at(ball(0.066 * (1 - 0.72 * t), 9, 7), w, Math.cos(a) * r, 0.035 + 0.27 * t, Math.sin(a) * r); }
    b.at(ball(0.05, 14, 10), red, 0, 0.35, 0);
  },
  couronne(b) {
    const g = defMat('#8f5bff', { rough: 0.18, metal: 0.55, glow: 0.15 }), k = defMat('#2a1c3c', { rough: 0.35, metal: 0.4 }), r = defMat('#ff2f4e', { kind: 3, rough: 0.05, glow: 0.4 });
    b.at(ring(0.155, 0.024), k, 0, 0.02, 0); b.at(ring(0.155, 0.013), g, 0, 0.055, 0);
    for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8 + TAU / 4, h = i % 2 ? 0.13 : 0.21; b.at(new THREE.ConeGeometry(0.032, h, 9), k, Math.cos(a) * 0.162, 0.05 + h / 2, Math.sin(a) * 0.162, 0, 0, 0); b.at(ball(i % 2 ? 0.014 : 0.024, 9, 7), i ? g : r, Math.cos(a) * 0.162, 0.055 + h, Math.sin(a) * 0.162); }
    b.at(new THREE.OctahedronGeometry(0.038, 1), r, 0, 0.055, 0.172, 0, 0, 0, 0.9, 1.25, 0.7);
  },
};

const PLACE = new THREE.Matrix4().compose(new THREE.Vector3(0, 0.186, 0.04), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, 0, 0)), new THREE.Vector3(1.12, 1.12, 1.12));
export class HatPools {
  private readonly pools = new Map<string, Pool>(); private readonly M = new THREE.Matrix4();
  constructor(scene: THREE.Scene) { for (const id in MAKE) { const b = new Builder(); MAKE[id](b); this.pools.set(id, new Pool(scene, b.build(), propMat(), { shadow: 'moving' })); } }
  begin() { for (const p of this.pools.values()) p.begin(); }
  add(id: string, head: THREE.Matrix4) { this.pools.get(id)?.add(this.M.multiplyMatrices(head, PLACE)); }
  flush(cam: THREE.Vector3) { for (const p of this.pools.values()) p.flush(cam); }
}
