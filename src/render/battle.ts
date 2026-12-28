// ─────────────────────────────────────────────────────────────
// Tout ce qui se voit d'un raid : araignées, guerrières (capsule sur le
// dos, cure-dent à la patte), projectiles, toiles, marques au sol,
// barres de vie. Et la coccinelle dorée.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { WAR } from '../core/cfg';
import { TAU, clamp, lerp, lerpAngle, type V3 } from '../core/math';
import type { GameState } from '../sim/game';
import { groundAt } from '../sim/terrain';
import { FOE } from '../sim/war';
import { STRIDE, type AntSwarm } from './ants';
import { critterMat, ladyModel, wingGeo, wingMat } from './critters';
import { propMat, surf } from './gfx';
import { itemMat } from './items';
import { Builder, defMat } from './models';
import { Pool, at, lathe, profile, type P3 } from './pool';
import { LEG_STRIDE, SpiderSwarm } from './spiders';
import { halo } from './world';

const GUARD = new THREE.Color('#a82a1c');
interface Anim { x: number; z: number; gait: number; walk: number; yaw: number; dead: number; rear: number; y: number }
interface Mark { kind: number; x: number; z: number; r: number; t: number; dur: number; yaw: number; len: number }

export class BattleView {
  private readonly spiders: SpiderSwarm; private readonly anim = new Map<string, Anim>();
  private readonly caps: Pool; private readonly spears: Pool; private readonly bars: Pool; private readonly blobs: Pool; private readonly decals: Pool; private readonly alerts: Pool; private readonly webs: Pool;
  private readonly lady: THREE.Group; private readonly wings: THREE.Mesh[] = []; private readonly ladyHalo: THREE.Mesh;
  private readonly marks: Mark[] = [];
  private readonly Q = new THREE.Quaternion(); private readonly E = new THREE.Euler(); private readonly M = new THREE.Matrix4(); private readonly B = new THREE.Matrix4();

