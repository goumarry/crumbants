// ─────────────────────────────────────────────────────────────
// La fourmi de la joueuse : marche, escalade (parois, surplombs), saut,
// pose du modèle SUR la surface réelle, visée du bloc, morsures, vente.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { ANT_COLORS, CLIMB, FEVE_R, GRAVITY, JUMP, LAYERS, MAX_FALL, REACH, crumbColor } from '../core/cfg';
import { PI, TAU, clamp, clone, lerpAngle, wrapPi, type V3 } from '../core/math';
import type { Input } from '../input';
import { STRIDE, tint, type AntSwarm } from '../render/ants';
import type { CakeSim } from '../sim/gallery';
import type { GameState } from '../sim/game';
import { baseGroundAt, inMoveArea } from '../sim/terrain';
import type { CameraRig } from './camera';
import type { Physics } from './physics';

export interface AimHit { K: CakeSim; block: number; x: number; y: number; z: number; ok: boolean }
const STEP = 0.14; // marche franchie sans escalader
const UP = new THREE.Vector3(0, 1, 0);
const UNSTICK: [number, number, number][] = [[0, 1, 0]];
for (const el of [0.9, 0.35, -0.3]) for (let a = 0; a < 12; a++) { const n = (a * TAU) / 12; UNSTICK.push([Math.cos(n) * Math.cos(el), Math.sin(el), Math.sin(n) * Math.cos(el)]); }

export class PlayerController {
  yaw = PI;                       // cap du corps (0 = +z)
  vy = 0; grounded = false; moving = false;
  stunT = 0; climbK = 0; bite = 0;
  aim: AimHit | null = null;
  locked = false;                 // un panneau est ouvert
  biteHeld = false;
  readonly disp = new THREE.Vector3(); readonly orient = new THREE.Quaternion();
  underground = false;
  onJump = () => {};
  private cling = 0; private biteT = 0; private sellT = 0; private gait = 0; private walk = 0; private time = 0;
  private free: V3 | null = null; private readonly last = new THREE.Vector3();
  cam!: CameraRig;

  constructor(private readonly game: GameState, private readonly phys: Physics, private readonly input: Input) {
    this.teleport(game.player.pos);
  }
  teleport(p: V3) { this.disp.set(p.x, p.y, p.z); this.last.copy(this.disp); this.vy = 0; this.free = null; }
  eye(out = new THREE.Vector3()) { return out.set(0, 0.5, 0.28).applyQuaternion(this.orient).add(this.disp); }
  get load() { return this.game.player.bag / this.game.stats().cap; }

  // du gâteau plein au-dessus d'elle (un plafond) ; sur la paroi extérieure il n'y a que de l'air
  private isUnderground() {
    const p = this.game.player.pos;
    if (p.y > LAYERS || this.phys.insideCake(p.x, p.y + 0.3, p.z)) return false;
    for (let d = 0.7; d <= 3.2; d += 0.25) if (this.phys.insideCake(p.x, p.y + d, p.z)) return true;
    return false;
  }

  update(dt: number) {
    const p = this.game.player.pos;
    this.phys.gather({ x: p.x, y: p.y + 0.3, z: p.z }, 1.7);
    // à basse fréquence d'image, on avance par petits pas : jamais de passage à travers une paroi
    const n = Math.max(1, Math.ceil(dt / 0.02));
    for (let i = 0; i < n; i++) this.step(dt / n);
    this.underground = this.isUnderground();
    this.pose(dt);
  }

