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
import { surf } from './gfx';
import { itemMat } from './items';
import { Builder, defMat } from './models';
import { Pool, at } from './pool';
import { propMat } from './gfx';
import { beam, halo } from './world';

// réserve tournante de particules : rien à mettre à jour après l'émission
class Particles {
  private readonly buf: Float32Array; private readonly ib: THREE.InstancedInterleavedBuffer; private i = 0; private lo = 1e9; private hi = -1;
  private readonly mesh: THREE.Mesh; private until = 0;
  constructor(scene: THREE.Scene, private readonly n: number, base: THREE.BufferGeometry, mat: THREE.Material) {
    const g = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal']) g.setAttribute(k, base.attributes[k]);
    g.setIndex(base.index);
    this.buf = new Float32Array(n * 12).fill(-1e3);
    this.ib = new THREE.InstancedInterleavedBuffer(this.buf, 12, 1); this.ib.setUsage(THREE.DynamicDrawUsage);
    ['iP', 'iV', 'iC'].forEach((k, q) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.ib, 4, q * 4)));
    g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 8;
    scene.add(this.mesh);
  }
  emit(p: V3, v: V3, life: number, c: THREE.Color, size: number, now: number) {
    const o = this.i * 12;
    this.buf.set([p.x, p.y, p.z, now, v.x, v.y, v.z, life, c.r, c.g, c.b, size], o);
    this.lo = Math.min(this.lo, this.i); this.hi = Math.max(this.hi, this.i); this.i = (this.i + 1) % this.n; this.until = Math.max(this.until, now + life);
  }
  flush(now: number) {
    this.mesh.visible = now < this.until;
    if (this.hi < 0) return;
    this.ib.clearUpdateRanges(); this.ib.addUpdateRange(this.lo * 12, (this.hi - this.lo + 1) * 12); this.ib.needsUpdate = true;
    this.lo = 1e9; this.hi = -1;
  }
}
const PV = 'in vec4 iP, iV, iC;';
const BILL = 'vec3 cx = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cy = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);';

export function feveGeo(): THREE.BufferGeometry {
  const B = new Builder(), china = defMat('#fff6e2', { kind: 3, rough: 0.1, glow: 0.12 }), blue = defMat('#2b5fae', { kind: 3, rough: 0.25 }), gold = defMat('#f2c64a', { rough: 0.2, metal: 0.5, glow: 0.3 });
  B.at(new THREE.SphereGeometry(0.34, 32, 18), china, 0, 0.25, 0, 0, 0, 0, 1.35, 0.72, 1);
  B.at(new THREE.TorusGeometry(0.3425, 0.0175, 8, 40).rotateX(Math.PI / 2), blue, 0, 0.25, 0, 0, 0, 0, 1.35, 1, 1);
  B.at(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 20), gold, 0, 0.49, 0);
  for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5, x = Math.cos(a) * 0.11, z = Math.sin(a) * 0.11; B.at(new THREE.ConeGeometry(0.045, 0.12, 8), gold, x, 0.56, z); B.at(new THREE.SphereGeometry(0.022, 8, 6), gold, x, 0.625, z); }
  return B.build();
}

export function layerColor(K: CakeSim, y: number): THREE.Color {
  const t = K.theme;
  return tint(y > LAYERS - 1.2 ? t.glaze : y < 1.5 || y > 10.3 ? t.crust : Math.abs(y - 6) < 0.6 ? t.accent : t.fill);
}

export const XRAY = ['Radiographie coupée', 'Radiographie : galeries', 'Radiographie : fourmis', 'Radiographie : galeries et fourmis'];
const RAMP = [[0.62, 0.86, 1], [0.36, 0.66, 1], [0.16, 0.42, 0.92], [0.06, 0.2, 0.66], [0.02, 0.06, 0.34]].map(c => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace));

export class Effects {
  private readonly crumbs: Particles; private readonly sparks: Particles;
  private readonly aim: THREE.Mesh; private readonly aimCol = { value: new THREE.Color() };
  private readonly rubble: Pool;
  private readonly feve: THREE.Group; private readonly feveBeam: THREE.Object3D; private readonly feveHalo: THREE.Object3D;
  private readonly hint: THREE.Mesh;
  private readonly buried: { K: CakeSim; m: THREE.Mesh; glow: THREE.Object3D }[] = [];
  private readonly dust: THREE.Mesh; private readonly dustK = { value: 0 };
  private readonly texts: { el: HTMLElement; p: THREE.Vector3; t: number }[] = [];
  private readonly cells: Pool[] = []; private xt = 0; private xn = 0;
  xray = 0;
  private now = 0;

