// ─────────────────────────────────────────────────────────────
// Caméra : trois vues (proche, large, yeux de la fourmi). Elle se
// rapproche au lieu de traverser le décor, le gâteau ou l'herbe haute,
// et longe le couloir dans les galeries, où une lampe chaude s'allume.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { ANT_COLORS, FP_FOV } from '../core/cfg';
import { PI, clamp, lerpAngle } from '../core/math';
import type { Input } from '../input';
import { mandOpen, tint } from '../render/ants';
import { U, surf } from '../render/gfx';
import { geo } from '../render/models';
import { propTris } from '../render/props';
import type { GameState } from '../sim/game';
import { baseGroundAt, grassHeightAt } from '../sim/terrain';
import type { Physics } from './physics';
import type { PlayerController } from './player';

const NEAR = 7.5, WIDE = 24;
export type View = 'near' | 'wide' | 'ant';

export class CameraRig {
  view: View = 'near';
  sensitivity = 1;
  yaw = 0.75; pitch = 0.55; fpYaw = 0; fpPitch = -0.1;
  override: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;  // écran titre, essais
  private dist = NEAR; private yawS = 0.75; private pitchS = 0.55; private distS = NEAR; private col = NEAR; private outT = 0; private tunnel = 0; private shakeK = 0; private lamp = 0;
  private readonly target = new THREE.Vector3();
  private readonly mands: THREE.Mesh[] = []; private readonly mandCol = { value: new THREE.Color() };

