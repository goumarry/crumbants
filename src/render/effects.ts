// ─────────────────────────────────────────────────────────────
// Effets : éclats de miettes et étincelles (trajectoires calculées
// dans le shader), poussière des galeries, éboulis en chute, bloc visé,
// fève, textes flottants, radiographie.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { AREA, CW, LAYERS } from '../core/cfg';
import { type V3 } from '../core/math';
import { CAKE_H0 } from '../sim/cake';
import type { CakeSim } from '../sim/gallery';
import type { GameState } from '../sim/game';
import { tint } from './ants';
import { gfx, surf } from './gfx';
import { chunkGeo } from './chunks';
import { baseGroundAt } from '../sim/terrain';
import { beanModel } from './bean';
import { Pool, at } from './pool';
import { beam, halo } from './world';

// réserve tournante de particules : rien à mettre à jour après l'émission
class Particles {
  private readonly buf: Float32Array; private readonly ib: THREE.InstancedInterleavedBuffer; private i = 0; private lo = 1e9; private hi = -1;
  private readonly mesh: THREE.Mesh; private until = 0;
  constructor(scene: THREE.Scene, private readonly n: number, base: THREE.BufferGeometry, mat: THREE.Material) {
    const g = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal']) g.setAttribute(k, base.attributes[k]);
    g.setIndex(base.index);
    this.buf = new Float32Array(n * 16).fill(-1e3);
    this.ib = new THREE.InstancedInterleavedBuffer(this.buf, 16, 1); this.ib.setUsage(THREE.DynamicDrawUsage);
    ['iP', 'iV', 'iC', 'iF'].forEach((k, q) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.ib, 4, q * 4)));
    g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 8;
    scene.add(this.mesh);
  }
  emit(p: V3, v: V3, life: number, c: THREE.Color, size: number, now: number, floor = -1e3) {
    const o = this.i * 16;
    this.buf.set([p.x, p.y, p.z, now, v.x, v.y, v.z, life, c.r, c.g, c.b, size, floor, 0, 0, 0], o);
    this.lo = Math.min(this.lo, this.i); this.hi = Math.max(this.hi, this.i); this.i = (this.i + 1) % this.n; this.until = Math.max(this.until, now + life);
  }
  flush(now: number) {
    this.mesh.visible = now < this.until;
    if (this.hi < 0) return;
    this.ib.clearUpdateRanges(); this.ib.addUpdateRange(this.lo * 16, (this.hi - this.lo + 1) * 16); this.ib.needsUpdate = true;
    this.lo = 1e9; this.hi = -1;
  }
}
const PV = 'in vec4 iP, iV, iC, iF;';
const BILL = 'vec3 cx = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cy = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);';

export function layerColor(K: CakeSim, y: number): THREE.Color {
  const t = K.theme;
  return tint(y > LAYERS - 1.2 ? t.glaze : y < 1.5 || y > 10.3 ? t.crust : Math.abs(y - 6) < 0.6 ? t.accent : t.fill);
}

export const XRAY = ['Radiographie coupée', 'Radiographie : galeries', 'Radiographie : fourmis', 'Radiographie : galeries et fourmis'];
const RAMP = [[0.62, 0.86, 1], [0.36, 0.66, 1], [0.16, 0.42, 0.92], [0.06, 0.2, 0.66], [0.02, 0.06, 0.34]].map(c => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace));

export class Effects {
  private readonly crumbs: Particles; private readonly sparks: Particles;
  private readonly aim: THREE.Mesh; private readonly aimCol = { value: new THREE.Color() };
  private readonly feve: THREE.Group; private readonly feveBeam: THREE.Object3D; private readonly feveHalo: THREE.Object3D;
  private readonly hint: THREE.Mesh;
  private readonly beans: THREE.Group[]; private readonly buried: { K: CakeSim; m: THREE.Group; glow: THREE.Object3D }[] = [];
  private readonly air: THREE.Mesh; private readonly dust: THREE.Mesh; private readonly dustK = { value: 0 };
  private readonly texts: { el: HTMLElement; p: THREE.Vector3; t: number }[] = [];
  private readonly cells: Pool[] = []; private xt = 0; private xn = 0;
  xray = 0;
  private now = 0;

