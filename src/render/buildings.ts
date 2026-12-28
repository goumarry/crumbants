// ─────────────────────────────────────────────────────────────
// Bâtiments, tapis, objets transportés, câbles électriques, guichets
// du nid et personnel des machines. Rien n'est créé par bâtiment :
// chaque pièce de modèle est un « Pool » instancié.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { FX, ITEM_TYPES, NEST_DOCKS, STORE_MAX, crumbColor, type BuildType, type ItemType } from '../core/cfg';
import { TAU, clamp, lerp, lerpAngle, type V3 } from '../core/math';
import { Building, DX, DZ, Factory, hasInputs, hasOutput, isBig } from '../sim/factory';
import type { GameState } from '../sim/game';
import { groundAt } from '../sim/terrain';
import { tint, type AntSwarm } from './ants';
import { glassMat, markShadows, propMat, solidMat, surf } from './gfx';
import { itemGeo, itemMat } from './items';
import { Builder, defMat, geo, hasGeo, marker } from './models';
import { BAG_DOWN, BAG_UP, BAG_Y, cannonBag, cannonBase, cannonTop } from './cannon';
import { Pool, at } from './pool';
import type { World } from './world';

export const yawOf = (dir: number) => (-dir * Math.PI) / 2;
const JIB_ROOT = 0.3, JIB_BAY = 0.9, JIB_Z = 13.75, CABLE_H = 13.55, AXLE = 1;
const TILT = 0.32, SLIDE = 2.2;   // rampe des guichets
export const OPERATOR = new THREE.Color('#f5841f');

// tapis intégrés aux machines (sortie vers −z) : sortie, puis entrées gauche, droite, arrière
const PORTS: [number, number, number][] = [[0, -1, 0], [-1, 0, -Math.PI / 2], [1, 0, Math.PI / 2], [0, 1, 0]];
export const portsOf = (t: BuildType): [number, number, number][] => (t === 'harv' ? [[-0.5, -0.5, 0]] : hasInputs(t) ? PORTS : isBig(t) ? PORTS.slice(0, 1) : []);

// ───── Flèches d'entrée (rouges) et de sortie (vertes) ─────
export function arrowGeo() {
  const s = new THREE.Shape([[-0.09, 0.2], [0.09, 0.2], [0.09, 0], [0.24, 0], [0, -0.28], [-0.24, 0], [-0.09, 0]].map(([x, z]) => new THREE.Vector2(x, -z)));
  return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, 0, 0);
}
let _arrow: THREE.ShaderMaterial | null = null;
export const arrowMat = () => (_arrow ??= surf({
  decl: 'VARY vec3 vT; VARY float vUp;', vdecl: 'in vec4 iT;', vert: 'P.z -= (sin(uTime * 4.) * .5 + .5) * .08; vT = iT.rgb; vUp = N.y;', side: THREE.DoubleSide,
  frag: 's.col = vT * (vUp > .5 ? 1. : .6); s.glow = vT * .3; s.rough = .5;',
}));
const GREEN = new THREE.Color('#0fbf2c'), RED = new THREE.Color('#e8140c');
// flèches d'une machine, en repère local : (x, z, orientation, sortie ?)
export function portArrows(t: BuildType): [number, number, number, boolean][] {
  const R = 0.8 + 1.05 * (isBig(t) ? 1 : t === 'wheel' || t === 'harv' || t === 'cream' ? 0.5 : 0), l: [number, number, number, boolean][] = [], p = portsOf(t);
  if (hasOutput(t)) l.push(p.length ? [p[0][0], p[0][1] - 0.85, 0, true] : [0, -R, 0, true]);
  if (hasInputs(t)) l.push([R, 0, Math.PI / 2, false], [-R, 0, -Math.PI / 2, false], [0, R, 0, false]);
  return l;
}

