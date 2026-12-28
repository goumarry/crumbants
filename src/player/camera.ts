// ─────────────────────────────────────────────────────────────
// Caméra : trois vues (proche, large, yeux de la fourmi). Elle garde
// TOUJOURS la distance choisie : ce qui cache la fourmi se perce en rond
// autour d'elle (uCut), au lieu de pousser la caméra. Dans les galeries,
// on voit donc le gâteau en coupe, éclairé par une lampe chaude.
// Si elle se trouve elle-même dans la pâte, le gâteau reste plein : seul le
// halo autour de la fourmi est ouvert (cap).
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { ANT_COLORS, FP_FOV, NEST } from '../core/cfg';
import { PI, clamp, lerpAngle, smoothstep } from '../core/math';
import type { Input } from '../input';
import { mandOpen, tint } from '../render/ants';
import { Sculpt, mandible } from '../render/bugs';
import { U, gfx, surf } from '../render/gfx';
import { propTris } from '../render/props';
import type { GameState } from '../sim/game';
import { atCave, baseGroundAt, moundTop } from '../sim/terrain';
import type { Physics } from './physics';
import type { PlayerController } from './player';
import { topAt } from './route';

const NEAR = 6.6, WIDE = 24;
export type View = 'near' | 'wide' | 'ant';

export class CameraRig {
  view: View = 'near';
  sensitivity = 1;
  yaw = 0.75; pitch = 0.55; fpYaw = 0; fpPitch = -0.1;
  override: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;  // écran titre, essais
  private dist = NEAR; private yawS = 0.75; private pitchS = 0.55; private distS = NEAR; private hole = 0; private holeT = 0; private cutLow = -0.12; private shakeK = 0; private lamp = 0;
  private readonly target = new THREE.Vector3();
  private readonly mands: THREE.Mesh[] = []; private readonly mandCol = { value: new THREE.Color() };

