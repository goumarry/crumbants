// ─────────────────────────────────────────────────────────────
// La fourmi de la joueuse : marche, escalade (parois, surplombs), saut,
// pose du modèle SUR la surface réelle, visée du bloc, morsures, vente.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { ANT_COLORS, CLIMB, FEVE_R, GRAVITY, JUMP, LAYERS, MAX_FALL, REACH, crumbColor } from '../core/cfg';
import { PI, TAU, clamp, clone, lerpAngle, wrapPi, type V3 } from '../core/math';
import type { Input } from '../input';
import { STRIDE, tint, type AntSwarm } from '../render/ants';
import { gfx } from '../render/gfx';
import type { CakeSim } from '../sim/gallery';
import type { GameState } from '../sim/game';
import { baseGroundAt, inMoveArea } from '../sim/terrain';
import { FOE, type Foe } from '../sim/war';
import type { CameraRig } from './camera';
import type { Physics } from './physics';
import { along, route, type Route } from './route';

export interface AimHit { K: CakeSim; block: number; x: number; y: number; z: number; ok: boolean }
const STEP = 0.14, STEP_IN = 0.46; // marche franchie sans escalader (dans un gâteau, la mie est pleine de bosses)
const SLIDE = [0.4, -0.4, 0.75, -0.75, 1.1, -1.1]; // écarts essayés pour longer une paroi
const PUSH = 0.22; // il faut pousser franchement contre un mur pour y grimper
const UP = new THREE.Vector3(0, 1, 0);
const UNSTICK: [number, number, number][] = [[0, 1, 0]];
for (const el of [0.9, 0.35, -0.3]) for (let a = 0; a < 12; a++) { const n = (a * TAU) / 12; UNSTICK.push([Math.cos(n) * Math.cos(el), Math.sin(el), Math.sin(n) * Math.cos(el)]); }

export class PlayerController {
  yaw = PI;                       // cap du corps (0 = +z)
  vy = 0; grounded = false; moving = false;
  stunT = 0; climbK = 0; bite = 0; bites = 0; // bites : coups de mandibules donnés
  aim: AimHit | null = null;
  locked = false;                 // un panneau est ouvert
  biteHeld = false;
  readonly disp = new THREE.Vector3(); readonly orient = new THREE.Quaternion();
  underground = false;
  // galeries et tranchées : corps ramassé, on longe les parois ; on n'escalade que si l'on insiste ET que ça mène quelque part
  private slim = false; private scaling = false; private push = 0; private side = 1; private readonly from = { x: 0, z: 0 };
  onJump = () => {}; onStep = () => {}; onLand = (_v: number) => {};
  foe: Foe | null = null;         // araignée à portée de mandibules
  ride: { r: Route; t: number; dur: number } | null = null; onRide = (_end: boolean) => {}; // portée par le taxi bourdon
  private kx = 0; private kz = 0; // élan d'un coup reçu
  private debt = 0; private cling = 0; private biteT = 0; private sellT = 0; private gait = 0; private walk = 0; private time = 0;
  private free: V3 | null = null; private readonly last = new THREE.Vector3();
  cam!: CameraRig;

  constructor(private readonly game: GameState, private readonly phys: Physics, private readonly input: Input) {
    this.teleport(game.player.pos);
  }
  teleport(p: V3) { this.disp.set(p.x, p.y, p.z); this.last.copy(this.disp); this.vy = 0; this.free = null; }
  eye(out = new THREE.Vector3()) { return out.set(0, 0.5, 0.28).applyQuaternion(this.orient).add(this.disp); }
  // coup reçu : projetée à l'opposé
  knock(from: V3, force: number) { const p = this.game.player.pos, dx = p.x - from.x, dz = p.z - from.z, l = Math.hypot(dx, dz) || 1; this.kx = (dx / l) * 11 * force; this.kz = (dz / l) * 11 * force; this.vy = Math.max(this.vy, 3 + 2.5 * force); this.grounded = false; this.cling = 0; }
  get load() { return this.game.player.bag / this.game.stats().cap; }