// ───── Bande de tapis : caoutchouc et une flèche par case qui avance avec les objets ─────
// iT : x alimentée · y longueur en uv (1 droit, π/4 virage) · z raccord sans flèche
const bandMat = () => surf({
  side: THREE.DoubleSide, decl: 'VARY vec2 vUv; flat VARY vec3 vT;', vdecl: 'in vec4 iT; in vec4 extra; ', vert: 'vUv = extra.xy / 255.; vT = iT.xyz;',
  fdecl: 'uniform float uBelt; float fill(float d) { float w = fwidth(d) * .75; return 1. - smoothstep(-w, w, d); }', uniforms: { uBelt },
  frag: `float on = vT.x, t = (1. - vUv.y) / vT.y, u = vUv.x - .5, au = abs(u), mv = on * uBelt;
    float s0 = fract(vUv.y * 8. + mv * 8.), groove = smoothstep(0., .08, s0) * (1. - smoothstep(.12, .2, s0));
    vec3 col = vec3(.026, .023, .023) * (1. - .18 * groove);
    float tt = fract(t - mv), d = min(max(au - .075, max(.2 - tt, tt - .56)), max(tt - .84, max(.5 - tt, au - .25 * (.84 - tt) / .34)));
    float body = fill(d) * (1. - vT.z), edge = fill(d - .03) * (1. - vT.z); vec3 ac = on > .5 ? vec3(1., .64, .05) : vec3(.26, .24, .21);
    col = mix(mix(col, vec3(.007, .005, .004), edge * .5), ac, body * .5) * mix(.45, 1., on);
    s.col = col * (1. - smoothstep(.44, .5, au) * .4); s.rough = mix(.8, .45, body * .5); s.spec = .3; s.glow = ac * body * .05 * on;`,
});
const uBelt = { value: 0 };

interface Anim { yaw: number; trolley: number; rot: number; pitch: number }
interface Slide { t: number; type: ItemType; spin: number; cake: number }

export class BuildingsView {
  // pièces fixes (refaites seulement quand la construction change)
  private readonly stat: Record<string, Pool> = {};
  private readonly dyn: Record<string, Pool> = {};
  private readonly items = {} as Record<ItemType, Pool>;
  private readonly anims = new Map<number, Anim>();
  private readonly flash = new Map<number, number>();
  private readonly portItems: { b: Building; dx: number; dz: number; s: number; type: ItemType; cake: number }[] = [];
  private readonly slides: Slide[][] = NEST_DOCKS.map(() => []);
  private readonly docks: { x: number; y: number; z: number; yaw: number; m: THREE.Matrix4 }[];
  private key = ''; private cables: THREE.Mesh | null = null; private lodT = 0;
  showArrows = false;
  private readonly T = new THREE.Matrix4(); private readonly B = new THREE.Matrix4();