  constructor(readonly camera: THREE.PerspectiveCamera, private readonly game: GameState, private readonly player: PlayerController, private readonly phys: Physics, private readonly input: Input, scene: THREE.Scene) {
    player.cam = this;
    this.target.copy(player.disp).y += 0.45;
    // vue fourmi : ses deux mandibules en bas de l'écran
    const src = geo('ant0'), part = src.attributes.extra, idx = src.index!, mat = surf({ uniforms: { mandCol: this.mandCol }, fdecl: 'uniform vec3 mandCol;', frag: 's.col = mandCol * mix(.4, 1.1, G.y * .5 + .5); s.rough = .3; s.coat = .9; s.rim = .45; ink = 0.;' });
    for (const n of [3, 4]) {
      const I: number[] = []; for (let i = 0; i < idx.count; i++) if (part.getW(idx.getX(i)) === n) I.push(idx.getX(i));
      const g = new THREE.BufferGeometry(); g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); g.setIndex(I);
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false; scene.add(m); this.mands.push(m);
    }
    input.onLook = (dx, dy, cap) => {
      if (cap && this.fp) { this.fpYaw -= dx * 0.0025 * this.sensitivity; this.fpPitch = clamp(this.fpPitch - dy * 0.0025 * this.sensitivity, -1.3, 1.2); }
      else if (!cap && !this.fp) { this.yaw -= dx * 0.006 * this.sensitivity; this.pitch = clamp(this.pitch + dy * 0.005 * this.sensitivity, -0.25, 1.45); }
    };
  }
  get fp() { return this.view === 'ant'; }
  get moveYaw() { return this.fp ? this.fpYaw : this.yawS; }

  setView(v: View) {
    const was = this.fp;
    this.view = v;
    if (v === 'ant') { this.fpYaw = this.yawS; this.fpPitch = -0.1; }
    else {
      if (was) this.yaw = this.yawS = this.fpYaw;
      this.dist = v === 'wide' ? WIDE : NEAR;
      if (v === 'wide') this.pitch = Math.max(this.pitch, 0.8); // plus plongeante, pour poser les bâtiments
    }
    this.camera.fov = v === 'ant' ? FP_FOV : 60; this.camera.updateProjectionMatrix();
    this.input.capture(v === 'ant');
  }
  cycle() { this.setView(this.view === 'near' ? 'wide' : this.view === 'wide' ? 'ant' : 'near'); }
  snap() { this.target.copy(this.player.disp).y += 0.45; this.col = this.distS = this.dist; this.yaw = this.yawS = 0.75; this.pitch = this.pitchS = 0.42; }
  shake(s: number) { this.shakeK = Math.max(this.shakeK, s); }

  private solid(p: THREE.Vector3) { return p.y < 0.05 || this.phys.insideCake(p.x, p.y, p.z) || this.phys.sphere(p.x, p.y, p.z, 0.08); }
  // sol, herbe haute et cœur du gâteau (les objets du décor sont testés par rayons)
  private open(x: number, y: number, z: number) {
    if (y < 0.2 + baseGroundAt(x, z)) return false;
    const h = grassHeightAt(x, z);
    return !(h > 2 && h * 1.25 > y) && this.phys.cakeDensity(x, y, z) < 0.42;
  }

  update(dt: number) {
    const i = this.input, P = this.player, cam = this.camera, disp = P.disp;
    this.yaw += i.camX * dt * 2.2; this.fpYaw += i.camX * dt * 2.2;
    if (i.camY) { this.pitch = clamp(this.pitch + i.camY * dt * 1.6 * this.sensitivity, -0.25, 1.45); this.fpPitch = clamp(this.fpPitch - i.camY * dt * 1.6 * this.sensitivity, -1.3, 1.2); }
    const under = P.underground && !this.override;
    this.lamp += ((under ? 1 : 0) - this.lamp) * Math.min(1, dt * 4);
    U.uLampCol.value.set(1, 0.72, 0.4).multiplyScalar(this.lamp < 0.01 ? 0 : this.lamp * 1.5);
    for (const m of this.mands) m.visible = this.fp && !this.override;
    if (this.override) { cam.position.copy(this.override.pos); cam.lookAt(this.override.look); return; }
    if (this.fp) {
      // l'œil est sur la vraie tête du modèle, jamais dans la matière
      const eye = P.eye(), core = new THREE.Vector3(0, 0.28, 0.05).applyQuaternion(P.orient).add(disp);
      for (let k = 0; k < 6 && (this.phys.sphere(eye.x, eye.y, eye.z, 0.09) || this.phys.cakeDensity(eye.x, eye.y, eye.z) >= 0.5); k++) eye.lerp(core, 0.4);
      const c = Math.cos(this.fpPitch), d = new THREE.Vector3(-Math.sin(this.fpYaw) * c, Math.sin(this.fpPitch), -Math.cos(this.fpYaw) * c);
      cam.position.copy(eye); cam.lookAt(eye.clone().add(d));
      U.uLampPos.value.copy(eye).addScaledVector(d, -0.25);
      this.shaking(dt); this.mandibles();
      return;
    }
    this.tunnel += ((under ? 1 : 0) - this.tunnel) * Math.min(1, dt * 4);
    // galerie : la caméra se range derrière la fourmi qui avance
    if (under && P.moving && !i.right && i.moveY > 0) this.yaw = lerpAngle(this.yaw, P.yaw + PI, Math.min(1, dt * 1.5));
    const k = Math.min(1, dt * 12);
    this.yawS = lerpAngle(this.yawS, this.yaw, k); this.pitchS += (this.pitch - this.pitchS) * k; this.distS += (this.dist - this.distS) * Math.min(1, dt * 8);
    const pitch = this.pitchS + (Math.min(this.pitchS, 0.1) - this.pitchS) * this.tunnel, want = this.distS + (Math.min(this.distS, 3.6) - this.distS) * this.tunnel;
    const T = this.target, t0 = new THREE.Vector3(0, 0.45, 0).applyQuaternion(P.orient).add(disp);
    if (this.solid(t0)) t0.set(0, 0.2, 0).applyQuaternion(P.orient).add(disp);
    if (T.distanceTo(t0) > 6) T.copy(t0);
    T.lerp(t0, Math.min(1, dt * 14)); if (this.solid(T)) T.copy(t0);
    const off = new THREE.Vector3(Math.sin(this.yawS) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yawS) * Math.cos(pitch));
    // distance libre derrière la fourmi. Contre une paroi, on ignore le tout début du rayon.
    let free = want, started = false;
    const step = this.tunnel > 0.3 ? 0.1 : 0.2;
    for (let t = 0.25; t <= want; t += step) {
      const c = this.open(T.x + off.x * t, T.y + off.y * t, T.z + off.z * t);
      if (!started) { if (c) started = true; else if (t > 1.2) { free = 0.4; break; } continue; }
      if (!c) { free = Math.max(0.4, t - 0.2); break; }
    }
    const rx = Math.cos(this.yawS), rz = -Math.sin(this.yawS), ux = -off.x * off.y, uz = -off.z * off.y, uy = 1 - off.y * off.y;
    for (const [a, b] of [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]]) {
      const d = propTris.ray(T.x + rx * a + ux * b + off.x * 0.2, T.y + uy * b + off.y * 0.2, T.z + rz * a + uz * b + off.z * 0.2, off.x, off.y, off.z, free);
      if (d >= 0) free = Math.min(free, Math.max(0.4, d));
    }
    // sans « pompage » : on rentre vite, on attend un peu, on ressort lentement
    if (free < this.col) { this.col = Math.max(free, this.col + (free - this.col) * Math.min(1, dt * 14)); this.outT = 0; }
    else if (free > this.col + 0.35) { if ((this.outT += dt) > 0.45) this.col += (free - this.col) * Math.min(1, dt * (this.tunnel > 0.5 ? 1.2 : 2.5)); }
    else this.outT = 0;
    this.col = Math.min(this.col, want);
    const p = cam.position.copy(T).addScaledVector(off, this.col);
    for (let q = 0; q < 8 && this.solid(p); q++) p.lerp(T, 0.5);
    cam.lookAt(T);
    U.uLampPos.value.copy(disp).lerp(p, 0.45).y += 0.45;
    this.shaking(dt);
  }

  private shaking(dt: number) {
    if (this.shakeK <= 0.001) return;
    const a = this.shakeK * this.shakeK * 0.35, r = () => (Math.random() - 0.5) * a;
    this.camera.position.x += r(); this.camera.position.y += r(); this.camera.position.z += r();
    this.shakeK = Math.max(0, this.shakeK - dt * 1.6);
  }
  private mandibles() {
    const open = mandOpen(this.player.bite, this.player.load), M = new THREE.Matrix4(), B = new THREE.Matrix4();
    this.mandCol.value.copy(tint(ANT_COLORS[clamp(this.game.player.color, 0, ANT_COLORS.length - 1)])).multiplyScalar(0.4);
    this.camera.updateMatrixWorld();
    this.mands.forEach((m, i) => {
      const s = i ? 1 : -1;
      // charnières sous le bord bas de l'écran : seules les pointes entrent dans la vue
      M.makeTranslation(-s * 0.104, -0.117, -0.14).multiply(B.makeRotationY(PI)).multiply(B.makeRotationZ(-s * 0.12)).multiply(B.makeRotationX(-0.3)).multiply(B.makeRotationY(s * open * 1.1)).multiply(B.makeScale(0.95, 0.95, 0.95));
      m.matrix.multiplyMatrices(this.camera.matrixWorld, M); m.matrixWorldNeedsUpdate = true;
    });
  }
}