  // du gâteau plein au-dessus d'elle (un plafond) ; sur la paroi extérieure il n'y a que de l'air
  private isUnderground() {
    const p = this.game.player.pos;
    if (p.y > LAYERS || this.phys.insideCake(p.x, p.y + 0.3, p.z)) return false;
    for (let d = 0.7; d <= 3.2; d += 0.25) if (this.phys.insideCake(p.x, p.y + d, p.z)) return true;
    return false;
  }

  // elle s'envole avec le taxi bourdon ; faux s'il ne peut pas venir la chercher (galerie, sous un objet)
  fly(b: V3): boolean {
    const a = clone(this.game.player.pos), r = this.underground || this.isUnderground() ? null : route(this.game, a, b); if (!r) return false;
    this.ride = { r, t: 0, dur: 1.6 + r.total / 62 }; this.aim = null; this.biteHeld = false; this.slim = this.scaling = false; this.onRide(false); return true;
  }
  private flight(dt: number) {
    const r = this.ride!, me = this.game.player, p = me.pos, T = r.r.total; r.t += dt;
    // démarre et se pose en douceur, vitesse constante au milieu
    const u = clamp(r.t / r.dur, 0, 1), e = 0.22, k = u < e ? (u * u) / (2 * e * (1 - e)) : u > 1 - e ? 1 - (1 - u) ** 2 / (2 * e * (1 - e)) : (u - e / 2) / (1 - e), q = along(r.r, k * T), f = along(r.r, Math.min(T, k * T + 2.5));
    p.x = q.x; p.y = q.y; p.z = q.z; me.inv = Math.max(me.inv, 0.5);
    const hx = f.x - q.x, hz = f.z - q.z; if (Math.hypot(hx, hz) > 0.3) this.yaw = lerpAngle(this.yaw, Math.atan2(hx, hz), Math.min(1, dt * 5)); this.vy = 0; this.grounded = this.moving = this.underground = false; this.stunT = 0;
    this.orient.setFromEuler(new THREE.Euler(0.25, this.yaw, 0.12 * Math.sin(r.t * 5), 'YXZ')); this.disp.set(p.x, p.y, p.z); this.last.copy(this.disp); this.time += dt; this.walk = 0.5; this.gait += dt * 7;
    if (u >= 1) { const l = r.r.pts[r.r.pts.length - 1]; this.ride = null; this.put(l.x, l.z); this.onRide(true); }
  }
  update(dt: number) {
    if (this.ride) { this.flight(dt); return; }
    const p = this.game.player.pos;
    this.phys.gather({ x: p.x, y: p.y + 0.3, z: p.z }, 1.7);
    // à basse fréquence d'image, on avance par petits pas : jamais de passage à travers une paroi
    const n = Math.max(1, Math.ceil(dt / 0.02));
    for (let i = 0; i < n; i++) this.step(dt / n);
    this.underground = this.isUnderground();
    // elle se ramasse sous un plafond, et se redresse dès qu'elle en a la place
    this.slim = this.underground || (this.slim && this.phys.collides(p.x, p.y, p.z, this.yaw));
    this.pose(dt);
  }