  private step(dt: number) {
    const st = this.game.stats(), ph = this.phys, pos = clone(this.game.player.pos), on = !this.locked && this.stunT <= 0;
    const ix = on ? this.input.moveX : 0, iz = on ? this.input.moveY : 0, cy = this.cam.moveYaw, fx = -Math.sin(cy), fz = -Math.cos(cy);
    let mx = fx * iz - fz * ix, mz = fz * iz + fx * ix;
    const ml = Math.hypot(mx, mz), sp = st.speed * Math.min(1, ml), hit = (x: number, y: number, z: number) => ph.collides(x, y, z, this.yaw);
    this.moving = ml > 0.01;
    let blocked = false;
    const okHere = ph.canWalk(pos.x, pos.z, pos.y, this.yaw);
    // le corps pivote vers la direction voulue, seulement s'il en a la place
    const want = this.cam.fp ? this.cam.fpYaw + PI : this.moving ? Math.atan2(mx, mz) : this.yaw;
    if (Math.abs(wrapPi(want - this.yaw)) > 1e-3) {
      const can = (y: number) => !ph.collides(pos.x, pos.y, pos.z, y) && (!okHere || ph.canWalk(pos.x, pos.z, pos.y, y)), ny = lerpAngle(this.yaw, want, Math.min(1, dt * (this.cam.fp ? 30 : 10)));
      if (can(ny)) this.yaw = ny;
      else for (let k = 0; k < 6; k++) { const t = lerpAngle(this.yaw, ny, ((6 - k) / 6) * 0.5); if (can(t)) { this.yaw = t; break; } }
    }
    let climbing = false;
    if (this.moving) {
      mx /= ml; mz /= ml;
      const go = (nx: number, nz: number) => {
        if (okHere && !ph.canWalk(nx, nz, pos.y, this.yaw)) return;
        if (!hit(nx, pos.y, nz)) { pos.x = nx; pos.z = nz; return; }
        // petite marche (serviette, pente) : on se pose exactement dessus
        if ((this.grounded || this.cling > 0) && !hit(nx, pos.y + STEP, nz) && !hit(pos.x, pos.y + STEP, pos.z)) {
          let lo = pos.y, hi = pos.y + STEP;
          for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (hit(nx, m, nz)) lo = m; else hi = m; }
          pos.x = nx; pos.z = nz; pos.y = hi;
          return;
        }
        blocked = true;
      };
      go(pos.x + mx * sp * dt, pos.z);
      go(pos.x, pos.z + mz * sp * dt);
      const cs = CLIMB * sp * dt;
      if (blocked) {
        // on pousse contre une paroi : on monte ; sous un surplomb, on suit la courbe en reculant
        for (const [u, b] of [[1, 0], [0.7, 0.7], [0.35, 1], [0, 1], [-0.5, 1]]) {
          const nx = pos.x - mx * cs * b, ny = pos.y + cs * u, nz = pos.z - mz * cs * b;
          if (!hit(nx, ny, nz)) { pos.x = nx; pos.y = ny; pos.z = nz; climbing = true; break; }
        }
      } else if (this.cling > 0 && !this.grounded) {
        // la surface fuit devant (arrondi d'un bord) : on avance vers elle au lieu de tomber
        for (let d = 0.04; d <= 0.45; d += 0.04) if (hit(pos.x + mx * d, pos.y, pos.z + mz * d)) { const a = Math.min(d - 0.04, cs); pos.x += mx * a; pos.z += mz * a; climbing = true; break; }
      }
      if (climbing) { this.vy = 0; this.cling = 0.25; }
    }
    this.cling = Math.max(0, this.cling - dt);
    if (climbing) this.grounded = false;
    else {
      this.vy = Math.max(-MAX_FALL, this.vy - GRAVITY * dt);
      const ny = pos.y + this.vy * dt;
      if (hit(pos.x, ny, pos.z)) {
        if (this.vy < 0) {
          let lo = ny, hi = pos.y;
          for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (hit(pos.x, m, pos.z)) lo = m; else hi = m; }
          pos.y = hi; this.grounded = true;
        }
        this.vy = 0;
      } else { pos.y = ny; this.grounded = false; }
    }
    if ((this.grounded || pos.y <= 0.001) && on && this.input.jump) { this.vy = JUMP; this.grounded = false; this.onJump(); }
    // coincée (éboulis) : elle glisse vers l'espace libre le plus proche, à vitesse bornée
    if (hit(pos.x, pos.y, pos.z)) this.unstick(pos, dt); else this.free = null;
    this.climbK += ((climbing ? 1 : 0) - this.climbK) * Math.min(1, dt * 10);
    this.stunT = Math.max(0, this.stunT - dt);
    Object.assign(this.game.player.pos, pos);
  }

  private unstick(pos: V3, dt: number) {
    const hit = (q: V3) => this.phys.collides(q.x, q.y, q.z, this.yaw);
    if (!this.free || hit(this.free)) {
      this.free = null;
      search: for (let r = 0.12; r <= 3; r += 0.12) for (const [x, y, z] of UNSTICK) {
        const q = { x: pos.x + x * r, y: pos.y + y * r, z: pos.z + z * r };
        if (q.y >= 0 && inMoveArea(q.x, q.z) && !hit(q)) { this.free = q; break search; }
      }
      if (!this.free) { pos.y += 4 * dt; return; }
    }
    const t = this.free, l = Math.hypot(t.x - pos.x, t.y - pos.y, t.z - pos.z), k = Math.min(1, (Math.max(2.5, l * 6) * dt) / Math.max(l, 1e-6));
    this.vy = 0; pos.x += (t.x - pos.x) * k; pos.y += (t.y - pos.y) * k; pos.z += (t.z - pos.z) * k;
    if (k === 1) this.free = null;
  }

  // ───── Pose : sur la surface réelle, selon sa pente ou sa paroi ─────
  private pose(dt: number) {
    const p = this.game.player.pos, s = Math.sin(this.yaw), c = Math.cos(this.yaw), fwdH = new THREE.Vector3(s, 0, c), rx = c, rz = -s, up = new THREE.Vector3(0, 1, 0), target = new THREE.Vector3(p.x, p.y, p.z), ph = this.phys;
    let wall = false;
    if (this.cling > 0) {
      const o = { x: p.x, y: p.y + 0.25, z: p.z }, q = Math.SQRT1_2; let best = 1.01;
      for (const [f, u] of [[1, 0], [q, q], [0, 1], [-q, q]]) {
        const d = { x: s * f, y: u, z: c * f }, t = ph.surfaceHit(o, d, 1);
        if (t >= 0 && t < best) { best = t; up.set(ph.hitN.x, ph.hitN.y, ph.hitN.z); target.set(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t).addScaledVector(up, 0.02); wall = true; }
      }
    }
    if (!wall) {
      const h = (f: number, r: number) => ph.surfaceY(p.x + s * f + rx * r, p.z + c * f + rz * r, p.y), a = (h(0.36, 0) - h(-0.3, 0)) / 0.66, b = (h(0, 0.22) - h(0, -0.22)) / 0.44;
      up.set(-s * a - rx * b, 1, -c * a - rz * b).normalize();
      if (!this.grounded) up.lerp(UP, 0.5).normalize();
    }
    const f = wall ? new THREE.Vector3(0, 1, 0).addScaledVector(up, -up.y) : fwdH.clone().addScaledVector(up, -fwdH.dot(up));
    if (f.lengthSq() < 1e-4) f.copy(fwdH).addScaledVector(up, -fwdH.dot(up));
    if (f.lengthSq() < 1e-4) f.set(0, 0, -1);
    f.normalize();
    const w = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, f).normalize(), up, f));
    this.orient.slerp(w, Math.min(1, dt * 12));
    this.disp.lerp(target, Math.min(1, dt * 18));
    const moved = this.disp.distanceTo(this.last); this.last.copy(this.disp);
    this.gait += (moved / STRIDE) * TAU;
    this.walk += ((moved / Math.max(dt, 1e-4) > 0.4 || this.climbK > 0.3 ? 1 : 0) - this.walk) * Math.min(1, dt * 8);
    this.time += dt; this.bite = Math.max(0, this.bite - dt * 5.5);
  }
  draw(ants: AntSwarm) {
    if (this.cam.fp) return;
    const P = this.game.player, d = this.disp;
    ants.add({
      x: d.x, y: d.y, z: d.z, scale: 1, q: this.orient, gait: this.gait, walk: this.walk, bite: this.bite, load: this.load, loadColor: tint(crumbColor(P.bagCake)), time: this.time,
      stun: Math.min(1, this.stunT), color: tint(ANT_COLORS[clamp(P.color, 0, ANT_COLORS.length - 1)]),
    });
  }

  // ───── Visée : le rayon parcourt les blocs un par un ─────
  private raycast(o: THREE.Vector3, d: THREE.Vector3): AimHit | null {
    // on saute directement à la hauteur des gâteaux
    let t = 0; if (o.y > LAYERS && d.y < 0) t = (LAYERS - o.y) / d.y; else if (o.y > LAYERS) return null;
    const px = o.x + d.x * t, py = Math.min(LAYERS - 1e-4, o.y + d.y * t), pz = o.z + d.z * t;
    let x = Math.floor(px), y = Math.floor(py), z = Math.floor(pz);
    const s = [Math.sign(d.x), Math.sign(d.y), Math.sign(d.z)], td = [Math.abs(1 / d.x), Math.abs(1 / d.y), Math.abs(1 / d.z)];
    const first = (v: number, p: number, i: number) => (s[i] > 0 ? (v + 1 - p) * td[i] : s[i] < 0 ? (p - v) * td[i] : Infinity);
    let tx = first(x, px, 0), ty = first(y, py, 1), tz = first(z, pz, 2);
    for (let n = 0; n < 700; n++) {
      if (y < 0 || y >= LAYERS + 1) return null;
      const K = y < LAYERS ? this.game.cakeAtCell(x, z) : null;
      if (K?.solidAt(x, y, z)) {
        if (!K.unlocked) return null;
        const p = this.game.player.pos;
        return { K, block: K.idxW(x, y, z), x, y, z, ok: Math.hypot(x + 0.5 - p.x, y + 0.2 - p.y, z + 0.5 - p.z) <= REACH };
      }
      if (tx < ty && tx < tz) { x += s[0]; tx += td[0]; } else if (ty < tz) { y += s[1]; ty += td[1]; } else { z += s[2]; tz += td[2]; }
    }
    return null;
  }
  updateAim() {
    const c = this.cam.camera, center = this.cam.fp || this.input.padAim > 0, ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(center ? 0 : (this.input.mx / innerWidth) * 2 - 1, center ? 0 : 1 - (this.input.my / innerHeight) * 2), c);
    this.aim = this.raycast(ray.ray.origin, ray.ray.direction);
  }

  // ───── Récolte, vente, dépôt ─────
  harvest(dt: number) {
    const g = this.game, p = g.player, me = p.pos, st = g.stats(), o = g.feveObj;
    this.biteT -= dt; this.sellT -= dt;
    if (p.bag > 0 && this.sellT <= 0) {
      const s = g.nearNest(me.x, me.z) ? null : g.factory.storeNear(me.x, me.z);
      if (g.nearNest(me.x, me.z)) { this.sellT = 0.5; const v = g.playerSell(); if (v > 0) g.emit({ type: 'sold', value: v, pos: clone(me) }); }
      else if (s) { this.sellT = 0.5; const q = g.factory.playerDeposit(s); if (q > 0) g.emit({ type: 'deposit', n: q, pos: { x: s.cx, y: 1.4, z: s.cz } }); }
    }
    if (!this.biteHeld || this.locked) return;
    if (o && !o.carried && Math.hypot(o.pos.x - me.x, o.pos.y - me.y, o.pos.z - me.z) <= FEVE_R) { g.pickupFeve(); this.biteHeld = false; return; }
    const a = this.aim;
    if (this.stunT > 0 || !a?.ok || this.biteT > 0) return;
    this.biteT = st.cooldown;
    if (p.bag >= st.cap && a.block !== a.K.feve) { g.emit({ type: 'bagFull' }); return; }
    const feve = a.block === a.K.feve, r = g.playerBite(a.K, a.block);
    this.bite = 1;
    if (r.taken > 0) {
      const dx = me.x - a.x - 0.5, dy = me.y - a.y - 0.2, dz = me.z - a.z - 0.5, l = 0.55 / (Math.hypot(dx, dy, dz) || 1), at = { x: a.x + 0.5 + dx * l, y: a.y + 0.5 + dy * l, z: a.z + 0.5 + dz * l };
      g.emit({ type: 'bite', cake: a.K.index, pos: at, n: a.y });
      for (const f of r.found) g.emit({ type: 'drop', text: f.drop.id, value: f.gain, pos: { x: at.x, y: at.y + 0.7, z: at.z } });
    }
    if (r.full && !feve) g.emit({ type: 'bagFull' });
  }
  // pose au sol à un endroit donné (développement)
  put(x: number, z: number, y = baseGroundAt(x, z) + 0.05) { Object.assign(this.game.player.pos, { x, y, z }); this.teleport(this.game.player.pos); }
}