  carrier: (id: number) => { p: THREE.Vector3; q: THREE.Quaternion } | null = () => null; // pose affichée de celle qui porte la fève
  private feveOn = false; private lift = 0; private spin = 0; private readonly from = new THREE.Vector3(); private readonly fromQ = new THREE.Quaternion(); private readonly fp = new THREE.Vector3(); private readonly fq = new THREE.Quaternion(); private readonly tq = new THREE.Quaternion(); private readonly te = new THREE.Euler();
  constructor(private readonly game: GameState, scene: THREE.Scene, private readonly layer: HTMLElement) {
    this.crumbs = new Particles(scene, 700, chunkGeo(3, 1, 2.6).scale(0.11, 0.11, 0.11), surf({
      decl: 'VARY vec3 vC;', vdecl: PV, vert: `float t = uTime - iP.w, k = t / iV.w; if (k < 0. || k > 1.) P = vec3(0., -99., 0.); else {
        // chute, un rebond, puis la miette reste posée
        float g = iV.y * iV.y + 28. * max(0., iP.y - iF.x), th = (iV.y + sqrt(g)) / 14., fly = min(t, th), v2 = .34 * (14. * th - iV.y), tb = max(0., t - th), t2 = v2 / 7., b = min(tb, t2);
        vec3 at = vec3(iP.xyz + iV.xyz * fly); at.y = iP.y + iV.y * fly - 7. * fly * fly; if (t > th) at.y = iF.x + v2 * b - 7. * b * b; at.xz += iV.xz * .4 * b;
        float a = (iC.w * 17. + 3.) * (fly + b), c = cos(a), q = sin(a); mat3 r = mat3(c, q, 0., -q, c, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., c, q, 0., -q, c);
        P = at + vec3(0., .035 * iC.w, 0.) + r * P * iC.w * (1. - smoothstep(.8, 1., k)); N = r * N; } vC = iC.rgb;`,
      frag: 's.col = vC; s.rough = .85; s.sss = .2; ink = 0.;',
    }));
    const quad = new THREE.PlaneGeometry(1, 1);
    this.sparks = new Particles(scene, 700, quad, surf({
      additive: true, unlit: true, depthWrite: false, side: THREE.DoubleSide, decl: 'VARY vec3 vC; VARY vec2 vQ;', vdecl: PV,
      vert: `float t = uTime - iP.w, k = t / iV.w; vQ = position.xy * 2.; vC = iC.rgb; if (k < 0. || k > 1.) P = vec3(0., -99., 0.); else { ${BILL}
        P = iP.xyz + iV.xyz * (1. - exp(-t * 1.6)) / 1.6 + vec3(0., -1.5 * t * t, 0.) + (cx * position.x + cy * position.y) * .3 * iC.w * (1. - k); }`,
      frag: 'float d = length(vQ), g = max(0., 1. - d); float st = max(0., 1. - abs(vQ.x * vQ.y) * 14.) * g; s.col = vC * (g * g * .9 + st * .7); alpha = 1.;',
    }));
    this.aim = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.04, 1.04), surf({
      additive: true, unlit: true, depthTest: false, side: THREE.DoubleSide, uniforms: { aimCol: this.aimCol }, fdecl: 'uniform vec3 aimCol;', decl: 'VARY vec3 vL;', vert: 'vL = P / 1.04;',
      frag: 'vec3 a = abs(vL) * 2.; float e = step(1.5, step(.9, a.x) + step(.9, a.y) + step(.9, a.z)); s.col = aimCol * (e * .8 + .06) * (.75 + .25 * sin(uTime * 6.)); alpha = 1.;',
    }));
    this.aim.visible = false; this.aim.renderOrder = 9; scene.add(this.aim);
    this.beans = game.cakes.map(K => beanModel(K.index)); this.feve = new THREE.Group(); this.feve.add(...this.beans); this.feve.visible = false; scene.add(this.feve);
    this.feveBeam = beam(0, 0, 0, 30, 0.9, 0.35, '#ffa64d', 0.4); this.feveHalo = halo(0, 0.4, 0, 2, '#ffa64d', 0.2);
    scene.add(this.feveBeam, this.feveHalo);
    // halo de la fève signalée par une ouvrière : visible à travers le gâteau
    this.hint = new THREE.Mesh(quad, surf({ additive: true, unlit: true, depthTest: false, side: THREE.DoubleSide, decl: 'VARY vec2 vQ;', vert: `${BILL} vQ = position.xy * 2.; P = (cx * position.x + cy * position.y) * 4.; `, frag: 'float g = max(0., 1. - length(vQ)); s.col = vec3(1., .69, .13) * g * g * (.8 + .2 * sin(uTime * 3.3)); alpha = 1.;' }));
    this.hint.renderOrder = 9; this.hint.visible = false; scene.add(this.hint);
    for (const K of game.cakes) {
      const m = beanModel(K.index), glow = halo(0, 0, 0, 1.7, '#ffd166', 0.45);
      scene.add(m, glow); this.buried.push({ K, m, glow });
      this.cells.push(new Pool(scene, new THREE.BoxGeometry(0.9, 0.9, 0.9), surf({ transparent: true, unlit: true, depthTest: false, decl: 'flat VARY vec4 vT;', vdecl: 'in vec4 iT;', vert: 'vT = iT; vT.a *= smoothstep(1.5, 6., distance(cameraPosition, (M * vec4(P, 1.)).xyz));', frag: 's.col = vT.rgb; alpha = vT.a;' }), { order: 12 }));
    }
    // poussière de sucre en suspension dans les galeries
    const dg = new THREE.InstancedBufferGeometry(); dg.setAttribute('position', quad.attributes.position); dg.setAttribute('normal', quad.attributes.normal); dg.setIndex(quad.index);
    const seeds = new Float32Array(220 * 4).map(() => Math.random()); dg.setAttribute('iP', new THREE.InstancedBufferAttribute(seeds, 4)); dg.instanceCount = 220;
    this.dust = new THREE.Mesh(dg, surf({
      additive: true, unlit: true, uniforms: { dustK: this.dustK }, fdecl: 'uniform float dustK;', decl: 'VARY vec2 vQ; VARY float vA;', vdecl: 'in vec4 iP;',
      vert: `${BILL} const vec3 box = vec3(7., 2.8, 7.); vec3 c = uPlayer + vec3(0., .8, 0.), d = vec3(sin(uTime * .13 + iP.w * 40.), sin(uTime * .17 + iP.x * 30.) * .5, cos(uTime * .11 + iP.y * 50.)) * .4;
        vec3 q = mod(iP.xyz * box + d - c, box) - box * .5; vA = 1. - smoothstep(.3, .5, max(abs(q.x) / box.x, abs(q.z) / box.z)); vQ = position.xy * 2.; P = c + q + (cx * position.x + cy * position.y) * (.02 + .03 * iP.w);`,
      frag: 'float g = max(0., 1. - length(vQ)); s.col = vec3(1., .72, .32) * g * vA * dustK * .8; alpha = 1.;',
    }));
    this.dust.frustumCulled = false; this.dust.visible = false; this.dust.renderOrder = 8; scene.add(this.dust);
    // dehors : pollen qui flotte dans le soleil ; quand le soir tombe, un grain sur trois devient une luciole
    const ag = new THREE.InstancedBufferGeometry(); ag.setAttribute('position', quad.attributes.position); ag.setAttribute('normal', quad.attributes.normal); ag.setIndex(quad.index);
    ag.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(180 * 4).map(() => Math.random()), 4)); ag.instanceCount = 180;
    this.air = new THREE.Mesh(ag, surf({
      additive: true, unlit: true, decl: 'VARY vec2 vQ; VARY vec4 vC;', vdecl: 'in vec4 iP; uniform float uDusk;',
      vert: `${BILL} const vec3 box = vec3(44., 9., 44.); float bug = step(.66, iP.w) * smoothstep(.3, .75, uDusk), sp = mix(.16, .5, bug);
        vec3 d = vec3(uTime * .5 + sin(uTime * sp + iP.w * 40.) * 2., sin(uTime * sp * 1.3 + iP.x * 30.) * .8, cos(uTime * sp * .8 + iP.y * 50.) * 2.), c = vec3(uPlayer.x, 4.7, uPlayer.z);
        vec3 q = mod(iP.xyz * box + d - c, box) - box * .5; float e = 1. - smoothstep(.36, .5, max(abs(q.x), abs(q.z)) / box.x), tw = .5 + .5 * sin(uTime * (1.4 + iP.y) + iP.x * 40.);
        vC = mix(vec4(1., .93, .72, .34 * (1. - uDusk * .8) * (.4 + .6 * tw)), vec4(.78, 1., .22, 1.5 * smoothstep(.35, .9, tw)), bug) * vec4(1., 1., 1., e); vQ = position.xy * 2.;
        P = c + q + (cx * position.x + cy * position.y) * mix(.05 + .07 * iP.w, .5, bug);`,
      frag: 'float g = max(0., 1. - length(vQ)); s.col = vC.rgb * (g * g + 1.6 * smoothstep(.72, .9, g)) * vC.a; alpha = 1.;',
    }));
    this.air.frustumCulled = false; this.air.renderOrder = 8; scene.add(this.air);
  }

  // sol sous un point : mie, assiette, nappe
  private floorAt(p: V3) {
    const x = Math.floor(p.x), z = Math.floor(p.z), K = p.y < LAYERS + 3 ? this.game.cakeAtCell(x, z) : null;
    if (K) for (let y = Math.min(LAYERS - 1, Math.floor(p.y)); y >= 0; y--) if (K.solidAt(x, y, z)) return y + 1;
    return baseGroundAt(p.x, p.z);
  }
  burst(p: V3, c: THREE.Color, n = 14, speed = 1) {
    const floor = this.floorAt(p);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, el = Math.random() * 1.22, v = (1.2 + 2 * Math.random()) * speed;
      this.crumbs.emit(p, { x: Math.cos(a) * Math.sin(el) * v, y: Math.cos(el) * v, z: Math.sin(a) * Math.sin(el) * v }, 1 + 1.1 * Math.random(), c, 0.5 + 1.1 * Math.random() ** 2, this.now, floor);
    }
  }
  sparkle(p: V3, c: THREE.Color, n = 30, speed = 1) {
    for (let i = 0; i < n; i++) {
      const y = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - y * y), v = (1.5 + 2.5 * Math.random()) * speed;
      this.sparks.emit(p, { x: Math.cos(a) * r * v, y: y * v, z: Math.sin(a) * r * v }, 0.7 + 0.4 * Math.random(), c, 0.5 + 1.1 * Math.random(), this.now);
    }
  }
  text(s: string, p: V3, cls = '') {
    if (this.texts.length > 14) this.texts.shift()!.el.remove();
    const el = document.createElement('div'); el.className = 'float ' + cls; el.textContent = s;
    this.layer.appendChild(el);
    this.texts.push({ el, p: new THREE.Vector3(p.x, p.y, p.z), t: 0 });
  }
  setAim(h: { x: number; y: number; z: number; ok: boolean } | null) {
    this.aim.visible = !!h;
    if (h) { this.aim.position.set(h.x + 0.5, h.y + 0.5, h.z + 0.5); this.aimCol.value.set(h.ok ? 0xfff2cc : 0xff2a18); }
  }
  cycleXray() { this.xray = (this.xray + 1) % 4; this.xt = 0; if (!(this.xray & 1)) for (const c of this.cells) c.begin().flush(new THREE.Vector3()); return XRAY[this.xray]; }
  get xrayAnts() { return this.xray >= 2; }

  // cavités sous le dernier bloc plein de chaque colonne : ni les blocs intacts, ni l'air libre, ni les colonnes vidées
  private rebuildXray(k: number, cam: THREE.Vector3) {
    const K = this.game.cakes[k], P = this.cells[k].begin();
    if (K.unlocked) for (let c = 0; c < AREA; c++) {
      if (!CAKE_H0[c]) continue;
      for (let y = 0; y < K.colTop[c]; y++) {
        if (K.cake[c + y * AREA]) continue;
        const t = (y / (LAYERS - 1)) * 4, i = Math.min(3, Math.floor(t)), a = RAMP[i], b = RAMP[i + 1], f = t - i;
        P.add(at(K.cx + (c % CW) - 38.5, y + 0.5, K.cz + Math.floor(c / CW) - 38.5), a.r + (b.r - a.r) * f, a.g + (b.g - a.g) * f, a.b + (b.b - a.b) * f, 0.36 + 0.04 * t);
      }
    }
    P.flush(cam);
  }

  update(dt: number, time: number, cam: THREE.PerspectiveCamera, underground: boolean) {
    this.now = time;
    this.crumbs.flush(time); this.sparks.flush(time);
    this.dustK.value += ((underground ? 1 : 0) - this.dustK.value) * Math.min(1, dt * 2);
    this.dust.visible = this.dustK.value > 0.02; this.air.visible = this.dustK.value < 0.5 && gfx.quality > 0;
    const g = this.game;
    if (this.xray & 1 && (this.xt -= dt) <= 0) { this.xt = 0.25 / g.cakes.length; this.rebuildXray(this.xn++ % g.cakes.length, cam.position); }
    // fève enfouie : couchée dans son bloc, invisible tant qu'il n'est pas mis à nu (même si la caméra passe dans la pâte) ; puis elle luit
    let hint: V3 | null = null;
    for (const { K, m, glow } of this.buried) {
      const on = K.feve >= 0 && K.unlocked; m.visible = glow.visible = false;
      if (!on) continue;
      const p = K.wpos(K.feve), i = K.feve % CW, k = Math.floor((K.feve % AREA) / CW), y = Math.floor(K.feve / AREA);
      m.position.set(p.x - 0.1, p.y - 0.02, p.z - 0.05); m.rotation.set(0.3, K.feve * 0.37, 0.25); m.scale.setScalar(0.95);
      const open = (a: number, b: number, c: number) => i + a < 0 || i + a >= CW || k + c < 0 || k + c >= CW || y + b >= LAYERS || (y + b >= 0 && !K.cake[i + a + (k + c) * CW + (y + b) * AREA]);
      if (open(1, 0, 0) || open(-1, 0, 0) || open(0, 1, 0) || open(0, -1, 0) || open(0, 0, 1) || open(0, 0, -1)) { m.visible = glow.visible = true; glow.position.set(p.x, p.y + 0.5, p.z); }
      if (K.feveHint && !g.feveObj) hint = p;
    }
    this.hint.visible = !!hint; if (hint) this.hint.position.set(hint.x, hint.y + 0.5, hint.z);
    const o = g.feveObj; this.feve.visible = this.feveHalo.visible = !!o; this.feveBeam.visible = !!o && !o.carried;
    if (o) {
      const F = this.feve, C = o.carried ? this.carrier(o.by) : null, P = this.fp, Q = this.fq, t = this.lift;
      this.beans.forEach((m, i) => { m.visible = i === o.cake; });
      if (!this.feveOn) { F.position.set(o.pos.x, o.pos.y, o.pos.z); F.quaternion.identity(); this.feveOn = true; this.lift = 0; }
      if (C) {
        // hissée sur le dos, puis solidaire de la fourmi AFFICHÉE : elle suit chacun de ses pas, sans à-coup
        if (t === 0) { this.from.copy(F.position); this.fromQ.copy(F.quaternion); }
        this.lift = Math.min(1, t + dt / 0.45); const k = this.lift, e = k * k * (3 - 2 * k), sway = Math.sin(time * 2.6);
        P.set(0, 0.5 + 0.012 * sway, -0.3).applyQuaternion(C.q).add(C.p); Q.copy(C.q).multiply(this.tq.setFromEuler(this.te.set(0.2, Math.PI, 0.05 * sway, 'YXZ')));
        F.position.lerpVectors(this.from, P, e).y += 0.9 * Math.sin(Math.PI * e); F.quaternion.slerpQuaternions(this.fromQ, Q, e); F.scale.setScalar(1 - 0.32 * e);
      } else {
        // au sol, ou qui tombe : la simulation avance par pas, l'affichage la suit en douceur
        this.lift = 0; P.set(o.pos.x, o.pos.y + 0.08 + 0.06 * Math.sin(time * 2.2), o.pos.z); if (P.distanceTo(F.position) > 6) F.position.copy(P); else F.position.lerp(P, Math.min(1, dt * 14));
        this.spin += dt * 1.1; F.quaternion.slerp(Q.setFromEuler(this.te.set(0.08, this.spin, 0, 'YXZ')), Math.min(1, dt * 8)); F.scale.setScalar(F.scale.x + (1.15 - F.scale.x) * Math.min(1, dt * 8));
      }
      this.feveBeam.position.set(o.pos.x, o.pos.y, o.pos.z); this.feveHalo.position.copy(F.position).y += 0.4;
    } else this.feveOn = false;
    // textes : placés à l'écran, l'animation est en CSS
    const v = new THREE.Vector3();
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      if ((t.t += dt) > 1.35) { t.el.remove(); this.texts.splice(i, 1); continue; }
      const k = Math.min(1, t.t / 1.3); v.copy(t.p); v.y += 1.6 * k * (2 - k); v.project(cam);
      const hide = v.z > 1; t.el.style.transform = `translate(${((v.x + 1) * innerWidth) / 2}px, ${((1 - v.y) * innerHeight) / 2}px) translate(-50%, -50%)`; t.el.style.opacity = hide ? '0' : t.t > 0.85 ? String(1 - (t.t - 0.85) / 0.5) : '1';
    }
  }
}