  private step(dt: number) {
    const st = this.game.stats(), ph = this.phys, pos = clone(this.game.player.pos), me = this.game.player, on = !this.locked && this.stunT <= 0 && me.ko <= 0;
    const ix = on ? this.input.moveX : 0, iz = on ? this.input.moveY : 0, cy = this.cam.moveYaw, fx = -Math.sin(cy), fz = -Math.cos(cy);
    let mx = fx * iz - fz * ix, mz = fz * iz + fx * ix;
    const pay = Math.min(this.debt, st.speed * dt * 0.8); this.debt -= pay;
    const ml = Math.hypot(mx, mz), sp = (st.speed * (me.slow > 0 ? 0.45 : 1) - pay / dt) * Math.min(1, ml), slim = this.slim, hit = (x: number, y: number, z: number) => ph.collides(x, y, z, this.yaw, slim);
    const tight = this.underground || (pos.y > 0.1 && pos.y < LAYERS - 0.8 && !!this.game.cakeNear(pos.x, pos.z, -1.5)), stepH = tight ? STEP_IN : STEP; if (!tight) this.scaling = this.cling > 0;
    this.moving = ml > 0.01;
    let blocked = false;
    const okHere = ph.canWalk(pos.x, pos.z, pos.y, this.yaw);
    // le corps pivote vers la direction voulue, seulement s'il en a la place
    const want = this.cam.fp ? this.cam.fpYaw + PI : this.moving ? Math.atan2(mx, mz) : this.yaw;
    if (Math.abs(wrapPi(want - this.yaw)) > 1e-3) {
      const can = (y: number) => !ph.collides(pos.x, pos.y, pos.z, y, slim) && (!okHere || ph.canWalk(pos.x, pos.z, pos.y, y)), ny = lerpAngle(this.yaw, want, Math.min(1, dt * (this.cam.fp ? 30 : 10)));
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
        if (this.grounded || this.cling > 0) for (let H = stepH; H > 0.1; H -= 0.16) if (!hit(nx, pos.y + H, nz) && !hit(pos.x, pos.y + H, pos.z)) {
          let lo = pos.y, hi = pos.y + H;
          for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (hit(nx, m, nz)) lo = m; else hi = m; }
          pos.x = nx; pos.z = nz; pos.y = hi;
          return;
        }
        blocked = true;
      };
      // le chemin compte en 3D : en montée, la hauteur gagnée se paie (une paroi se grimpe à 70 % de sa vitesse)
      const x0 = pos.x, y0 = pos.y, z0 = pos.z, D = sp * dt; let f = 1, used = 0;
      for (let k = 0; ; k++) {
        pos.x = x0; pos.y = y0; pos.z = z0; blocked = false;
        go(pos.x + mx * D * f, pos.z); go(pos.x, pos.z + mz * D * f);
        const up = pos.y - y0, L = Math.hypot(pos.x - x0, up, pos.z - z0); if (up < 1e-4) break;
        used = L / (1 - (1 - CLIMB) * (up / L)); if (used <= D * 1.03 || k > 3) break;
        f *= Math.max(0.25, D / used);
      }
      if (tight) {
        // bloquée de face : on longe la paroi du côté où elle fuit
        const L = Math.hypot(pos.x - x0, pos.z - z0);
        if (blocked && !this.scaling && L < D * 0.6) {
          const keep = { ...pos };
          for (const w of SLIDE) {
            const a = w * this.side, c = Math.cos(a), s = Math.sin(a), l = D * Math.max(0.55, c); pos.x = x0; pos.y = y0; pos.z = z0; blocked = false;
            go(x0 + (mx * c + mz * s) * l, z0 + (mz * c - mx * s) * l);
            if (!blocked) { if (w < 0) this.side = -this.side; break; }
          }
          if (blocked) Object.assign(pos, keep);
          else used = Math.hypot(pos.x - x0, pos.y - y0, pos.z - z0);
        }
        this.push = blocked && Math.hypot(pos.x - x0, pos.z - z0) < D * 0.35 ? this.push + dt : Math.max(0, this.push - dt * 3);
        if (!blocked && this.grounded) this.scaling = false;
        else if (!this.scaling && this.push > PUSH) { this.push = -0.3; if (this.exit(pos, mx, mz)) { this.scaling = true; this.from.x = pos.x; this.from.z = pos.z; } }
        else if (this.scaling && (this.from.x - pos.x) * mx + (this.from.z - pos.z) * mz > 2) { this.scaling = false; this.push = -0.6; }
      } else { this.from.x = pos.x; this.from.z = pos.z; this.push = 0; }
      // une marche franche dépasse le pas : elle se paie sur les suivants
      if (used > D * 1.03) { this.debt += used - D; if (this.debt > D * 4) this.debt = D * 4; }
      const cs = CLIMB * Math.max(0, D - used);
      if (blocked && tight && !this.scaling) { /* un mur, sans issue au-dessus : on reste au sol */ }
      else if (blocked) {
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
    if (this.kx || this.kz) {
      const nx = pos.x + this.kx * dt, nz = pos.z + this.kz * dt;
      if (!hit(nx, pos.y + 0.05, nz) && ph.canWalk(nx, nz, pos.y, this.yaw)) { pos.x = nx; pos.z = nz; } else this.kx = this.kz = 0;
      const f = Math.max(0, 1 - dt * 5); this.kx *= f; this.kz *= f; if (Math.abs(this.kx) + Math.abs(this.kz) < 0.3) this.kx = this.kz = 0;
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
          pos.y = hi; if (!this.grounded && this.vy < -5) this.onLand(-this.vy); this.grounded = true;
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

  // En grimpant ici, arrive-t-on quelque part (un rebord, le ciel) ? On escalade d'abord en pensée.
  private exit(p: V3, mx: number, mz: number): boolean {
    let { x, y, z } = p; const D = 0.3, hit = (a: number, b: number, c: number) => this.phys.collides(a, b, c, this.yaw, this.slim), roof = () => { for (let d = 0.7; y + d < LAYERS; d += 0.4) if (this.phys.insideCake(x, y + d, z)) return true; return false; };
    for (let k = 0; k < 48; k++) {
      let back = (p.x - x) * mx + (p.z - z) * mz; if (back > 1.7) return false;
      while (back > 0.01 && !hit(x + mx * 0.1, y, z + mz * 0.1)) { x += mx * 0.1; z += mz * 0.1; back -= 0.1; } // la paroi se creuse : on s'en rapproche
      if (y > p.y + 0.35 && back < 0.05 && !hit(x + mx * D * 1.4, y, z + mz * D * 1.4)) return true;
      if (y > p.y + 0.5 && !roof()) return true;
      let ok = false;
      for (const [u, b] of [[1, 0], [0.7, 0.7], [0.35, 1], [0, 1]]) if (!hit(x - mx * D * b, y + D * u, z - mz * D * b)) { x -= mx * D * b; y += D * u; z -= mz * D * b; ok = true; break; }
      if (!ok) return false;
    }
    return false;
  }

  private unstick(pos: V3, dt: number) {
    const hit = (q: V3) => this.phys.collides(q.x, q.y, q.z, this.yaw, this.slim);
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
      // le nez contre un mur : le modèle recule un peu, sa tête n'entre pas dans la mie
      if (this.slim) { const t = ph.ray(p.x, p.y + 0.28, p.z, s, 0, c, 0.6); if (t >= 0) target.addScaledVector(fwdH, -Math.max(0, 0.58 - t) * 0.8); }
    }
    const f = wall ? new THREE.Vector3(0, 1, 0).addScaledVector(up, -up.y) : fwdH.clone().addScaledVector(up, -fwdH.dot(up));
    if (f.lengthSq() < 1e-4) f.copy(fwdH).addScaledVector(up, -fwdH.dot(up));
    if (f.lengthSq() < 1e-4) f.set(0, 0, -1);
    f.normalize();
    const w = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, f).normalize(), up, f));
    this.orient.slerp(w, Math.min(1, dt * 12));
    this.disp.lerp(target, Math.min(1, dt * 18));
    const moved = this.disp.distanceTo(this.last); this.last.copy(this.disp);
    const g0 = Math.floor(this.gait / PI); this.gait += (moved / STRIDE) * TAU; if (Math.floor(this.gait / PI) !== g0 && (this.grounded || this.climbK > 0.3)) this.onStep();
    this.walk += ((moved / Math.max(dt, 1e-4) > 0.4 || this.climbK > 0.3 ? 1 : 0) - this.walk) * Math.min(1, dt * 8);
    this.time += dt; this.bite = Math.max(0, this.bite - dt * 5.5);
  }
  draw(ants: AntSwarm) {
    if (this.cam.fp) return;
    const P = this.game.player, d = this.disp;
    ants.add({
      x: d.x, y: d.y, z: d.z, scale: 1, q: this.orient, gait: this.gait, walk: this.walk, bite: this.bite, load: this.load, loadColor: tint(crumbColor(P.bagCake)), time: this.time,
      stun: P.ko > 0 ? 1 : Math.min(1, this.stunT), color: tint(ANT_COLORS[clamp(P.color, 0, ANT_COLORS.length - 1)]), hat: P.hat,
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
    let inside = this.phys.insideCake(o.x, o.y, o.z); // caméra dans la pâte : on vise la première paroi APRÈS le vide
    for (let n = 0; n < 700; n++) {
      if (y < 0 || y >= LAYERS + 1) return null;
      const K = y < LAYERS ? this.game.cakeAtCell(x, z) : null;
      const full = !!K?.solidAt(x, y, z), cut = full && this.cam.cutAt(x + 0.5, y + 0.5, z + 0.5);
      if (!full || cut) inside = false;
      if (K && full && !cut && !inside) { // ce qui est percé se vise au travers
        if (!K.unlocked) return null;
        const p = this.game.player.pos;
        return { K, block: K.idxW(x, y, z), x, y, z, ok: Math.hypot(x + 0.5 - p.x, y + 0.2 - p.y, z + 0.5 - p.z) <= REACH };
      }
      if (tx < ty && tx < tz) { x += s[0]; tx += td[0]; } else if (ty < tz) { y += s[1]; ty += td[1]; } else { z += s[2]; tz += td[2]; }
    }
    return null;
  }
  // Au doigt : le meilleur bloc à portée, devant elle, un peu vers le haut ou le bas selon la caméra
  private autoAim(): AimHit | null {
    const p = this.game.player.pos, K = this.game.cakeNear(p.x, p.z, 4), old = this.aim; if (!K?.unlocked) return null;
    const pitch = this.cam.fp ? this.cam.fpPitch : clamp(0.35 - this.cam.pitch, -0.9, 0.7), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), R = Math.floor(REACH), X = Math.floor(p.x), Y = Math.floor(p.y + 0.3), Z = Math.floor(p.z); let best: AimHit | null = null, bs = 1e9;
    for (let y = Math.max(0, Y - 2); y <= Math.min(LAYERS - 1, Y + 3); y++) for (let z = Z - R; z <= Z + R; z++) for (let x = X - R; x <= X + R; x++) {
      if (!K.solidAt(x, y, z)) continue;
      const dx = x + 0.5 - p.x, dy = y + 0.5 - p.y - 0.4, dz = z + 0.5 - p.z, d = Math.hypot(dx, dy, dz); if (Math.hypot(dx, y + 0.2 - p.y, dz) > REACH) continue;
      if (K.solidAt(x + 1, y, z) && K.solidAt(x - 1, y, z) && K.solidAt(x, y, z + 1) && K.solidAt(x, y, z - 1) && K.solidAt(x, y + 1, z)) continue;
      const s = d - 1.5 * (dx * fx + dz * fz + dy * pitch) / Math.max(0.6, d) - (old?.x === x && old.y === y && old.z === z ? 0.35 : 0);
      if (s < bs) { bs = s; best = { K, block: K.idxW(x, y, z), x, y, z, ok: true }; }
    }
    return best;
  }
  // toucher bref : une bouchée à cet endroit
  tap(x: number, y: number) { this.input.mx = x; this.input.my = y; this.tapT = 0.2; }
  private tapT = 0;
  updateAim() {
    if (this.input.touch && this.tapT <= 0) {
      if (this.cam.fp) { const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(), this.cam.camera); this.aim = this.raycast(ray.ray.origin, ray.ray.direction); if (this.aim?.ok) return; }
      this.aim = this.autoAim(); return;
    }
    const c = this.cam.camera, center = (this.cam.fp && this.tapT <= 0) || this.input.padAim > 0, ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(center ? 0 : (this.input.mx / innerWidth) * 2 - 1, center ? 0 : 1 - (this.input.my / innerHeight) * 2), c);
    this.aim = this.raycast(ray.ray.origin, ray.ray.direction);
    if (gfx.cap >= 0 && !this.aim?.ok) { const a = this.autoAim(); this.aim = a?.ok ? a : null; } // caméra dans la pâte : on vise ce qui est devant la fourmi
  }

  // l'araignée la plus proche, devant elle de préférence
  private findFoe() {
    const p = this.game.player.pos; let best: Foe | null = null, bd = 1e9;
    for (const f of this.game.war.foes) {
      if (!f.out) continue;
      const R = FOE[f.kind].radius + 1.9, dx = f.pos.x - p.x, dz = f.pos.z - p.z, d = Math.hypot(dx, dz);
      if (d > R || Math.abs(f.pos.y - p.y) > 2.4 + FOE[f.kind].scale * 0.4) continue;
      const s = d - FOE[f.kind].radius + 0.5 * Math.abs(wrapPi(Math.atan2(dx, dz) - this.yaw)); if (s < bd) { bd = s; best = f; }
    }
    return best;
  }
  // ───── Récolte, vente, dépôt ─────
  harvest(dt: number) {
    if (this.ride) return;
    const g = this.game, p = g.player, me = p.pos, st = g.stats(), o = g.feveObj;
    this.biteT -= dt; this.sellT -= dt;
    this.foe = p.ko > 0 ? null : this.findFoe();
    const L = g.meta.lady; if (L && p.ko <= 0 && Math.hypot(L.pos.x - me.x, L.pos.y - me.y - 0.4, L.pos.z - me.z) < 1.9) g.meta.catchLady();
    if (p.ko > 0) return;
    if (p.bag > 0 && this.sellT <= 0) {
      const s = g.nearNest(me.x, me.z) ? null : g.factory.storeNear(me.x, me.z);
      if (g.nearNest(me.x, me.z)) { this.sellT = 0.5; const v = g.playerSell(); if (v > 0) g.emit({ type: 'sold', value: v, pos: clone(me) }); }
      else if (s) { this.sellT = 0.5; const q = g.factory.playerDeposit(s); if (q > 0) g.emit({ type: 'deposit', n: q, pos: { x: s.cx, y: 1.4, z: s.cz } }); }
    }
    this.tapT = Math.max(0, this.tapT - dt); if (!(this.biteHeld || this.tapT > 0) || this.locked) return;
    if (o && !o.carried && Math.hypot(o.pos.x - me.x, o.pos.y - me.y, o.pos.z - me.z) <= FEVE_R) { g.pickupFeve(); this.biteHeld = false; return; }
    if (this.foe && this.stunT <= 0) {
      if (this.biteT > 0) return;
      const f = this.foe; this.biteT = Math.max(0.16, st.cooldown); this.bite = 1; this.bites++;
      g.war.hit(f, g.war.playerHit(), 'me', p.id);
      if (!this.moving && !this.cam.fp) this.yaw = Math.atan2(f.pos.x - me.x, f.pos.z - me.z);
      return;
    }
    const a = this.aim;
    if (this.stunT > 0 || !a?.ok || this.biteT > 0) return;
    this.biteT = st.cooldown; this.tapT = 0;
    if (p.bag >= st.cap && a.block !== a.K.feve) { g.emit({ type: 'bagFull' }); return; }
    const feve = a.block === a.K.feve, r = g.playerBite(a.K, a.block);
    this.bite = 1; this.bites++;
    if (r.taken > 0) {
      const dx = me.x - a.x - 0.5, dy = me.y - a.y - 0.2, dz = me.z - a.z - 0.5, l = 0.55 / (Math.hypot(dx, dy, dz) || 1), at = { x: a.x + 0.5 + dx * l, y: a.y + 0.5 + dy * l, z: a.z + 0.5 + dz * l };
      g.emit({ type: 'bite', cake: a.K.index, pos: at, n: a.y, value: r.combo });
      for (const f of r.found) g.emit({ type: 'drop', text: f.drop.id, value: f.gain, pos: { x: at.x, y: at.y + 0.7, z: at.z } });
    }
    if (r.full && !feve) g.emit({ type: 'bagFull' });
  }
  // pose au sol à un endroit donné (développement)
  put(x: number, z: number, y = baseGroundAt(x, z) + 0.05) { Object.assign(this.game.player.pos, { x, y, z }); this.teleport(this.game.player.pos); }
}