  constructor(private readonly game: GameState, private readonly scene: THREE.Scene, private readonly world: World, private readonly ants: AntSwarm) {
    const pm = propMat(), S = (n: string, dist = 26) => { this.stat[n] = new Pool(scene, geo(n), pm, { far: hasGeo(n + '~far') ? geo(n + '~far') : null, dist, shadow: 'static', extra: false }); };
    for (const n of ['belt_frame_s', 'belt_frame_l', 'belt_frame_r', 'belt_frame_sl', 'belt_frame_sr', 'belt_frame_slr']) S(n, 13);
    for (const n of ['crane_base', 'wheel_base', 'store_base', 'comp_base', 'oven_base', 'deco_base']) {
      S(n);
      if (hasGeo(n + '~glass')) this.stat[n + '~glass'] = new Pool(scene, geo(n + '~glass'), glassMat(), { order: 5, extra: false });
    }
    this.stat.cream_base = new Pool(scene, cannonBase(), pm, { shadow: 'static', extra: false });
    const bm = bandMat();
    for (const n of ['s', 'l', 'r']) this.stat['band_' + n] = new Pool(scene, geo('belt_band_' + n), bm);
    const D = (n: string, g: THREE.BufferGeometry, m: THREE.Material = pm, far?: string) => { this.dyn[n] = new Pool(scene, g, m, { far: far && hasGeo(far) ? geo(far) : null, dist: 24, shadow: m === pm ? 'moving' : null, extra: m !== pm && m !== glassMat(), order: m === glassMat() ? 5 : 0 }); };
    for (const n of ['crane_top', 'crane_jib_bay', 'crane_jib_tip', 'crane_trolley', 'wheel_rotor', 'wheel_bulb', 'comp_press', 'oven_glow', 'deco_cherry']) {
      D(n, geo(n), pm, n + '~far');
      if (hasGeo(n + '~glass')) D(n + '~glass', geo(n + '~glass'), glassMat());
    }
    D('cream_top', cannonTop()); D('cream_bag', cannonBag());
    const one = (g: THREE.BufferGeometry, m: number) => new Builder().add(g, new THREE.Matrix4(), m).build();
    D('hook', one(new THREE.TorusGeometry(0.05, 0.015, 8, 20).rotateX(Math.PI / 2), defMat('#f2c21c', { rough: 0.4 })));
    D('cable', one(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), defMat('#3a3836', { metal: 0.6, rough: 0.4 })));
    D('tie', one(new THREE.CylinderGeometry(0.028, 0.028, 1, 6), defMat('#b9c0c8', { metal: 0.6, rough: 0.35 })));
    this.dyn.store_pile = new Pool(scene, geo('store_pile'), surf({
      side: THREE.DoubleSide, decl: 'VARY vec3 vT, vO;', vdecl: 'in vec4 iT; in vec2 mat;', vert: 'vT = iT.rgb * mix(.6, 1., mat.y); vO = (M * vec4(P, 1.)).xyz;',
      frag: 'float g = vn(vO * 16.); s.col = vT * (.75 + .4 * g); s.rough = .9; s.sss = .1; N = bump(N, W, g * .02);',
    }), { far: geo('store_pile~far'), dist: 20 });
    this.dyn.arrow = new Pool(scene, arrowGeo(), arrowMat());
    for (const t of ITEM_TYPES) this.items[t] = new Pool(scene, itemGeo(t), itemMat(), { far: itemGeo(t, true), dist: 9, shadow: 'moving' });