  constructor(private readonly game: GameState, scene: THREE.Scene, private readonly ants: AntSwarm) {
    this.spiders = new SpiderSwarm(scene);
    const pm = propMat(), one = (f: (b: Builder) => void) => { const b = new Builder(); f(b); return b.build(); };
    // capsule de limonade portée en bouclier
    const tin = defMat('#d8342b', { rough: 0.3, metal: 0.3, kind: 3 }), rim = defMat('#f4f0e6', { rough: 0.3, metal: 0.4 }), gold = defMat('#ffc93c', { rough: 0.3, metal: 0.4 }), wood = defMat('#e3bd84', { kind: 1, scale: 0.3, rough: 0.7 });
    this.caps = new Pool(scene, one(b => { b.at(new THREE.CylinderGeometry(0.2, 0.25, 0.05, 28), tin, 0, 0, 0); for (let i = 0; i < 21; i++) { const a = (i * TAU) / 21; b.at(new THREE.SphereGeometry(0.026, 6, 5), rim, Math.cos(a) * 0.245, -0.025, Math.sin(a) * 0.245); } const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, r = i % 2 ? 0.055 : 0.13; if (i) star.lineTo(Math.sin(a) * r, Math.cos(a) * r); else star.moveTo(0, r); } b.at(new THREE.ExtrudeGeometry(star, { depth: 0.012, bevelEnabled: false }), gold, 0, 0.026, 0, -Math.PI / 2); }), pm, { shadow: 'moving', extra: false });
    this.spears = new Pool(scene, one(b => { b.at(new THREE.CylinderGeometry(0.02, 0.024, 1.25, 8), wood, 0, 0, 0); b.at(new THREE.ConeGeometry(0.02, 0.2, 8), wood, 0, 0.72, 0); b.at(new THREE.TorusGeometry(0.03, 0.012, 6, 12), tin, 0, 0.5, 0, Math.PI / 2); }), pm, { shadow: 'moving', extra: false });
    this.bars = new Pool(scene, new THREE.PlaneGeometry(1, 0.17), surf({
      transparent: true, unlit: true, depthTest: false, decl: 'VARY vec2 vU; flat VARY vec4 vT;', vdecl: 'in vec4 iT;',
      vert: 'vU = uv; vT = iT; vec3 c = M[3].xyz; float k = length(M[0].xyz); P = c + (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * P.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * P.y) * k; M = mat4(1.);',
      frag: 'vec2 q = (vU - .5) * vec2(1., .17), d2 = abs(q) - vec2(.5 - .06, .085 - .06); float d = length(max(d2, 0.)) + min(max(d2.x, d2.y), 0.) - .06; vec3 full = mix(vec3(.8, .06, .05), vec3(.08, .55, .14), vT.y); s.col = d > -.022 ? vec3(.045, .02, .008) : vU.x < vT.x ? full * (vU.y > .55 ? 1.5 : 1.) : vec3(.12, .06, .04); alpha = (1. - smoothstep(-.006, 0., d)) * vT.a;',
    }), { order: 11 });
    this.blobs = new Pool(scene, lathe([profile(Array.from({ length: 9 }, (_, i) => { const a = (Math.PI * i) / 8 - Math.PI / 2; return [Math.max(0.0005, Math.cos(a) * 0.5), Math.sin(a) * 0.5, [1, 1, 1, 1]] as P3; }), 14, 0, 0, 0, (r, s) => 1 + 0.12 * Math.sin(s * 2.7 + r * 1.9))]), itemMat(), { shadow: 'moving' });
    // marques au sol : 0 cible ronde · 1 couloir de charge · 2 toile · 3 crème · 4 onde de choc
    [this.decals, this.alerts] = [true, false].map(depthTest => new Pool(scene, new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), surf({
      transparent: true, depthWrite: false, depthTest, offset: -3, side: THREE.DoubleSide, decl: 'VARY vec2 vU; flat VARY vec4 vT;', vdecl: 'in vec4 iT;', vert: 'vU = P.xz; vT = iT;',
      frag: `float d = length(vU), an = atan(vU.y, vU.x), k = vT.y, n = n2(vU * 5. + vT.z * 40.); int ty = int(vT.x + .5); s.rough = .8; alpha = 0.; s.col = vec3(1.);
        if (ty == 0) { float e = fwidth(d); alpha = max(smoothstep(.9 - e, .9, d) * (1. - smoothstep(1. - e, 1., d)), step(d, k) * .34 * step(d, .9)); s.col = vec3(.95, .08, .04); s.glow = vec3(.7, .05, .02) * (.6 + .4 * sin(uTime * 16.)); }
        else if (ty == 1) { float side = smoothstep(.86, .9, abs(vU.x)); float ch = step(.5, fract(vU.y * 4. - uTime * 2.5 - abs(vU.x) * .35)); alpha = max(side * .9, ch * .32) * (1. - smoothstep(.9, 1., abs(vU.y))); s.col = vec3(.95, .08, .04); s.glow = vec3(.6, .05, .02); }
        else if (ty == 2) { float sp = abs(fract(an / TAU * 9.) - .5) * d * 1.4, scal = d + .05 * cos(an * 9.) * d, rg = abs(fract(scal * 5.) - .5) / 5.; float w = .022; alpha = max(1. - smoothstep(w * .5, w, sp * .7), 1. - smoothstep(w * .5, w, rg)) * (1. - smoothstep(.8 + .15 * n, 1., d)) * k; s.col = vec3(.93, .95, 1.); }
        else if (ty == 3) { float r = .55 + .32 * n + .1 * sin(an * 7. + vT.z * 20.); float h = 1. - smoothstep(r - .25, r, d); alpha = smoothstep(.02, .25, h) * k; s.col = vec3(1., .96, .88); s.sss = .4; N = bump(N, W, h * .25 + n * .06); s.rough = .4; }
        else { float w = k; alpha = (1. - smoothstep(0., .13, abs(d - w))) * (1. - k) * .8; s.col = vec3(.95, .85, .7) * (.7 + .5 * n); }
        if (alpha < .01) discard;`,
    }), { order: 3 })) as [Pool, Pool]; // les alertes se voient à travers l'herbe
    this.webs = new Pool(scene, new THREE.SphereGeometry(1, 28, 12, 0, TAU, 0, Math.PI / 2), surf({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, decl: 'VARY vec3 vL; flat VARY vec4 vT;', vdecl: 'in vec4 iT;', vert: 'vL = P; vT = iT; P *= 1. + .05 * sin(atan(P.z, P.x) * 9.) * (1. - P.y);',
      frag: `float an = atan(vL.z, vL.x), y = acos(clamp(vL.y, 0., 1.)) / 1.5708, sp = abs(fract(an / TAU * 13. + .1 * sin(y * 9.)) - .5), rg = abs(fract((y + .035 * cos(an * 13.)) * 7.) - .5) / 7.;
        float th = max(1. - smoothstep(.03, .06, sp * (.3 + y)), 1. - smoothstep(.006, .014, rg)), veil = .16 + .22 * vn(vL * 5.); s.col = vec3(.95, .97, 1.); s.rough = .5; s.rim = .4; alpha = max(th * .95, veil) * vT.x;`,
    }), { order: 7 });
    // coccinelle dorée
    this.lady = new THREE.Group(); this.lady.add(new THREE.Mesh(ladyModel(), critterMat())); this.lady.scale.setScalar(1.35); this.lady.visible = false;
    const wg = wingGeo(1.0, 0.27), wm = wingMat();
    for (const s of [-1, 1]) { const m = new THREE.Mesh(wg, wm); m.position.set(s * 0.12, 0.3, 0.2); m.renderOrder = 6; this.lady.add(m); this.wings.push(m); }
    this.ladyHalo = halo(0, 0, 0, 2.6, '#ffc93c', 0.34); this.ladyHalo.visible = false; scene.add(this.lady, this.ladyHalo);
  }

  // tombée au combat : elle bascule, sa capsule roule à côté d'elle, puis tout s'efface
  private readonly fallen: { x: number; z: number; yaw: number; t: number }[] = [];
  fall(x: number, z: number, yaw: number) { if (this.fallen.length < 16) this.fallen.push({ x, z, yaw, t: 0 }); }
  mark(kind: number, x: number, z: number, r: number, dur: number, yaw = 0, len = r) { if (this.marks.length > 40) this.marks.shift(); this.marks.push({ kind, x, z, r, t: 0, dur, yaw, len }); }
  private a(key: string, x: number, z: number, yaw: number): Anim { let s = this.anim.get(key); if (!s) this.anim.set(key, (s = { x, z, gait: 0, walk: 0, yaw, dead: 0, rear: 0, y: 0 })); return s; }
  get ladyPos(): V3 | null { return this.lady.visible ? this.lady.position : null; }

  update(dt: number, alpha: number, time: number, cam: THREE.Vector3) {
    const W = this.game.war, a = clamp(alpha, 0, 1), k = Math.min(1, dt * 9), M = this.M, B = this.B;
    this.spiders.begin(cam); this.bars.begin(); this.caps.begin(); this.spears.begin(); this.blobs.begin(); this.decals.begin(); this.alerts.begin(); this.webs.begin();
    for (const f of W.foes) {
      if (f.state === 'rise' && f.t < 0) continue; // encore sous terre
      const x = lerp(f.prev.x, f.pos.x, a), z = lerp(f.prev.z, f.pos.z, a), s = this.a('f' + f.id, x, z, f.yaw), g = f.state === 'rise' || f.state === 'sink' ? 0 : groundAt(x, z), y = lerp(f.prev.y, f.pos.y, a) + (f.kind === 'boss' ? (s.y += (g - s.y) * Math.min(1, dt * 5)) : g), sc = FOE[f.kind].scale, mv = Math.hypot(x - s.x, z - s.z), dead = f.state === 'dead';
      s.gait += (mv / (LEG_STRIDE * sc)) * TAU; s.walk += ((mv / Math.max(dt, 1e-4) > 0.35 ? 1 : 0) - s.walk) * k; s.x = x; s.z = z; s.yaw = lerpAngle(s.yaw, f.yaw, k);
      s.dead += ((dead ? 1 : 0) - s.dead) * Math.min(1, dt * 7); s.rear += ((f.state === 'windup' || f.state === 'roar' ? 1 : 0) - s.rear) * Math.min(1, dt * 7);
      const late = dead ? clamp((f.t - (f.kind === 'boss' ? 7.5 : 1.7)) / 0.9, 0, 1) : 0, tired = f.state === 'tired';
      // battue : elle bascule sur le dos, pattes recroquevillées, puis s'efface
      this.E.set(tired ? 0.12 : 0, s.yaw, s.dead * Math.PI * 0.96, 'YXZ'); this.Q.setFromEuler(this.E);
      this.spiders.add({ x, y: y + s.dead * 0.72 * sc - (tired ? 0.16 * sc : 0), z, scale: sc * (1 - late), q: this.Q, gait: s.gait, walk: s.walk, bite: f.bite, dead: s.dead, rear: s.rear, hurt: f.hurt * (f.kind === 'boss' ? 0.4 : 1), time: time + f.id * 1.7, kind: f.kind });
      if (!dead && f.kind !== 'boss' && f.hp < f.max) this.bars.add(at(x, y + 1.15 * sc, z, 0, 0.7 + 0.25 * sc), f.hp / f.max, 0, 0, 1);
      if (f.state === 'windup') { const p = clamp(f.t / 1.15, 0, 1); if (f.next === 'slam') this.alerts.add(at(x, groundAt(x, z) + 0.07, z, 0, WAR.slamR, 1, WAR.slamR), 0, p, 0, 1); if (f.next === 'charge') { const L = 8.5; this.alerts.add(at(x + Math.sin(f.dir) * L, 0.07, z + Math.cos(f.dir) * L, f.dir, 3, 1, L), 1, p, 0, 1); } }
    }
    for (const q of W.guards) {
      const x = lerp(q.prev.x, q.pos.x, a), z = lerp(q.prev.z, q.pos.z, a), y = groundAt(x, z), s = this.a('g' + q.id, x, z, q.yaw), mv = Math.hypot(x - s.x, z - s.z), sc = 0.98;
      s.gait += (mv / (STRIDE * sc)) * TAU; s.walk += ((mv / Math.max(dt, 1e-4) > 0.3 ? 1 : 0) - s.walk) * k; s.x = x; s.z = z; s.yaw = lerpAngle(s.yaw, q.yaw, k); s.dead += ((q.ko > 0 ? 1 : 0) - s.dead) * k;
      const roll = s.dead * Math.PI * 0.9, h = y + s.dead * 0.55;
      this.ants.add({ x, y: h, z, scale: sc, yaw: s.yaw, roll, gait: s.gait, walk: s.walk, bite: q.bite, time: time + q.id * 2.1, stun: s.dead, color: GUARD });
      M.copy(at(x, h, z, s.yaw, sc)).multiply(B.makeRotationZ(-roll)); const pose = M.clone();
      this.caps.add(M.multiply(B.makeRotationX(-0.12).setPosition(0, 0.5 + Math.abs(Math.sin(s.gait)) * 0.018 * s.walk, -0.02)));
      this.spears.add(pose.multiply(new THREE.Matrix4().makeTranslation(0.3, 0.42, 0.3 + 0.35 * Math.sin(q.bite * Math.PI))).multiply(B.makeRotationX(Math.PI / 2 - 0.22)));
      if (q.ko <= 0 && q.hp < 0.98) this.bars.add(at(x, y + 1.15, z, 0, 0.9), q.hp, 1, 0, 0.95);
    }
    for (let i = this.fallen.length - 1; i >= 0; i--) {
      const f = this.fallen[i], u = (f.t += dt) / 3.2; if (u >= 1) { this.fallen.splice(i, 1); continue; }
      const k2 = Math.min(1, f.t * 5), sc = 0.98 * (1 - clamp((u - 0.72) / 0.28, 0, 1)), y = groundAt(f.x, f.z), rl = Math.min(1, f.t * 1.4), dx = Math.cos(f.yaw), dz = -Math.sin(f.yaw);
      this.ants.add({ x: f.x, y: y + 0.55 * k2 * sc, z: f.z, scale: Math.max(0.01, sc), yaw: f.yaw, roll: k2 * Math.PI * 0.94, gait: 0, walk: 0, bite: 0, time: 0, stun: 1, color: GUARD });
      this.caps.add(at(f.x + dx * (0.5 + 1.1 * rl), y + 0.05 + 0.5 * Math.abs(Math.sin(rl * 6)) * (1 - rl), f.z + dz * (0.5 + 1.1 * rl), f.yaw + rl * 7, Math.max(0.01, sc)));
    }
    for (const o of W.shots) {
      const p = clamp((o.t + a * 0.05) / o.dur, 0, 1), h = 1.2 + o.dur * 3, x = lerp(o.from.x, o.to.x, p), z = lerp(o.from.z, o.to.z, p), y = lerp(o.from.y, o.to.y, p) + 4 * h * p * (1 - p), sc = o.web ? 0.85 : 0.7;
      this.blobs.add(at(x, y, z, time * 9 + o.id, sc), 1, o.web ? 1 : 0.95, o.web ? 1.05 : 0.86);
      if (o.web) this.alerts.add(at(o.to.x, groundAt(o.to.x, o.to.z) + 0.06, o.to.z, 0, o.r, 1, o.r), 0, p, 0, 1);
    }
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]; m.t += dt; const u = m.t / m.dur;
      if (u >= 1) { this.marks.splice(i, 1); continue; }
      const v = m.kind === 4 ? u : m.kind < 2 ? u : Math.min(1, (1 - u) * 3) * Math.min(1, m.t * 8);
      this.decals.add(at(m.x, groundAt(m.x, m.z) + 0.05 + 0.004 * i, m.z, m.yaw, m.r, 1, m.len), m.kind, v, (m.x * 0.37 + m.z * 0.71) % 1, 1);
    }
    for (const b of this.game.factory.list) if (b.web > 0) { const r = b.ext * 1.42 + 0.2, s = Math.min(1, b.web); this.webs.add(at(b.cx, groundAt(b.cx, b.cz) - 0.05, b.cz, b.id, r, b.type === 'harv' ? 3.4 : 2.1 + 0.4 * b.size, r), s); }
    const L = this.game.meta.lady; this.lady.visible = this.ladyHalo.visible = !!L;
    if (L) {
      this.lady.position.set(lerp(L.prev.x, L.pos.x, a), lerp(L.prev.y, L.pos.y, a), lerp(L.prev.z, L.pos.z, a)); this.lady.rotation.set(-0.35 + 0.1 * Math.sin(time * 3), L.yaw, 0.2 * Math.sin(time * 2.1), 'YXZ'); this.ladyHalo.position.copy(this.lady.position).y += 0.3;
      this.wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.set(0, s * 0.95, s * (0.35 + 0.75 * Math.sin(time * 70))); });
    }
    this.spiders.end();
    for (const p of [this.bars, this.caps, this.spears, this.blobs, this.decals, this.alerts, this.webs]) p.flush(cam);
    if (this.anim.size > 160) for (const key of this.anim.keys()) if (key[0] === 'f' && !W.foes.some(f => 'f' + f.id === key)) this.anim.delete(key);
  }
}
