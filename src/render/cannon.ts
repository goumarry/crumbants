// Canon à chantilly : une poche à douille montée sur un affût à roulettes.
import * as THREE from 'three';
import { TAU } from '../core/math';
import { Builder, defMat } from './models';

export function cannonBase() {
  const b = new Builder(), wood = defMat('#9a6436', { kind: 1, scale: 0.6, rough: 0.7 }), dark = defMat('#6e4524', { kind: 1, scale: 0.6, rough: 0.7 }), gold = defMat('#ffc93c', { rough: 0.3, metal: 0.5, kind: 5, scale: 0.4 }), iron = defMat('#4a5260', { rough: 0.4, metal: 0.5, kind: 5, scale: 0.4 });
  b.at(new THREE.CylinderGeometry(0.86, 0.94, 0.16, 40), dark, 0, 0.08, 0); b.at(new THREE.TorusGeometry(0.88, 0.05, 10, 48), gold, 0, 0.16, 0, Math.PI / 2); b.at(new THREE.CylinderGeometry(0.66, 0.74, 0.16, 36), wood, 0, 0.24, 0);
  for (let i = 0; i < 8; i++) b.at(new THREE.SphereGeometry(0.045, 10, 8), iron, Math.sin((i * TAU) / 8) * 0.79, 0.17, Math.cos((i * TAU) / 8) * 0.79);
  return b.build();
}
export const BAG_Y = 1.14, BAG_UP = 0.3, BAG_DOWN = -0.62; // axe de la poche ; relevée quand elle guette, pendante sans courant
export function cannonTop() {
  const b = new Builder(), wood = defMat('#a56c3a', { kind: 1, scale: 0.5, rough: 0.7 }), gold = defMat('#ffc93c', { rough: 0.3, metal: 0.5, kind: 5, scale: 0.4 });
  for (const s of [-1, 1]) {
    b.at(new THREE.BoxGeometry(0.12, 0.92, 0.5), wood, s * 0.52, 0.76, 0.05); b.at(new THREE.TorusGeometry(0.3, 0.055, 10, 32).rotateY(Math.PI / 2), wood, s * 0.66, 0.62, 0.2);
    for (let k = 0; k < 3; k++) b.at(new THREE.BoxGeometry(0.05, 0.56, 0.05), wood, s * 0.66, 0.62, 0.2, (k * Math.PI) / 3); b.at(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 16).rotateZ(Math.PI / 2), gold, s * 0.67, 0.62, 0.2); b.at(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 14).rotateZ(Math.PI / 2), gold, s * 0.54, 1.12, 0);
  }
  return b.build();
}
// la poche, tournée vers l'avant (−z), son axe à l'origine
export function cannonBag() {
  const b = new Builder(), gold = defMat('#ffc93c', { rough: 0.3, metal: 0.5, kind: 5, scale: 0.4 }), steel = defMat('#cfd6de', { rough: 0.2, metal: 0.6, kind: 5, scale: 0.4 }), pink = defMat('#ff8fb2', { kind: 4, scale: 0.35, rough: 0.8, bump: 0.6 }), cream = defMat('#fff4e2', { kind: 8, scale: 0.5, rough: 0.4 });
  const bag = new THREE.LatheGeometry([[0.001, -0.92], [0.1, -0.9], [0.07, -0.78], [0.2, -0.68], [0.4, -0.45], [0.47, -0.15], [0.44, 0.15], [0.33, 0.48], [0.21, 0.76]].map(([r, y]) => new THREE.Vector2(r, y)), 32);
  { const p = bag.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.045 * Math.sin(a * 7 + p.getY(i) * 5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } bag.computeVertexNormals(); }
  const M = new THREE.Matrix4().makeRotationX(-Math.PI / 2), on = (g: THREE.BufferGeometry, m: number, y: number, rx = 0) => b.add(g, new THREE.Matrix4().multiplyMatrices(M, new THREE.Matrix4().makeRotationX(rx).setPosition(0, y, 0)), m);
  on(bag, pink, 0); on(new THREE.TorusGeometry(0.09, 0.035, 8, 20), gold, -0.78, Math.PI / 2); on(new THREE.TorusGeometry(0.455, 0.035, 8, 36), cream, 0.06, Math.PI / 2); on(new THREE.TorusGeometry(0.24, 0.035, 8, 28), gold, 0.72, Math.PI / 2);
  const tip = new THREE.CylinderGeometry(0.1, 0.23, 0.42, 24, 3, true); { const p = tip.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + 0.21) / 0.42, a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.22 * t * Math.cos(a * 6); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } tip.computeVertexNormals(); }
  on(tip, steel, 0.93); on(new THREE.SphereGeometry(0.1, 14, 10), cream, 1.12);
  return b.build();
}