  constructor(readonly camera: THREE.PerspectiveCamera, private readonly game: GameState, private readonly player: PlayerController, private readonly phys: Physics, private readonly input: Input, scene: THREE.Scene) {
    player.cam = this;
    this.target.copy(player.disp).y += 0.45;
    // vue fourmi : ses deux mandibules en bas de l'écran
    const mat = surf({ uniforms: { mandCol: this.mandCol }, decl: 'VARY vec2 vE;', vdecl: 'in vec4 kit;', vert: 'vE = kit.zw / 255.;', fdecl: 'uniform vec3 mandCol;', frag: 's.col = mandCol * mix(.4, 1.1, G.y * .5 + .5) * mix(.5, 1., vE.x) * (1. + .8 * vE.y * vE.y); s.rough = .42; s.coat = .4; s.rim = .5; ink = 0.;' });
    for (const x of [1, -1]) {
      const m = new THREE.Mesh(mandible(new Sculpt(), x, 0).geometry(new THREE.BufferGeometry()), mat); m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false; scene.add(m); this.mands.push(m);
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
  // pincement : on règle librement la distance
  zoom(k: number) { if (!this.fp) this.dist = clamp(this.dist / k, 4.5, 30); }
  touchLook(dx: number, dy: number) { this.idle = 0; this.input.onLook(dx * (this.fp ? 2.1 : 1.15), dy * (this.fp ? 2.1 : 1.05), this.fp); }
  private idle = 9;
  cycle() { this.setView(this.view === 'near' ? 'wide' : this.view === 'wide' ? 'ant' : 'near'); }
  snap() { this.target.copy(this.player.disp).y += 0.45; this.distS = this.dist; this.hole = 0; this.yaw = this.yawS = 0.62; this.pitch = this.pitchS = 0.27; }
  far = 0; // recul demandé (combat contre Arachna)
  shake(s: number) { this.shakeK = Math.max(this.shakeK, s); }

  // ───── Découpe ─────
  // le point p, vu de la caméra, est-il effacé ? (même calcul que dans gfx.ts)
  cutAt(x: number, y: number, z: number): boolean {
    const c = U.uCut.value, n = U.uCutN.value, o = this.camera.position; if (c.w <= 0) return false;
    let ax = c.x - o.x, ay = c.y - o.y, az = c.z - o.z; const L = Math.hypot(ax, ay, az); ax /= L; ay /= L; az /= L;
    const qx = x - o.x, qy = y - o.y, qz = z - o.z, t = qx * ax + qy * ay + qz * az;
    if (t > L - 0.6 || (x - c.x) * n.x + (y - c.y) * n.y + (z - c.z) * n.z < n.w) return false;
    return ((Math.hypot(qx - ax * t, qy - ay * t, qz - az * t) / Math.max(t, 0.02)) * L) / c.w < 0.87;
  }
  // quelque chose entre la caméra et ce point de la fourmi ?
  private hidden(p: THREE.Vector3): boolean {
    const o = this.camera.position, dx = o.x - p.x, dy = o.y - p.y, dz = o.z - p.z, L = Math.hypot(dx, dy, dz), ux = dx / L, uy = dy / L, uz = dz / L, f = this.game.factory;
    if (propTris.ray(p.x + ux * 0.25, p.y + uy * 0.25, p.z + uz * 0.25, ux, uy, uz, L - 0.25) >= 0) return true;
    const g = (NEST.z - 4.2 - p.z) / uz; if (g > 0 && g < L && Math.abs(p.x + ux * g - NEST.x) < 2.6 && Math.abs(p.y + uy * g - 3.5) < 1.1) return true; // le panneau du nid
    for (let t = 0.45; t < L; t += 0.3) {
      const x = p.x + ux * t, y = p.y + uy * t, z = p.z + uz * t; if (y > 60) return false;
      if (y < 12.6 && this.phys.cakeDensity(x, y, z) > 0.5) return true;
      if (z < 44 && y < baseGroundAt(x, z) - 0.05) return true; // le nid et les grottes restent pleins
      if (y < 2.2 && f.machines) { const b = f.at(Math.floor(x), Math.floor(z)); if (b && b.type !== 'belt') return true; }
    }
    return false;
  }
  private readonly probe = new THREE.Vector3(); private probeK = 0;
  private cutting(dt: number, under: boolean, L: number) {
    const P = this.player, c = U.uCut.value, n = U.uCutN.value, up = this.probe.set(0, 1, 0).applyQuaternion(P.orient);
    n.set(up.x, up.y, up.z, n.w);
    // posée sur une paroi que l'on regarde de derrière : la paroi elle-même s'efface
    const o = this.camera.position, d = P.disp, front = (o.x - d.x) * up.x + (o.y - d.y) * up.y + (o.z - d.z) * up.z;
    this.cutLow += ((front > 0.2 ? (under ? clamp(1.9 * Math.tan(Math.min(1.2, this.pitchS)) - 0.75, -0.6, 0.45) : -0.3) : -9) - this.cutLow) * Math.min(1, dt * 10); n.w = this.cutLow;
    // un point du corps testé par image ; le trou se referme après un court répit
    if (under || (d.y > 10.5 && this.game.cakeNear(d.x, d.z, 0))) this.holeT = 0.35;
    else {
      const k = (this.probeK = (this.probeK + 1) % 4), p = new THREE.Vector3(k === 3 ? 0.35 : 0, 0.45, [0.5, 0, -0.5, 0][k]).applyQuaternion(P.orient).add(d);
      if (this.hidden(p)) this.holeT = 0.35;
    }
    this.holeT -= dt; this.hole = clamp(this.hole + (this.holeT > 0 ? dt * 7 : -dt * 4), 0, 1);
    const k = this.hole * this.hole * (3 - 2 * this.hole);
    this.wide += ((under ? 1 : 0) - this.wide) * Math.min(1, dt * 5);
    c.set(this.target.x, this.target.y, this.target.z, k < 0.02 ? 0 : k * L * this.halo);
    if (P.ride) { c.x += (o.x - c.x) * 0.2; c.y += (o.y - c.y) * 0.2; c.z += (o.z - c.z) * 0.2; n.w = -99; } // sans percer le bourdon lui-même
    gfx.slice = under && k > 0.02;
    U.uLay.value.set(this.target.x, this.target.y - 0.2, this.target.z, P.ride ? 0 : 0.2 * L);
  }
  private get halo() { return 0.2 + 0.29 * this.wide + (this.iris < 2.2 ? 0.08 * (1 - this.wide) : 0); } // ouverture (tangente) : petite dehors, un peu plus quand tout le reste est masqué, large en galerie
  // dans la pâte : le halo part de tout l'écran quand elle y entre, et se referme à mesure qu'elle s'enfonce
  private iris = 3; private capK = 0;
  private capping(dt: number, L: number) {
    const o = this.camera.position, T = this.target, solid = (t: number) => this.phys.cakeDensity(o.x + ((T.x - o.x) * t) / L, o.y + ((T.y - o.y) * t) / L, o.z + ((T.z - o.z) * t) / L) > 0.5;
    let d = 0; if (!this.player.ride) while (d < 1.6 && d < L - 0.8 && solid(d)) d += 0.2;
    if (d > 0) this.capK = this.game.cakes.findIndex(K => Math.hypot(o.x - K.cx, o.z - K.cz) < 40);
    this.iris += (this.halo + 3 * (1 - smoothstep(0, 1.5, d)) - this.iris) * Math.min(1, dt * 11);
    gfx.cap = this.iris < 2.2 ? this.capK : -1; U.uCap.value.set(T.x, T.y, T.z, this.iris);
  }
  private wide = 0; private lift = 0; private tilt = 0;

  update(dt: number) {
    const i = this.input, P = this.player, cam = this.camera, disp = P.disp;
    this.yaw += i.camX * dt * 2.2; this.fpYaw += i.camX * dt * 2.2;
    if (i.camY) { this.pitch = clamp(this.pitch + i.camY * dt * 1.6 * this.sensitivity, -0.25, 1.45); this.fpPitch = clamp(this.fpPitch - i.camY * dt * 1.6 * this.sensitivity, -1.3, 1.2); }
    const under = P.underground && !this.override;
    this.lamp += ((under ? 1 : 0) - this.lamp) * Math.min(1, dt * 4);
    U.uLampCol.value.set(1, 0.72, 0.4).multiplyScalar(this.lamp < 0.01 ? 0 : this.lamp * 1.7);
    for (const m of this.mands) m.visible = this.fp && !this.override;
    U.uCut.value.w = U.uLay.value.w = 0; gfx.slice = false; gfx.cap = -1;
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
    // au doigt : la caméra revient doucement derrière la fourmi quand on ne la dirige pas
    this.idle += dt;
    if (i.touch && P.moving && this.idle > 1 && i.moveY > -0.35) this.yaw = lerpAngle(this.yaw, P.yaw + PI, Math.min(1, dt * 0.75 * Math.abs(i.moveX)));
    if (P.ride && !i.right && this.idle > 0.6) this.yaw = lerpAngle(this.yaw, P.yaw + PI, Math.min(1, dt * 2.2));
    const k = Math.min(1, dt * 12);
    this.yawS = lerpAngle(this.yawS, this.yaw, k); this.pitchS += (this.pitch - this.pitchS) * k; this.distS += (Math.max(this.dist, this.far) - this.distS) * Math.min(1, dt * (this.far > this.distS ? 1.5 : 8));
    const T = this.target, t0 = new THREE.Vector3(0, 0.45, 0).applyQuaternion(P.orient).add(disp);
    if (T.distanceTo(t0) > 6) T.copy(t0); else T.lerp(t0, Math.min(1, dt * 14));
    // le nid et les grottes ne se percent pas : elle bascule vers le haut, à la même distance, juste assez pour passer au-dessus
    let need = this.pitchS; const sx = Math.sin(this.yawS), sz = Math.cos(this.yawS);
    if (!under && !P.ride && T.z + this.distS > 46) { const den = atCave(T.x, T.z), st = Math.max(0.4, this.distS / 24); for (let d = 0.4; d <= this.distS * Math.cos(need) + 0.4; d += st) { const h = moundTop(T.x + sx * d, T.z + sz * d, den); if (h > 0) need = Math.max(need, Math.min(1.45, Math.atan2(h + Math.min(0.7, 0.1 + 0.15 * d) - T.y, d))); } }
    this.tilt += (need - this.pitchS - this.tilt) * Math.min(1, dt * (need - this.pitchS > this.tilt ? 8 : 2.5));
    const pt = Math.min(1.5, this.pitchS + this.tilt), cp = Math.cos(pt), off = new THREE.Vector3(sx * cp, Math.sin(pt), sz * cp);
    const p = cam.position.copy(T).addScaledVector(off, this.distS);
    // seule limite : rester au-dessus du sol (et du rebord des assiettes)
    let low = 0.45; for (const K of this.game.cakes) { const r = Math.hypot(p.x - K.cx, p.z - K.cz); if (r < 43.5 && r > 36) low += 0.75 * clamp((43.5 - r) / 1.5, 0, 1) * clamp((r - 36) / 1.5, 0, 1); }
    if (p.y < low) p.y = low;
    // en taxi, elle vole derrière le bourdon et passe, elle aussi, au-dessus du décor
    let up = 0;
    if (P.ride) for (const [s, w] of [[0.4, 0], [0.7, 0], [0.8, 2.5], [0.8, -2.5], [1, 0], [1, 2.5], [1, -2.5], [1.2, 0]]) { const x = T.x + (p.x - T.x) * s + Math.cos(this.yawS) * w, z = T.z + (p.z - T.z) * s - Math.sin(this.yawS) * w; up = Math.max(up, T.y + (topAt(this.game, x, z) + 1.6 - T.y) / Math.min(1, s) - p.y); }
    this.lift += (Math.min(up, 26) - this.lift) * Math.min(1, dt * (up > this.lift ? 9 : 2)); if (this.lift > 0.01) p.y += this.lift;
    cam.lookAt(T);
    this.cutting(dt, under, p.distanceTo(T)); this.capping(dt, p.distanceTo(T));
    U.uLampPos.value.copy(disp).addScaledVector(off, 1.5).y += 0.45;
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