  constructor(private readonly game: GameState, scene: THREE.Scene, private readonly layer: HTMLElement) {
    this.crumbs = new Particles(scene, 700, new THREE.BoxGeometry(0.09, 0.09, 0.09), surf({
      decl: 'VARY vec3 vC;', vdecl: PV, vert: `float t = uTime - iP.w, k = t / iV.w; if (k < 0. || k > 1.) P = vec3(0., -99., 0.); else {
        float a = (iC.w * 37. + 3.) * t, c = cos(a), q = sin(a); mat3 r = mat3(c, q, 0., -q, c, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., c, q, 0., -q, c);
        P = iP.xyz + iV.xyz * t + vec3(0., -7. * t * t, 0.) + r * P * iC.w * (1. - k * k * k); N = r * N; } vC = iC.rgb;`,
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
    const box = new THREE.BoxGeometry(0.96, 0.96, 0.96); box.setAttribute('col', new THREE.Float32BufferAttribute(new Float32Array(24 * 4).fill(1), 4));
    this.rubble = new Pool(scene, box, itemMat(), { shadow: 'moving' });

    const fg = feveGeo(), pm = propMat();
    this.feve = new THREE.Group(); this.feve.add(new THREE.Mesh(fg, pm)); this.feve.visible = false; scene.add(this.feve);
    this.feveBeam = beam(0, 0, 0, 30, 0.9, 0.35, '#ffa64d', 0.4); this.feveHalo = halo(0, 0.4, 0, 2, '#ffa64d', 0.35);
    scene.add(this.feveBeam, this.feveHalo);
    // halo de la fève signalée par une ouvrière : visible à travers le gâteau
    this.hint = new THREE.Mesh(quad, surf({ additive: true, unlit: true, depthTest: false, side: THREE.DoubleSide, decl: 'VARY vec2 vQ;', vert: `${BILL} vQ = position.xy * 2.; P = (cx * position.x + cy * position.y) * 4.; `, frag: 'float g = max(0., 1. - length(vQ)); s.col = vec3(1., .69, .13) * g * g * (.8 + .2 * sin(uTime * 3.3)); alpha = 1.;' }));
    this.hint.renderOrder = 9; this.hint.visible = false; scene.add(this.hint);
    for (const K of game.cakes) {
      const m = new THREE.Mesh(fg, pm), glow = halo(0, 0, 0, 1.7, '#ffd166', 0.45);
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
  }

  burst(p: V3, c: THREE.Color, n = 14, speed = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, el = Math.random() * 1.22, v = (1.2 + 2 * Math.random()) * speed;
      this.crumbs.emit(p, { x: Math.cos(a) * Math.sin(el) * v, y: Math.cos(el) * v, z: Math.sin(a) * Math.sin(el) * v }, 0.6 + 0.3 * Math.random(), c, 0.6 + 0.9 * Math.random(), this.now);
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
    this.dust.visible = this.dustK.value > 0.02;
    const g = this.game;
    this.rubble.begin();
    for (const K of g.cakes) for (const f of K.falling) {
      const c = f.crust ? tint(K.theme.glaze) : layerColor(K, f.y0);
      this.rubble.add(at(K.cx + f.i - 38.5, f.y + 0.5, K.cz + f.k - 38.5), c.r, c.g, c.b);
    }
    this.rubble.flush(cam.position);
    if (this.xray & 1 && (this.xt -= dt) <= 0) { this.xt = 0.25 / g.cakes.length; this.rebuildXray(this.xn++ % g.cakes.length, cam.position); }
    // fève enfouie : couchée dans son bloc ; elle luit quand on creuse à côté
    let hint: V3 | null = null;
    for (const { K, m, glow } of this.buried) {
      const on = K.feve >= 0 && K.unlocked; m.visible = on; glow.visible = false;
      if (!on) continue;
      const p = K.wpos(K.feve), i = K.feve % CW, k = Math.floor((K.feve % AREA) / CW), y = Math.floor(K.feve / AREA);
      m.position.set(p.x + 0.05, p.y + 0.18, p.z - 0.08); m.rotation.set(0.35, K.feve * 0.37, 0.2);
      const open = (a: number, b: number, c: number) => i + a < 0 || i + a >= CW || k + c < 0 || k + c >= CW || y + b >= LAYERS || (y + b >= 0 && !K.cake[i + a + (k + c) * CW + (y + b) * AREA]);
      if (open(1, 0, 0) || open(-1, 0, 0) || open(0, 1, 0) || open(0, -1, 0) || open(0, 0, 1) || open(0, 0, -1)) { glow.visible = true; glow.position.set(p.x, p.y + 0.5, p.z); }
      if (K.feveHint && !g.feveObj) hint = p;
    }
    this.hint.visible = !!hint; if (hint) this.hint.position.set(hint.x, hint.y + 0.5, hint.z);
    const o = g.feveObj; this.feve.visible = this.feveHalo.visible = !!o; this.feveBeam.visible = !!o && !o.carried;
    if (o) {
      const carried = o.carried;
      this.feve.position.set(o.pos.x, o.pos.y + (carried ? 0.1 : 0), o.pos.z); this.feve.rotation.y += dt * 1.6; this.feve.scale.setScalar(carried ? 0.7 : 1);
      this.feveBeam.position.set(o.pos.x, o.pos.y, o.pos.z); this.feveHalo.position.set(o.pos.x, o.pos.y + 0.4, o.pos.z);
    }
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