    // guichets : tunnel de terre, rampe qui plonge sous le nid et se fond dans le noir
    this.docks = NEST_DOCKS.map(d => { const x = d.x + 0.5, z = d.z + 0.5, y = groundAt(x, z), yaw = Math.atan2(d.ox, d.oz); return { x, y, z, yaw, m: at(x, y, z, yaw).clone() }; });
    for (const n of ['dock_mound', 'dock_stones', 'dock_frame', 'dock_lantern', 'dock_floor']) if (hasGeo(n)) {
      const p = new Pool(scene, geo(n), solidMat(), { shadow: 'static', extra: false });
      for (const d of this.docks) p.add(d.m);
      p.flush(new THREE.Vector3());
    }
    const veil = new Pool(scene, new THREE.PlaneGeometry(1.25, 0.8), surf({ transparent: true, unlit: true, side: THREE.DoubleSide, frag: 's.col = vec3(.003, .001, .0005); alpha = .42;' }), { order: 6, extra: false });
    for (const d of this.docks) for (let k = 0; k < 4; k++) veil.add(this.T.copy(d.m).multiply(this.B.makeTranslation(0, 0.38, -0.95 - k * 0.4)));
    veil.flush(new THREE.Vector3());
  }

  // ───── Forme d'un tapis selon ce qui l'alimente ─────
  private shape(b: Building): [number, number] {
    const f = this.game.factory, dx = DX[b.dir], dz = DZ[b.dir];
    const feeds = (x: number, z: number) => { const n = f.at(x, z); if (!n || !hasOutput(n.type)) return false; const [ox, oz] = n.outCell(); return ox === b.x && oz === b.z; };
    const back = feeds(b.x - dx, b.z - dz), left = feeds(b.x + dz, b.z - dx), right = feeds(b.x - dz, b.z + dx);
    if (!back && left !== right) return [left ? -1 : 1, 0];
    return [0, (left ? 1 : 0) | (right ? 2 : 0)];
  }

  private rebuild() {
    const f = this.game.factory, S = this.stat, m = this.T, cells: [number, number][] = [], grown: [number, number][] = [];
    for (const k in S) S[k].begin();
    for (const d of this.docks) {
      // tapis du guichet puis trois tapis de rampe
      for (let k = -1; k < 3; k++) {
        if (k < 0) m.copy(d.m).multiply(this.B.makeScale(0.92, 1, 1));
        else m.copy(d.m).multiply(this.B.makeTranslation(0, -(k + 0.5) * Math.sin(TILT) - 0.02, -0.5 - (k + 0.5) * Math.cos(TILT))).multiply(this.B.makeRotationX(-TILT)).multiply(this.B.makeScale(0.92, 1, 1));
        S.belt_frame_s.add(m); S.band_s.add(m, 1, 1, 0);
      }
    }
    for (const b of f.list) {
      cells.push(...Factory.cells(b.x, b.z, b.size));
      if (b.type !== 'belt') grown.push(...Factory.cells(b.x - 1, b.z - 1, b.size + (b.size === 3 ? 0 : 2)), ...(b.size === 3 ? ring(b.x, b.z) : []));
      const y = groundAt(b.cx, b.cz), yaw = yawOf(b.dir), on = b.powered ? 1 : 0;
      if (b.type === 'belt') {
        const [c, open] = this.shape(b), nb = f.at(b.x + DX[b.dir], b.z + DZ[b.dir]);
        m.copy(at(b.cx, y, b.cz, yaw));
        S[c < 0 ? 'band_l' : c > 0 ? 'band_r' : 'band_s'].add(m, on, c ? Math.PI / 4 : 1, 0);
        S[c < 0 ? 'belt_frame_l' : c > 0 ? 'belt_frame_r' : ['belt_frame_s', 'belt_frame_sl', 'belt_frame_sr', 'belt_frame_slr'][open]].add(m);
        // entre par le côté dans un autre tapis (jonction en T) : un bout de bande comble le vide
        if (nb?.type === 'belt' && (nb.dir & 1) !== (b.dir & 1)) S.band_s.add(m.multiply(this.B.makeScale(1, 0.98, 0.13).setPosition(0, 0, -0.56)), on, 1, 1);
        continue;
      }
      const base = { harv: 'crane_base', wheel: 'wheel_base', store: 'store_base', comp: 'comp_base', oven: 'oven_base', deco: 'deco_base', cream: 'cream_base' }[b.type];
      m.copy(at(b.cx, y, b.cz, yaw));
      S[base].add(m); S[base + '~glass']?.add(m);
      portsOf(b.type).forEach(([px, pz, py], i) => {
        const t = new THREE.Matrix4().copy(m).multiply(at(px, 0, pz, py));
        S.belt_frame_s.add(t); S.band_s.add(t, on && f.portLinked(b, i) ? 1 : 0, 1, 0); // en marche s'il est alimenté ET branché
      });
    }
    this.world.setOccupied(cells, grown);
    this.buildCables();
    markShadows();
    this.lodT = 0;
  }

  // ───── Câbles : de la dynamo de chaque roue aux machines qu'elle alimente (un par rangée de tapis) ─────
  private buildCables() {
    const f = this.game.factory, seen = new Set<number>(), targets: [Building, Building][] = [], ids = new Map(f.list.map(b => [b.id, b]));
    if (this.cables) { this.scene.remove(this.cables); this.cables.geometry.dispose(); this.cables = null; }
    for (const b of f.list) {
      const w = ids.get(b.source);
      if (!w || seen.has(b.id)) continue;
      if (b.type !== 'belt') { targets.push([w, b]); continue; }
      const stack = [b]; seen.add(b.id);
      let best = b, bd = Infinity;
      while (stack.length) {
        const c = stack.pop()!, d = (c.x - w.x) ** 2 + (c.z - w.z) ** 2;
        if (d < bd) { bd = d; best = c; }
        for (let q = 0; q < 4; q++) { const n = f.at(c.x + DX[q], c.z + DZ[q]); if (n?.type === 'belt' && n.source === w.id && !seen.has(n.id)) { seen.add(n.id); stack.push(n); } }
      }
      targets.push([w, best]);
    }
    if (!targets.length) return;
    const B = new Builder(), wire = defMat('#2a2420', { rough: 0.35, kind: 3 }), copper = defMat('#c77a3a', { rough: 0.35, metal: 0.4 });
    for (const [w, b] of targets) {
      const [sx, sz] = [w.cx + Math.cos(yawOf(w.dir)) * 0.76, w.cz - Math.sin(yawOf(w.dir)) * 0.76], L = Math.hypot(b.cx - sx, b.cz - sz);
      if (L < 0.3) continue;
      const dx = (b.cx - sx) / L, dz = (b.cz - sz) / L, back = b.type === 'belt' ? 0.42 : 0.55 + (b.ext - 0.5) * 0.95, ex = b.cx - dx * back, ez = b.cz - dz * back, span = Math.hypot(ex - sx, ez - sz), n = Math.max(2, Math.floor(span / 0.5)), ph = (w.id * 1.7 + b.id * 0.9) % 6.28;
      const pts = [new THREE.Vector3(sx + dx * 0.12, 0.45, sz + dz * 0.12), new THREE.Vector3(sx + dx * 0.25, 0.2, sz + dz * 0.25)];
      for (let i = 1; i < n; i++) { const t = i / n, o = Math.sin(t * TAU + ph) * 0.18 * Math.sin(t * Math.PI), x = lerp(sx, ex, t) - dz * o, z = lerp(sz, ez, t) + dx * o; pts.push(new THREE.Vector3(x, groundAt(x, z) + 0.035, z)); }
      const ey = groundAt(ex, ez), h = ey + (b.type === 'belt' ? 0.18 : 0.32);
      pts.push(new THREE.Vector3(ex, ey + 0.035, ez), new THREE.Vector3(ex - dx * 0.02, h, ez - dz * 0.02));
      tube(B, pts, 0.03, wire);
      tube(B, [new THREE.Vector3(ex - dx * 0.02, h - 0.06, ez - dz * 0.02), new THREE.Vector3(ex - dx * 0.02, h + 0.03, ez - dz * 0.02)], 0.05, copper);
    }
    if (B.empty) return;
    this.cables = new THREE.Mesh(B.build(), propMat());
    this.scene.add(this.cables);
  }

  // ───── Événements ─────
  flashArrows(id: number) { this.flash.set(id, 1); }
  portIn(id: number, off: V3, type: ItemType, cake: number) { const b = this.game.factory.byId(id); if (b && this.portItems.length < 400) this.portItems.push({ b, dx: off.x, dz: off.z, s: 0, type, cake }); }
  deliver(p: V3, type: ItemType, cake: number) {
    let best = -1, bd = 4;
    this.docks.forEach((d, i) => { const l = Math.hypot(d.x - p.x, d.z - p.z); if (l < bd) { bd = l; best = i; } });
    if (best >= 0 && this.slides[best].length < 12) this.slides[best].push({ t: 0, type, spin: Math.random() * TAU, cake });
  }

  private item(t: ItemType, cake: number, x: number, y: number, z: number, spin: number, s = 1) { const c = tint(crumbColor(cake)); this.items[t].add(at(x, y, z, spin, s), c.r, c.g, c.b); }

  update(dt: number, alpha: number, time: number, cam: THREE.Vector3) {
    const f = this.game.factory, key = `${f.version}/${f.powerGen}`, speed = FX.belt(this.game.upg.oil), a = clamp(alpha, 0, 1), D = this.dyn;
    if (key !== this.key) { this.key = key; this.rebuild(); }
    if ((this.lodT -= dt) <= 0) { this.lodT = 0.3; for (const k in this.stat) this.stat[k].flush(cam); }
    uBelt.value = (uBelt.value + dt * speed) % 1000;
    for (const k in D) D[k].begin();
    for (const t of ITEM_TYPES) this.items[t].begin();
    const range = FX.hRange(this.game.upg.turbo);
    for (const b of f.list) {
      if (b.it) {
        const it = b.it, x = lerp(it.px, it.x, a), z = lerp(it.pz, it.z, a);
        this.item(it.t, it.c, x, 0.42 + groundAt(x, z), z, it.id * 0.7, clamp(0.75 + 0.18 * Math.log10(1 + it.q), 0.75, 1.7));
      }
      if (b.type === 'belt') continue;
      this.animate(b, dt, time, range);
      if (b.outIt) {
        const [px, pz] = b.portCell(), k = 0.5 - (b.size === 3 ? 0.75 : 0.8) * (1 - b.outP), x = px + 0.5 + DX[b.dir] * k, z = pz + 0.5 + DZ[b.dir] * k;
        this.item(b.outIt.t, b.outIt.c, x, groundAt(x, z) + 0.42, z, b.outIt.id * 0.7);
      }
    }
    // objets avalés par les tapis d'entrée, du bord jusque sous le capot
    for (let i = this.portItems.length - 1; i >= 0; i--) {
      const p = this.portItems[i];
      if (p.b.powered) p.s += dt * speed;
      if (p.s >= 0.75 || f.at(p.b.x, p.b.z) !== p.b) { this.portItems.splice(i, 1); continue; }
      const x = p.b.x + 0.5 + p.dx * (1.5 - p.s), z = p.b.z + 0.5 + p.dz * (1.5 - p.s);
      this.item(p.type, p.cake, x, groundAt(x, z) + 0.42, z, i * 1.3);
    }
    // objets livrés : ils glissent sous terre
    this.slides.forEach((l, i) => {
      const d = this.docks[i];
      for (let q = l.length - 1; q >= 0; q--) {
        const it = l[q];
        if ((it.t += dt) > SLIDE) { l.splice(q, 1); continue; }
        const s = (it.t / SLIDE) * 3.6, r = Math.max(0, s - 0.5), lz = s <= 0.5 ? -s : -0.5 - r * Math.cos(TILT);
        this.item(it.type, it.cake, d.x + Math.sin(d.yaw) * lz, d.y + 0.42 - r * Math.sin(TILT), d.z + Math.cos(d.yaw) * lz, it.spin);
      }
    });
    for (const k in D) D[k].flush(cam);
    for (const t of ITEM_TYPES) this.items[t].flush(cam);
  }

  private operator(type: string, m: THREE.Matrix4, scale: number, time: number, bite = 0, walk = 0, gait = 0) {
    const mk = marker(type); if (!mk) return;
    const p = new THREE.Vector3(...(mk.pos as [number, number, number])).applyMatrix4(m), d = new THREE.Vector3(...(mk.fwd as [number, number, number])).transformDirection(m);
    this.ants.add({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(d.x, d.z), scale, time, color: OPERATOR, helmet: true, bite, walk, gait });
  }

  private animate(b: Building, dt: number, time: number, range: number) {
    const D = this.dyn, y = groundAt(b.cx, b.cz), yaw = yawOf(b.dir), m = new THREE.Matrix4().copy(at(b.cx, y, b.cz, yaw)), work = b.state === 'ok' && b.powered && b.web <= 0, T = this.T, B = this.B;
    let an = this.anims.get(b.id);
    if (!an) this.anims.set(b.id, (an = { yaw, trolley: -3, rot: 0, pitch: BAG_DOWN }));
    const fl = this.flash.get(b.id) ?? 0;
    if (fl > 0) this.flash.set(b.id, fl - dt);
    if (this.showArrows || fl > 0) for (const [x, z, r, out] of portArrows(b.type)) { const c = out ? GREEN : RED; D.arrow.add(T.copy(m).multiply(at(x, 0.1, z, r, out ? 1.25 : 1.1)), c.r, c.g, c.b); }
    switch (b.type) {
      case 'harv': {
        const [mx, mz] = b.mast(), tx = b.aim ? b.aim.x - mx : Math.sin(yaw) * -3, tz = b.aim ? b.aim.z - mz : Math.cos(yaw) * -3, ty = b.aim?.y ?? 0;
        an.yaw = lerpAngle(an.yaw, Math.atan2(-tx, -tz), Math.min(1, dt * 2));
        an.trolley = lerp(an.trolley, -clamp(Math.hypot(tx, tz), 1.2, range + 1), Math.min(1, dt * 3));
        const top = new THREE.Matrix4().copy(at(mx, y, mz, an.yaw)), nb = Math.max(3, Math.ceil((range + 1.2 - JIB_ROOT) / JIB_BAY)), z = an.trolley, L = JIB_ROOT + nb * JIB_BAY;
        const put = (n: string, px: number, py: number, pz: number, sy = 1) => D[n].add(T.copy(top).multiply(B.makeScale(1, sy, 1).setPosition(px, py, pz)));
        put('crane_top', 0, 0, 0); D['crane_top~glass']?.add(top);
        for (let i = 0; i < nb; i++) put('crane_jib_bay', 0, 0, -JIB_ROOT - i * JIB_BAY);
        put('crane_jib_tip', 0, 0, -L); put('crane_trolley', 0, 0, z);
        // tirants, du sommet du mât au bout et au milieu de la flèche
        for (const k of [0.93, 0.5]) {
          const dy = -1.06, dz = -L * k + 0.1, l = Math.hypot(dy, dz);
          D.tie.add(T.copy(top).multiply(B.makeTranslation(0, JIB_Z + 1.5 + dy / 2, -0.1 + dz / 2)).multiply(B.makeRotationX(Math.atan2(dz, dy))).multiply(B.makeScale(1, l, 1)));
        }
        // la fourmi suspendue touche le gâteau, puis remonte entre deux bouchées
        const bite = work ? Math.max(0, Math.sin(time * 5 + b.id)) : 0, hy = work ? Math.max(ty + 0.62, 1) + (1 - bite) * 0.3 : CABLE_H - 1.6, cl = CABLE_H - 0.05 - hy;
        put('hook', 0, hy, z); put('cable', 0, hy + cl / 2, z, Math.max(0.01, cl));
        const ry = an.yaw + Math.sin(time * 0.8 + b.id) * 0.15, s = 0.62;
        this.ants.add({
          x: mx + Math.sin(an.yaw) * z - Math.sin(ry) * 0.47 * s, y: y + hy - 0.55 * s, z: mz + Math.cos(an.yaw) * z - Math.cos(ry) * 0.47 * s, yaw: ry, pitch: Math.PI / 2, scale: s, hang: 1, time: time + b.id, color: OPERATOR, helmet: true,
          bite: bite > 0.85 ? 1 : 0, load: work ? 0.5 : 0, loadColor: tint(crumbColor(b.lastC)),
        });
        this.operator('crane', top, 0.4, time * (work ? 2 : 1) + b.id, work && Math.sin(time * 5 + b.id) > 0.8 ? 0.4 : 0);
        break;
      }
      case 'wheel':
        an.rot = (an.rot + (b.web > 0 ? 0 : dt * 2.6)) % TAU;
        T.copy(m).multiply(B.makeTranslation(0, AXLE, 0)).multiply(B.makeRotationX(an.rot));
        D.wheel_rotor.add(T); D['wheel_rotor~glass']?.add(T);
        if (Math.sin(time * 9) > -0.6) D.wheel_bulb.add(m);
        this.operator('wheel', m, 0.8, time, 0, 1, time * 11);
        break;
      case 'store': {
        const k = clamp(b.stock / STORE_MAX, 0, 1), r = 0.45 + 0.55 * Math.sqrt(k);
        if (k > 0.002) {
          let dom = 0; b.stockC.forEach((v, c) => { if (v > b.stockC[dom]) dom = c; });
          const c = tint(crumbColor(dom)); D.store_pile.add(T.copy(m).multiply(B.makeScale(r, 0.15 + 1.35 * k, r).setPosition(0, 0.36, 0)), c.r, c.g, c.b);
        }
        this.operator('store', m, 0.6, time + b.id, b.anim > 0.5 ? 1 : 0);
        break;
      }
      case 'cream': {
        // sans courant (ou prise dans une toile), elle ne bouge plus et pique du nez
        const on = b.state === 'ok' || b.state === 'idle';
        if (on && b.aim) an.yaw = lerpAngle(an.yaw, Math.atan2(b.cx - b.aim.x, b.cz - b.aim.z), Math.min(1, dt * 9));
        else if (on) an.yaw = lerpAngle(an.yaw, yaw + 0.7 * Math.sin(time * 0.5 + b.id), Math.min(1, dt * 1.5));
        if (b.state !== 'ok') b.aim = null;
        an.pitch += ((on ? BAG_UP : BAG_DOWN) - an.pitch) * Math.min(1, dt * (on ? 4 : 2.2));
        const back = b.anim * b.anim * 0.28, sx = Math.sin(an.yaw), sz = Math.cos(an.yaw);
        D.cream_top.add(at(b.cx, y, b.cz, an.yaw));
        D.cream_bag.add(T.copy(at(b.cx + sx * back, y + BAG_Y, b.cz + sz * back, an.yaw, 1 + 0.06 * b.anim, 1 - 0.05 * b.anim, 1)).multiply(B.makeRotationX(an.pitch)));
        this.ants.add({ x: b.cx + sx * 1.05, y: y + 0.12, z: b.cz + sz * 1.05, yaw: an.yaw + Math.PI, scale: 0.55, time: on ? time + b.id : b.id, color: OPERATOR, helmet: true, bite: b.anim });
        break;
      }
      case 'comp':
        D.comp_press.add(T.copy(m).multiply(B.makeTranslation(0, 1.2 - (b.anim > 0.01 ? Math.abs(Math.sin(time * 5)) : 0) * 0.72, 0)));
        this.operator('comp', m, 0.6, time + b.id, b.anim > 0.1 ? Math.abs(Math.sin(time * 6)) : 0);
        break;
      case 'oven':
        if (b.batch > 0 || b.anim > 0.1) D.oven_glow.add(m);
        this.operator('oven', m, 0.6, time + b.id, b.batch > 0 ? Math.abs(Math.sin(time * 4)) : 0);
        break;
      case 'deco':
        D.deco_cherry.add(T.copy(m).multiply(B.makeTranslation(0, 0.75 + (b.batch > 0 ? Math.abs(Math.sin(time * 3.5)) * 0.35 : 0.35), 0)));
        this.operator('deco', m, 0.6, time + b.id, b.batch > 0 ? Math.abs(Math.sin(time * 5)) : 0);
        break;
    }
  }
}

