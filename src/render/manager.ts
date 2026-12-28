// La gestionnaire, assise à son bureau : lunettes dorées, crayon calé derrière l'antenne.
// Elle dort (« Zzz ») tant que la fève du premier gâteau n'est pas rapportée.
import * as THREE from 'three';
import { MANAGER } from '../core/cfg';
import { clamp, wrapPi, type V3 } from '../core/math';
import type { AntSwarm } from './ants';
import { castShadow, glassMat, propMat } from './gfx';
import { Builder, defMat } from './models';

const COLOR = new THREE.Color('#7b4fb8'), S = 0.82, SEAT = new THREE.Vector3(MANAGER.x, 0.8 * MANAGER.s, MANAGER.z + 2.15 * MANAGER.s);
export const MANAGER_HINT: V3 = { x: MANAGER.x, y: 2.1, z: MANAGER.z + 2.15 * MANAGER.s };

// trois « z » qui montent au-dessus d'un dormeur
export class Zzz {
  private readonly list: THREE.Sprite[] = [];
  constructor(scene: THREE.Scene) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!; x.font = '700 54px Fredoka, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 10; x.lineJoin = 'round'; x.strokeStyle = '#4a3a8a'; x.fillStyle = '#ece6ff'; x.strokeText('z', 32, 30); x.fillText('z', 32, 30);
    const tex = new THREE.CanvasTexture(c);
    for (let i = 0; i < 3; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); s.renderOrder = 9; scene.add(s); this.list.push(s); }
  }
  update(p: V3 | null, time: number) {
    this.list.forEach((z, i) => {
      z.visible = !!p; if (!p) return;
      const c = (time * 0.35 + i / 3) % 1;
      z.position.set(p.x + 0.2 + c * 0.5 + Math.sin(time * 1.5 + i) * 0.05, p.y + 0.45 + c * 1.3, p.z); z.scale.setScalar(0.22 + 0.34 * c); z.material.opacity = Math.sin(c * Math.PI);
    });
  }
}

export class ManagerView {
  private readonly head = new THREE.Group();
  private readonly zzz: Zzz;
  constructor(scene: THREE.Scene) {
    const gold = defMat('#e2b44c', { metal: 0.9, rough: 0.25 }), b = new Builder(), g = new Builder(), lens = defMat('#d9f2ff', { rough: 0.02 }), H = Math.PI / 2;
    for (const s of [-1, 1]) {
      const M = new THREE.Matrix4().makeRotationY(s * 0.35).setPosition(s * 0.1, 0.03, 0.2);
      b.add(new THREE.TorusGeometry(0.085, 0.01, 8, 28), M, gold);
      g.add(new THREE.CircleGeometry(0.08, 24), M, lens);
      b.at(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 6), gold, s * 0.175, 0.04, 0.1, H);
    }
    b.at(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), gold, 0, 0.05, 0.22, 0, 0, H);
    // crayon : bois jaune, mine, bague dorée, gomme rose
    const P = new THREE.Matrix4().makeRotationZ(-1.2).multiply(new THREE.Matrix4().makeRotationX(0.25)).setPosition(0.16, 0.12, 0.02), cyl = (r0: number, r1: number, h: number, y: number, m: number, n = 10) => b.add(new THREE.CylinderGeometry(r0, r1, h, n), P.clone().multiply(new THREE.Matrix4().makeTranslation(0, y, 0)), m);
    cyl(0.022, 0.022, 0.32, 0, defMat('#f2c21c', { rough: 0.5 }), 6); cyl(0.007, 0.022, 0.05, 0.185, defMat('#e8cfa0'), 6); cyl(0, 0.007, 0.016, 0.218, defMat('#2b2622'), 6);
    cyl(0.024, 0.024, 0.03, -0.175, gold); cyl(0.023, 0.023, 0.04, -0.21, defMat('#e98aa0', { rough: 0.8 }));
    const frame = new THREE.Mesh(b.build(), propMat()), glass = new THREE.Mesh(g.build(), glassMat());
    glass.renderOrder = 6; this.head.add(frame, glass); this.head.matrixAutoUpdate = false; scene.add(this.head); castShadow(frame, 'moving');
    this.zzz = new Zzz(scene);
  }
  update(ants: AntSwarm, me: V3, time: number, awake: boolean) {
    const t = awake ? time : time * 0.3, bite = awake && Math.sin(time * 1.3) > 0.95 ? 0.5 : 0, pitch = awake ? -0.15 : 0.5 + 0.03 * Math.sin(time * 1.2);
    const yaw = awake ? clamp(wrapPi(Math.atan2(me.x - MANAGER.x, me.z - SEAT.z)), -Math.PI, Math.PI) : Math.PI;
    ants.add({ x: SEAT.x, y: SEAT.y, z: SEAT.z, yaw, pitch, scale: S, time: t, color: COLOR, bite });
    // même calcul que le squelette du shader (ants.ts), pour la tête seulement
    const R = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
    this.head.matrix.copy(R(SEAT.x, SEAT.y, SEAT.z)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))).multiply(new THREE.Matrix4().makeScale(S, S, S))
      .multiply(R(0, 0.36 + Math.sin((t % 1000) * 2.2) * 0.005, 0.19)).multiply(new THREE.Matrix4().makeRotationX(Math.sin(bite * Math.PI) * 0.5 - 0.05)).multiply(new THREE.Matrix4().makeRotationY(Math.sin((t % 1000) * 0.9) * 0.06));
    this.head.matrixWorldNeedsUpdate = true;
    const e = this.head.matrix.elements;
    this.zzz.update(awake ? null : { x: e[12], y: e[13], z: e[14] }, time);
  }
}