const ring = (x: number, z: number) => { const r: [number, number][] = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.max(Math.abs(a), Math.abs(b)) === 2) r.push([x + a, z + b]); return r; };
function tube(B: Builder, pts: THREE.Vector3[], r: number, mat: number) {
  const N = 6, t = new THREE.Vector3(), n = new THREE.Vector3(0, 1, 0), b = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  let prev = -1;
  pts.forEach((p, i) => {
    t.copy(pts[Math.min(i + 1, pts.length - 1)]).sub(pts[Math.max(i - 1, 0)]).normalize();
    if (Math.abs(t.dot(n)) > 0.95) n.crossVectors(t, X).normalize(); else n.addScaledVector(t, -n.dot(t)).normalize();
    b.crossVectors(t, n);
    let first = -1;
    for (let k = 0; k < N; k++) { const a = (k * TAU) / N, c = Math.cos(a), s = Math.sin(a), nx = n.x * c + b.x * s, ny = n.y * c + b.y * s, nz = n.z * c + b.z * s, v = B.vertex(p.x + nx * r, p.y + ny * r, p.z + nz * r, nx, ny, nz, mat); if (!k) first = v; }
    if (prev >= 0) for (let k = 0; k < N; k++) { const k2 = (k + 1) % N; B.tri(prev + k, first + k, first + k2); B.tri(prev + k, first + k2, prev + k2); }
    prev = first;
  });
}
