// ─────────────────────────────────────────────────────────────
// Le pique-nique : couverture vichy, prairie et herbe, fourmilière,
// assiettes, cloches de verre, décor et panneaux des gâteaux.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { BLANKET, CAKE_POS, CAKE_R, CLOCHE_R, MANAGER, NEST, NEST_DOCKS, NEST_KEEP_R, THEMES } from '../core/cfg';
import { F, T, fmt, onLang } from '../core/lang';
import { clamp, mulberry } from '../core/math';
import type { GameState } from '../sim/game';
import { BOARD_H, PLATE_TOP, edgeDist, grassHeightAt, inClearing, nestH, ringOf } from '../sim/terrain';
import { GLASS_FRAG, U, castShadow, gfx, markShadows, propMat, surf } from './gfx';
import { Builder, defMat, geo, hasGeo, model } from './models';
import { addLabel } from './labels';
import { DIRT, branch, buildNest } from './nest';
import { ZONE, ZONE_FRAG, bareAt } from './zones';
import { confetti, heightGrid, placedProps, propHeight, signOf, streamerGeos } from './props';

const GW = 1024;  // carte d'ombre de contact au sol
const CLOCHE_H = 37;
export class World {
  readonly cloches = new Map<number, THREE.Object3D>();
  private grass = new THREE.Group();
  private readonly occ = new Uint8Array(448 * 448); private readonly occTex: THREE.DataTexture;
  private readonly signs: Sign[] = [];

  constructor(private readonly scene: THREE.Scene, private readonly game: GameState) {
    U.uGround.value = contactMap();
    this.occTex = new THREE.DataTexture(this.occ, 448, 448, THREE.RedFormat);
    this.occTex.minFilter = this.occTex.magFilter = THREE.LinearFilter; this.occTex.needsUpdate = true;
    U.uOcc.value = this.occTex;
    this.ground(); this.buildGrass(); this.nest(); this.plates(); this.covers(); this.decor(); this.gate();
    for (const K of game.cakes) this.signs.push(new Sign(scene, game, K.index));
  }

  // cases bâties : l'herbe n'y pousse pas et le sol s'assombrit au pied des machines
  setOccupied(cells: Iterable<[number, number]>, grown: Iterable<[number, number]> = []) {
    this.occ.fill(0);
    for (const [x, z] of cells) { const i = x - OX, k = z - OZ; if (i >= 0 && k >= 0 && i < 448 && k < 448) this.occ[k * 448 + i] = 255; }
    // bureau, tunnels des guichets et pourtour des machines : herbe absente
    const put = (x: number, z: number) => { const o = (z - OZ) * 448 + x - OX; if (!this.occ[o]) this.occ[o] = 140; };
    const mx = Math.floor(MANAGER.x), mz = Math.floor(MANAGER.z);
    for (let z = -1; z <= 2; z++) for (let x = -2; x <= 2; x++) put(mx + x, mz + z);
    for (const d of NEST_DOCKS) for (let k = -1; k <= 3; k++) for (let s = -1; s <= 1; s++) put(d.x - d.ox * k + (d.oz ? s : 0), d.z - d.oz * k + (d.ox ? s : 0));
    for (const [x, z] of grown) put(x, z);
    this.occTex.needsUpdate = true;
  }

  // ───── Sol ─────
  private ground() {
    const GROUND = `uniform sampler2D uGround, uOcc; uniform vec4 uGroundRect;
      float contact(vec2 p) { return textureLod(uGround, (p - uGroundRect.xy) / uGroundRect.zw, 0.).r; }
      float built(vec2 p) { return textureLod(uOcc, (p - vec2(${OX}., ${OZ}.)) / 448., 0.).r; }`;
    const meadow = new THREE.Mesh(frameGeo(), surf({
      fdecl: GROUND + DIRT + ZONE,
      frag: `vec2 p = W.xz; float a = fbm(p * .04), b = fbm(p * .5), px = length(fwidth(p));
        s.col = mix(vec3(.047, .214, .014), vec3(.180, .448, .033), smoothstep(.25, .75, a)) * (.88 + .22 * b);
        #if QUALITY > 0
        float near = 1. - smoothstep(.08, .4, px);
        if (near > 0.) {
          vec2 q = p * 3., id = floor(q), f = fract(q) - .5; float an = h21(id) * TAU; vec2 dir = vec2(cos(an), sin(an));
          float st = (1. - smoothstep(.03, .07, abs(dot(f, vec2(-dir.y, dir.x))))) * (1. - smoothstep(.25, .42, abs(dot(f, dir))));
          s.col = mix(s.col, s.col * (.75 + .6 * h21(id + 3.)), st * near);
          vec2 cq = p * .9, ci = floor(cq), cf = fract(cq) - .5; float cl = 0.;
          for (int k = 0; k < 3; k++) { float t = float(k) * 2.094 + h21(ci) * TAU; cl = max(cl, 1. - smoothstep(.1, .13, length(cf - vec2(cos(t), sin(t)) * .12))); }
          s.col = mix(s.col, vec3(.03, .25, .01), cl * step(.86, h21(ci + 11.)) * .85 * near);
        }
        #endif
        s.col = mix(s.col, vec3(.17, .107, .033) * (.8 + .4 * b), smoothstep(.68, .82, fbm(p * .15 + 3.)) * .45);
        // cour du nid, sentiers et parvis des terriers
        ${ZONE_FRAG}
        s.rough = .92; s.spec = .15; s.sss = .15; s.ao = contact(p) * (1. - .45 * built(p)); s.col *= mix(.55, 1., s.ao); ink = 0.;`,
    }));
    meadow.position.y = -0.03;
    this.scene.add(meadow);

    const w = BLANKET.x1 - BLANKET.x0, d = BLANKET.z1 - BLANKET.z0, cx = (BLANKET.x0 + BLANKET.x1) / 2, cz = (BLANKET.z0 + BLANKET.z1) / 2;
    const cloth = surf({
      fdecl: `${GROUND}
        float stripe(float x, float w) { w = max(w, 1e-4); float a = x - .5 * w, b = x + .5 * w; return (floor(b) * .5 + max(fract(b) - .5, 0.) - floor(a) * .5 - max(fract(a) - .5, 0.)) / w; }`,
      frag: `vec2 wp = W.xz, p = wp / 9., fw = fwidth(p); float k = stripe(p.x, fw.x) + stripe(p.y, fw.y);
        const vec3 cream = vec3(.98, .89, .75), red = vec3(.64, .012, .018);
        s.col = mix(cream, vec3(.86, .26, .2), clamp(k, 0., 1.)); s.col = mix(s.col, red, clamp(k - 1., 0., 1.));
        vec2 t = wp * 10.; float far = smoothstep(.03, .13, max(fwidth(t.x), fwidth(t.y))), tw = sin((t.x + t.y) * 3.14159) * .5 + .5;
        float slub = textureLod(uNoise, vec3(t.x * .15, floor(t.y), 5.3) * .0625, 0.).r * .5 + textureLod(uNoise, vec3(floor(t.x), t.y * .15, 5.3) * .0625, 0.).r * .5;
        s.col *= .95 + .06 * mix(tw * .6 + slub * .4, .5, far); s.col *= .95 + .07 * fbm(wp * .25);
        s.rough = .9; s.spec = .25; s.rim = .15; s.ao = contact(wp) * (1. - .5 * built(wp)); s.col *= mix(.6, 1., s.ao);
        float q = (tw - .5) * .16 * (1. - far); if (G.y > .9) {
          N = normalize(vec3(-q, 1., -q));
          #if QUALITY > 0
          // faux plis du tissu : crêtes douces, plus claires d'un côté que de l'autre
          // (ondes calculées : dériver une texture 8 bits laissait des points sombres de près)
          float f1 = abs(sin(wp.x * .117 + 1.9 * sin(wp.y * .049 + .6)) + .8 * sin(wp.y * .083 - 1.4 * sin(wp.x * .037))), f2 = abs(sin((wp.x + wp.y) * .071 + 2.1 * sin((wp.x - wp.y) * .043 + 2.)) + .9 * sin((wp.x - wp.y) * .092 + 1.));
          float fold = 1.5 * (1. - smoothstep(0., .3, f1)) + 1. - smoothstep(0., .24, f2);
          N = bump(N, W, fold * .55); s.col *= .97 + .035 * fold;
          #endif
        }`,
    });
    const blanket = new THREE.Mesh(new THREE.PlaneGeometry(w, d, 12, 12).rotateX(-Math.PI / 2), cloth);
    blanket.position.set(cx, 0, cz);
    this.scene.add(blanket);
    // ourlet roulé (plat : les tapis roulants passent dessus) et franges
    const hem = new Builder(), fringe = new Builder(), str = defMat('#e8dcc6', { kind: 4, scale: 0.3, bump: 0.4, rough: 0.95 }), rnd = mulberry(5), thread = new THREE.CylinderGeometry(0.012, 0.018, 1, 4, 1, true);
    const C: [number, number][] = [[BLANKET.x0, BLANKET.z0], [BLANKET.x1, BLANKET.z0], [BLANKET.x1, BLANKET.z1], [BLANKET.x0, BLANKET.z1]];
    for (let e = 0; e < 4; e++) {
      const [ax, az] = C[e], [bx, bz] = C[(e + 1) % 4], len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len, ox = dz, oz = -dx, yaw = Math.atan2(ox, oz);
      hem.add(new THREE.CylinderGeometry(0.32, 0.32, len + 0.64, 12, 1), new THREE.Matrix4().makeRotationZ(Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(1, 0.3, 1)).premultiply(new THREE.Matrix4().makeRotationY(-Math.atan2(dz, dx))).setPosition((ax + bx) / 2, 0, (az + bz) / 2), 0);
      for (let t = 0.4; t < len - 0.2; t += 0.55) for (let k = -1; k <= 1; k++) {
        const sp = k * 0.12 + (rnd() - 0.5) * 0.08, l = 0.28 + 0.14 * rnd();
        fringe.at(thread, str, ax + dx * (t + sp * 0.3) + ox * (0.25 + l / 2), 0.05, az + dz * (t + sp * 0.3) + oz * (0.25 + l / 2), Math.PI / 2 + 0.12, yaw + sp, 0, 1, l, 1);
      }
    }
    this.scene.add(new THREE.Mesh(hem.build(), cloth));
    this.scene.add(new THREE.Mesh(fringe.build(), propMat()));
  }

  // ───── Herbe : brins instanciés par tuiles, éclairés au sommet (pixels presque gratuits) ─────
  rebuildGrass() { this.scene.remove(this.grass); this.grass.traverse(o => (o as THREE.Mesh).geometry?.dispose()); this.grass = new THREE.Group(); this.buildGrass(); }
  private buildGrass() {
    const q = gfx.quality, dens = [0.25, 0.55, 1][q], rnd = mulberry(1234), seg = q === 2 ? 3 : 2, tile = 40;
    const P: number[] = [], I: number[] = [];
    for (let s = 0; s <= seg; s++) { const t = s / seg, h = 0.5 * (1 - t) * (1 - 0.15 * t) + 0.01; if (s < seg) P.push(-h, t, 0, h, t, 0); else P.push(0, 1, 0); }
    for (let s = 0; s < seg; s++) { const a = s * 2; if (s < seg - 1) I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else I.push(a, a + 1, a + 2); }
    const pos = new THREE.Float32BufferAttribute(P, 3), idx = new THREE.Uint16BufferAttribute(I, 1);
    const mat = surf({
      vlit: true, side: THREE.DoubleSide, unlit: true,
      decl: 'VARY vec3 vCol; VARY float vU;',
      vdecl: `in vec4 iA, iB; uniform vec4 uLay; uniform sampler2D uOcc; // iA : x, z, orientation, inclinaison · iB : hauteur, largeur, teinte, chaleur`,
      vert: `float t = P.y, hh = iB.x; vec3 root = vec3(iA.x, -.05, iA.y);
        vec2 ou = (root.xz - vec2(${OX}., ${OZ}.)) / 448.; float occ = 0.;
        for (int k = 0; k < 4; k++) occ = max(occ, textureLod(uOcc, ou + (vec2(k & 1, k >> 1) - .5) * (.9 / 448.), 0.).r);
        float keep = 1. - smoothstep(.05, .5, occ); hh *= keep;
        float lay = 1.;
        if (uLay.w > 0.) { // les brins qui cachent la fourmi se tassent
          vec3 ca = uLay.xyz - cameraPosition, cq = root + vec3(0., min(hh, cameraPosition.y), 0.) - cameraPosition; float L = length(ca); ca /= L; float ct = dot(cq, ca);
          float lat = length((cq - ca * ct).xz) / (.35 * L + max(ct, 0.)) * L / uLay.w; // cône élargi près de la caméra
          lay = mix(1., min(1., .3 / max(hh, .01)), (1. - smoothstep(.8, 1.4, lat)) * smoothstep(L + .1, L - .7, ct)); hh *= lay;
        }
        vec2 dir = vec2(sin(iA.z), cos(iA.z)), sd = vec2(dir.y, -dir.x);
        float gust = sin(root.x * .05 + uTime * .6) * .5 + sin(root.z * .043 - uTime * .45) * .5;
        float sway = (sin(uTime * 1.3 + root.x * .35 + root.z * .27) * .5 + gust * .3 + .25) * .045;
        vec2 away = root.xz - uPlayer.xz; float d = length(away);
        vec2 off = dir * (iA.w * t + .18 * t * t * min(1., iB.y)) + vec2(.94, .33) * sway * t * t * 1.6;
        if (d < 3. && uPlayer.y < 1.5) off += away / max(d, .01) * (1. - d / 3.) * .6 * t * t;
        P = root + vec3(sd.x, 0., sd.y) * P.x * iB.y * keep * sqrt(lay) + vec3(off.x, t - dot(off, off) * .4, off.y) * hh; M = mat4(1.);
        N = normalize(vec3(-dir.x, 1.1, -dir.y)); vU = position.x * 2.;
        vec3 col = vec3(.085, .30, .018) * vec3(iB.z * (.88 + .3 * iB.w), iB.z * (1. + .04 * iB.w), iB.z * (1.05 - .25 * iB.w));
        float sh = sunShadow(root + vec3(0., min(hh, 2.) * .5 + .1, 0.), vec3(0., 1., 0.)), nl = dot(N, uSunDir);
        vec3 V = normalize(cameraPosition - P); float back = pow(max(dot(-V, uSunDir), 0.), 3.);
        vCol = col * (uSunCol * sh * (max(nl, 0.) * .85 + vec3(.3, .42, .18) * .5 + back * .5 * t) + ambient(N) * mix(.72, 1., smoothstep(0., .3, t)));
        vCol = fog(vCol, distance(cameraPosition, P));`,
      frag: 's.col = vCol * (1. + .07 * (1. - smoothstep(0., .25, abs(vU)))); ink = 0.;',
    });
    const tiles = new Map<string, { A: number[]; B: number[] }>();
    const add = (x: number, z: number, h: number) => {
      const key = `${Math.floor(x / tile)},${Math.floor(z / tile)}`;
      let l = tiles.get(key); if (!l) tiles.set(key, (l = { A: [], B: [] }));
      l.A.push(x, z, rnd() * 6.283, (rnd() - 0.5) * 0.35);
      l.B.push(h, (0.072 + h * 0.04) * (0.8 + 0.4 * rnd()) * (q === 2 ? 1 : q === 1 ? 1.15 : 1.5), 0.85 + 0.3 * rnd(), rnd());
    };
    const band = 112, x0 = BLANKET.x0 - band, x1 = BLANKET.x1 + band, z0 = BLANKET.z0 - band, z1 = BLANKET.z1 + band + 20;
    for (let n = 0, tries = 0, max = 60000 * dens; n < max && tries < max * 40; tries++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), h = grassHeightAt(x, z);
      if (h <= 0 || inClearing(x, z) || -edgeDist(x, z) > band || rnd() > clamp((3 / h) ** 1.5, 0.015, 1) || (z > 44 && (bareAt(x, z) > 0.3 || Math.hypot(x - 34, z - 74) < 7))) continue; // place à la grotte, et à la caméra de l'arrivée
      add(x, z, h * (0.75 + 0.5 * rnd())); n++;
    }
    for (let n = 0, tries = 0, max = 104000 * dens; n < max && tries < max * 40; tries++) {
      const x = -62 + rnd() * 124, z = BLANKET.z1 - 1 + rnd() * 58;
      if (!inClearing(x, z) || edgeDist(x, z) > -0.4 || Math.hypot(x - NEST.x, z - NEST.z) < NEST_KEEP_R - 0.4 || propHeight(x, z) > 0.05 || rnd() < bareAt(x, z) * 1.15 - 0.1) continue;
      add(x, z, grassHeightAt(x, z) * (0.7 + 0.6 * rnd())); n++;
    }
    for (const { A, B } of tiles.values()) {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', pos); g.setIndex(idx);
      g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
      g.instanceCount = A.length / 4;
      const box = new THREE.Box3(); let hm = 0;
      for (let i = 0; i < A.length; i += 4) { box.expandByPoint(new THREE.Vector3(A[i], 0, A[i + 1])); hm = Math.max(hm, B[i]); }
      box.max.y = hm * 1.1; box.expandByScalar(1 + hm * 0.2);
      g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, mat); m.renderOrder = 2; m.matrixAutoUpdate = false;
      this.grass.add(m);
    }
    this.scene.add(this.grass);
  }

  // ───── Fourmilière ─────
  private nest() {
    buildNest(this.scene, halo);
    this.scene.add(beam(NEST.x, 3.8, NEST.z, 26, 1.6, 0.9, '#ffb070', 0.09));
  }

  // ───── Assiettes de porcelaine, avec la pâte tassée qui sert de sol aux galeries ─────
  private plates() {
    const white = defMat('#fbf7ee', { kind: 3, scale: 3, bump: 0.4, rough: 0.12 }), gold = defMat('#e2b44c', { kind: 3, scale: 3, bump: 0.3, rough: 0.25, metal: 0.7 });
    const bands = ['#2f63b8', '#b8862e', '#d0607a', '#3f8f62', '#d9a531', '#6a56b8'];
    const nrm = PLATE_TOP.map((_, i) => {
      const a = PLATE_TOP[Math.max(0, i - 1)], b = PLATE_TOP[Math.min(PLATE_TOP.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return i === 0 ? [0, 1] : [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    });
    CAKE_POS.forEach((p, k) => {
      const b = new Builder(), band = defMat(bands[k], { kind: 3, scale: 3, bump: 0.4, rough: 0.15 }), rs: number[][] = [], S = 5, N = 160;
      for (let i = 0; i < PLATE_TOP.length - 1; i++) for (let s = 0; s < S; s++) { const t = s / S, m = (a: number, c: number) => a + (c - a) * t; rs.push([m(PLATE_TOP[i][0], PLATE_TOP[i + 1][0]), m(PLATE_TOP[i][1], PLATE_TOP[i + 1][1]), m(nrm[i][0], nrm[i + 1][0]), m(nrm[i][1], nrm[i + 1][1])]); }
      for (let j = 0; j < rs.length - 1; j++) {
        const rm = (rs[j][0] + rs[j + 1][0]) / 2, mat = rm > ringOf(1.75) && rm < ringOf(2.15) ? band : rm > ringOf(3.4) && rm < ringOf(3.7) ? gold : white;
        let pa = -1, pb = -1;
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), v = (r: number[]) => b.vertex(c * r[0], r[1], s * r[0], c * r[2], r[3], s * r[2], mat, r[1] < 0.3 ? 0.65 : 0.95), qa = v(rs[j]), qb = v(rs[j + 1]);
          if (i) { b.tri(pa, qa, qb); b.tri(pa, qb, pb); }
          pa = qa; pb = qb;
        }
      }
      const plate = new THREE.Mesh(b.build(), propMat()); plate.position.set(p.x, 0, p.z);
      this.scene.add(plate); castShadow(plate);
      const th = THEMES[k], floor = new THREE.Mesh(new THREE.CircleGeometry(CAKE_R + 0.2, 96).rotateX(-Math.PI / 2), surf({
        offset: -1, uniforms: { cBase: { value: new THREE.Color(th.crust).multiplyScalar(0.42) }, cCrumb: { value: new THREE.Color(th.fill).lerp(new THREE.Color(th.crust), 0.4) } },
        fdecl: 'uniform vec3 cBase, cCrumb;',
        frag: `vec2 p = W.xz; float px = length(fwidth(p)), big = n2(p * .7) * .6 + n2(p * 2.3) * .4, h = big * .4; s.col = cBase * (.8 + .35 * big);
          vec2 g = p * 6., gi = floor(g), c = vec2(h21(gi + 3.1), h21(gi + 7.7)) * .6 + .2, q = fract(g) - c; float r = h21(gi), an = atan(q.y, q.x);
          float sz = (.04 + .13 * pow(h21(gi + 1.3), 2.)) * (.75 + .25 * sin(an * 3. + r * 20.) + .12 * sin(an * 7. + r * 9.)), d = length(q), has = step(.68, r);
          float m = (1. - smoothstep(sz * .5, sz, d)) * has * (1. - smoothstep(.03, .12, px));
          s.col = mix(s.col, mix(cBase * 1.25, cCrumb, h21(gi + 9.)) * (.8 + .25 * n2(q * 40.)), m);
          s.col *= 1. - .25 * (1. - smoothstep(sz, sz * 1.6, d)) * has * (1. - m); h += m * .6 * (1. - d / max(sz, 1e-3));
          vec2 t = p * 18.; float sug = step(.96, h21(floor(t))) * (1. - smoothstep(.05, .14, length(fract(t) - .5))) * (1. - smoothstep(.02, .06, px));
          s.col = mix(s.col, vec3(1., .96, .83), sug); s.col *= mix(vec3(1.), vec3(.85, .55, .38), min(1., uLampCol.x) * smoothstep(3., 13., distance(W, uPlayer))); s.rough = mix(.85, .2, sug); s.glow = vec3(.25, .22, .18) * sug; s.ao = .8; N = bump(N, W, h * .06);`,
      }));
      floor.position.set(p.x, BOARD_H + 0.006, p.z);
      this.scene.add(floor);
    });
  }

  // ───── Cloches de verre des gâteaux verrouillés ─────
  private covers() {
    const glass = surf({ transparent: true, unlit: true, side: THREE.DoubleSide, frag: GLASS_FRAG('vec3(.7, .88, 1.)', '.05') });
    const gold = defMat('#e8bd52', { kind: 5, rough: 0.22, metal: 0.9, bump: 0 });
    for (const K of this.game.cakes) {
      // parois droites plus hautes que les garnitures, puis un dôme : le gâteau ne touche jamais le verre
      const prof = [new THREE.Vector2(CLOCHE_R + 0.5, 0), new THREE.Vector2(CLOCHE_R, 0.7), new THREE.Vector2(CLOCHE_R, 6), new THREE.Vector2(CLOCHE_R, 12)];
      for (let i = 0; i <= 26; i++) { const a = (i / 26) * (Math.PI / 2); prof.push(new THREE.Vector2(Math.max(0.01, CLOCHE_R * Math.cos(a) ** 0.82), 17 + (CLOCHE_H - 17) * Math.sin(a))); }
      const g = new THREE.Group(), h = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), glass);
      h.renderOrder = 6;
      const b = new Builder().at(new THREE.SphereGeometry(2.4, 32, 22), gold, 0, CLOCHE_H + 3.1, 0, 0, 0, 0, 1, 0.86, 1).at(new THREE.LatheGeometry([[3.4, -0.35], [3.3, 0.1], [2.2, 0.35], [1.1, 0.8], [0.95, 1.4], [1.5, 1.9]].map(([r, y]) => new THREE.Vector2(r, y)), 40), gold, 0, CLOCHE_H, 0).at(new THREE.TorusGeometry(CLOCHE_R + 0.05, 0.45, 10, 96), gold, 0, 0.2, 0, Math.PI / 2);
      const m = new THREE.Mesh(b.build(), propMat());
      g.add(h, m); g.position.set(K.cx, 0, K.cz);
      this.scene.add(g); castShadow(m);
      this.cloches.set(K.index, g);
    }
    this.syncCloches();
  }
  syncCloches() { for (const [k, c] of this.cloches) { this.lifts.delete(k); c.visible = !this.game.cakes[k].unlocked; c.position.y = 0; c.rotation.set(0, 0, 0); } markShadows(); }
  // elle vacille puis s'envole
  liftCloche(k: number) { this.lifts.set(k, 0); }
  private readonly lifts = new Map<number, number>();

  private decor() {
    for (const { name, matrix } of placedProps) {
      const m = model(name); m.applyMatrix4(matrix);
      this.scene.add(m);
      addLabel(this.scene, name, matrix);
      for (const c of m.children) castShadow(c as THREE.Mesh);
      if (hasGeo(name + '~far')) {
        // version simplifiée au loin
        const f = new THREE.Mesh(geo(name + '~far'), propMat()); f.applyMatrix4(matrix); f.visible = false; this.scene.add(f); castShadow(f);
        const s = geo(name).boundingSphere!; this.lods.push({ near: m, far: f, p: s.center.clone().applyMatrix4(matrix), d: Math.max(30, s.radius * 3.2) });
      }
    }
    const paper = new Builder(), id = new THREE.Matrix4();
    for (const g of streamerGeos) paper.add(g, id, -1);
    const pm = new THREE.Mesh(paper.build(), propMat());
    this.scene.add(pm); castShadow(pm);
    // confettis : ronds et carrés à plat, un seul maillage
    const conf = new Builder(), disc = new THREE.CircleGeometry(0.55, 14).rotateX(-Math.PI / 2), sq = new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2);
    for (const c of confetti(gfx.quality === 0 ? 350 : 900)) conf.add(c.round ? disc : sq, c.m, defMat('#' + c.c.getHexString(), { kind: 10, rough: 0.5, scale: 0.6 }));
    this.scene.add(new THREE.Mesh(conf.build(), propMat()));
    // plaque de laiton du bureau
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.42), label(520, 84, () => T('Gestion des ouvrières'), { bg: '#d9ac4a', color: '#3a2410', size: 46 }));
    const ms = MANAGER.s; pl.scale.setScalar(ms); pl.rotation.y = Math.PI; pl.position.set(MANAGER.x - 0.9 * ms, 0.52 * ms, MANAGER.z - 1.45 * ms);
    this.scene.add(pl);
  }

  // ───── Portique du nid : poteaux, fanions, lanternes, pancarte ─────
  private gate() {
    const b = new Builder(), wood = defMat('#7d5230', { kind: 1, scale: 0.4, rough: 0.8, bump: 1.4 }), rope = defMat('#d8c08a', { kind: 4, scale: 0.12, rough: 0.9 }), z = NEST.z - 4.2, x0 = NEST.x - 4.2, P = (x: number, y: number, zz = z) => new THREE.Vector3(x, y, zz);
    // deux branches fourchues et une traverse, liées par de la corde
    for (const [x, k] of [[x0, -1], [x0 + 8.4, 1]]) {
      branch(b, [P(x + 0.12 * k, -0.2), P(x - 0.05 * k, 1.3), P(x + 0.09 * k, 2.7), P(x, 4.2), P(x + 0.16 * k, 5)], 0.19, 0.1, wood, 10); branch(b, [P(x, 3.9), P(x + 0.42 * k, 4.35), P(x + 0.62 * k, 4.95)], 0.1, 0.05, wood, 8); branch(b, [P(x + 0.05 * k, 2.1), P(x + 0.35 * k, 2.4, z + 0.1), P(x + 0.45 * k, 2.75, z + 0.16)], 0.06, 0.03, wood, 7);
      for (let i = 0; i < 4; i++) b.at(new THREE.TorusGeometry(0.2, 0.035, 6, 18), rope, x, 4.4 + i * 0.06, z, 1.2 + 0.25 * (i % 2), 0, 0.3 * k);
    }
    branch(b, [P(x0 - 0.75, 4.38), P(x0 + 1.6, 4.52), P(NEST.x, 4.45), P(x0 + 6.6, 4.56), P(x0 + 9.1, 4.4)], 0.15, 0.12, wood, 10);
    const flag = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.25, 0.3, 0, 0.25, 0.3, 0, 0, -0.3, 0], 3)).setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    ['#e8475f', '#f6c13a', '#3fa0e0', '#5cc46a', '#f08a3a'].forEach((c, k) => { for (let i = k; i < 11; i += 5) b.at(flag, defMat(c, { kind: 10, scale: 0.4 }), x0 + 0.6 + i * 0.72, 4.12 - 0.5 * Math.sin((Math.PI * (i + 0.5)) / 11), z); });
    const glow = defMat('#ffb347', { kind: 16, glow: 2.2 }), iron = defMat('#3a3430', { kind: 5, scale: 0.4, metal: 0.5 });
    for (const x of [x0, x0 + 8.4]) {
      b.at(new THREE.SphereGeometry(0.26, 16, 12), glow, x, 3.8, z - 0.35).at(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), iron, x, 4.25, z - 0.35).at(new THREE.CylinderGeometry(0.14, 0.2, 0.1, 12), iron, x, 4.06, z - 0.35);
      this.scene.add(halo(x, 3.8, z - 0.35, 1.5, '#ffb45a', 0.5));
    }
    const m = new THREE.Mesh(b.build(), propMat());
    const sign = new THREE.Mesh(geo('nest_sign'), propMat()); sign.position.set(NEST.x, 3.35, z);
    this.scene.add(m, sign); castShadow(m); castShadow(sign);
    const txt = label(512, 128, () => T('Fourmilière'), { color: '#fff4dc', size: 78, stroke: '#4a2a12' });
    for (const s of [1, -1]) { const t = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), txt); t.position.set(NEST.x, 3.37, z + s * 0.13); if (s < 0) t.rotation.y = Math.PI; t.renderOrder = 1; this.scene.add(t); }
  }

  private readonly lods: { near: THREE.Object3D; far: THREE.Mesh; p: THREE.Vector3; d: number }[] = [];
  update(dt = 0, cam?: THREE.Vector3) {
    if (cam) for (const l of this.lods) { const far = cam.distanceTo(l.p) > l.d * (l.far.visible ? 0.95 : 1.05); if (far !== l.far.visible) { l.far.visible = far; for (const c of l.near.children) if (!(c as THREE.Mesh).material || (c as THREE.Mesh).material === propMat()) c.visible = !far; } }
    for (const s of this.signs) s.update();
    for (const [k, t0] of this.lifts) {
      const c = this.cloches.get(k)!, t = t0 + dt, u = Math.max(0, t - 0.5) / 3;
      c.rotation.set(Math.sin(Math.min(t, 0.5) * 12.6) * 0.06, 0, Math.sin(Math.min(t, 0.5) * 12.6) * -0.05); c.position.y = 160 * u * u;
      if (u >= 1) { c.visible = false; this.lifts.delete(k); markShadows(); } else this.lifts.set(k, t);
    }
  }
}

const OX = BLANKET.x0 - 12, OZ = BLANKET.z0 - 12;

// ───── Ombre de contact du décor, tirée de la carte de hauteur et adoucie ─────
function contactMap() {
  const { H, NX, NZ, X0, Z0, CELL } = heightGrid, W = (NX - 1) * CELL, D = (NZ - 1) * CELL, a = new Float32Array(GW * GW);
  for (let k = 0; k < GW; k++) for (let i = 0; i < GW; i++) {
    const x = Math.floor(((i + 0.5) / GW) * (NX - 1)), z = Math.floor(((k + 0.5) / GW) * (NZ - 1)), h = H[z * NX + x], wx = X0 + x * CELL, wz = Z0 + z * CELL;
    a[k * GW + i] = Math.min(1, h / 1.2);
    if (nestH(wx - NEST.x, wz - NEST.z) > 0.15) a[k * GW + i] = 0.8;
    for (const p of CAKE_POS) if ((wx - p.x) ** 2 + (wz - p.z) ** 2 < (CAKE_R + 2.4) ** 2) a[k * GW + i] = 1;
  }
  const blur = (s: Float32Array, r: number) => {
    const t = new Float32Array(s.length), o = new Float32Array(s.length), n = 2 * r + 1;
    for (let k = 0; k < GW; k++) { let v = 0; for (let i = -r; i < GW + r; i++) { v += i + r < GW && i + r >= 0 ? s[k * GW + i + r] : 0; if (i - r - 1 >= 0) v -= s[k * GW + i - r - 1]; if (i >= 0 && i < GW) t[k * GW + i] = v / n; } }
    for (let i = 0; i < GW; i++) { let v = 0; for (let k = -r; k < GW + r; k++) { v += k + r < GW && k + r >= 0 ? t[(k + r) * GW + i] : 0; if (k - r - 1 >= 0) v -= t[(k - r - 1) * GW + i]; if (k >= 0 && k < GW) o[k * GW + i] = v / n; } }
    return o;
  };
  const s1 = blur(blur(a, 1), 1), s2 = blur(blur(a, 6), 6), d = new Uint8Array(GW * GW);
  for (let i = 0; i < d.length; i++) d[i] = 255 * (1 - Math.min(0.85, 0.42 * s1[i] + 0.5 * s2[i]));
  const t = new THREE.DataTexture(d, GW, GW, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  U.uGroundRect.value.set(X0, Z0, W, D);
  return t;
}

// Pré percé d'un trou sous la nappe : aucune surface superposée, donc aucun conflit de profondeur
function frameGeo() {
  const i = 1.5, xs = [-1500, -500, BLANKET.x0 + i, 0, BLANKET.x1 - i, 500, 1500], zs = [-1640, -640, BLANKET.z0 + i, -140, BLANKET.z1 - i, 240, 1360], P: number[] = [], I: number[] = [];
  for (const z of zs) for (const x of xs) P.push(x, 0, z);
  for (let b = 0; b < 6; b++) for (let a = 0; a < 6; a++) { if ((a === 2 || a === 3) && (b === 2 || b === 3)) continue; const q = b * 7 + a; I.push(q, q + 7, q + 1, q + 1, q + 7, q + 8); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}

// ───── Petits effets lumineux ─────
export function beam(x: number, y: number, z: number, height: number, top: number, bottom: number, color: string, intensity: number) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 24, 1, true).translate(0, height / 2, 0), surf({
    additive: true, unlit: true, side: THREE.DoubleSide, uniforms: { cCol: { value: new THREE.Color(color).multiplyScalar(intensity) } },
    decl: 'VARY float vH; flat VARY float vNear;', fdecl: 'uniform vec3 cCol;', vert: `vH = P.y / ${height.toFixed(1)}; vNear = smoothstep(10., 28., distance(cameraPosition, modelMatrix[3].xyz));`,
    frag: `float sd = pow(clamp(abs(dot(N, normalize(cameraPosition - W))), 0., 1.), 1.5); s.col = cCol * sd * (1. - vH) * (1. - vH) * smoothstep(0., .04, vH) * (.85 + .15 * sin(uTime * 2. - vH * 14.)) * vNear;`,
  }));
  m.position.set(x, y, z); m.renderOrder = 8;
  return m;
}
export function halo(x: number, y: number, z: number, size: number, color: string, k: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), surf({
    additive: true, unlit: true, uniforms: { cCol: { value: new THREE.Color(color).multiplyScalar(k) } }, decl: 'VARY vec2 vU;', fdecl: 'uniform vec3 cCol;',
    vert: `vU = P.xy; vec3 c = modelMatrix[3].xyz, r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); P = c + (r * P.x + u * P.y) * ${size.toFixed(2)} + normalize(cameraPosition - c) * .3; M = mat4(1.);`,
    frag: 'float d = clamp(1. - length(vU), 0., 1.); s.col = cCol * d * d * d;',
  }));
  m.position.set(x, y, z); m.renderOrder = 8; m.frustumCulled = false;
  return m;
}

// ───── Textes dessinés dans une texture ─────
interface LabelOpts { bg?: string; color: string; size: number; stroke?: string }
function textMat(tex: THREE.Texture) {
  return surf({
    cut: true, transparent: true, offset: -2, uniforms: { tex: { value: tex } }, decl: 'VARY vec2 vU;', vdecl: '', fdecl: 'uniform sampler2D tex;', vert: 'vU = uv;',
    frag: 'vec4 t = texture(tex, vU); if (t.a < .02) discard; s.col = t.rgb / max(t.a, .01); s.col = pow(s.col, vec3(2.2)); alpha = t.a; s.rough = .7; s.spec = .2;',
  });
}
function canvasTex(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.premultiplyAlpha = true;
  return { g: c.getContext('2d')!, t };
}
export function label(w: number, h: number, text: () => string, o: LabelOpts) {
  const { g, t } = canvasTex(w, h);
  const draw = () => {
    g.clearRect(0, 0, w, h);
    if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); }
    write(g, text(), w / 2, h / 2, w * 0.92, o.size, o.color, 'Fredoka', o.stroke);
    t.needsUpdate = true;
  };
  draw(); onLang(draw);
  return textMat(t);
}
function write(g: CanvasRenderingContext2D, s: string, x: number, y: number, max: number, size: number, color: string, font: string, stroke?: string) {
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const set = (v: number) => (g.font = `${font === 'Pacifico' ? 400 : 700} ${v}px ${font}, sans-serif`);
  set(size);
  // texte trop long : sur deux lignes s'il le peut, sinon plus petit
  let lines = [s];
  if (g.measureText(s).width > max && s.includes(' ')) {
    const w = s.split(' '); let best = 1, d = 1e9;
    for (let i = 1; i < w.length; i++) { const m = Math.max(g.measureText(w.slice(0, i).join(' ')).width, g.measureText(w.slice(i).join(' ')).width); if (m < d) { d = m; best = i; } }
    lines = [w.slice(0, best).join(' '), w.slice(best).join(' ')];
  }
  const wide = Math.max(...lines.map(l => g.measureText(l).width));
  if (wide > max) { size *= max / wide; set(size); }
  lines.forEach((l, i) => {
    const yy = y + (i - (lines.length - 1) / 2) * size * 1.05;
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = size * 0.18; g.strokeText(l, x, yy); }
    g.fillStyle = color; g.fillText(l, x, yy);
  });
}

// Panneau d'un gâteau : bannière (numéro), ardoise (nom, valeur), plaquette (état)
class Sign {
  private last = ''; private readonly g: CanvasRenderingContext2D; private readonly t: THREE.CanvasTexture;
  constructor(scene: THREE.Scene, private readonly game: GameState, private readonly k: number) {
    const s = signOf(k), n = new THREE.Group(), board = new THREE.Mesh(geo('cake_sign'), propMat());
    n.position.set(s.x, 0, s.z); n.rotation.y = s.yaw; n.add(board); scene.add(n); castShadow(board);
    ({ g: this.g, t: this.t } = canvasTex(512, 640));
    // plan de 2,6 × 3,25 de haut (de 0,2 à 3,45) ; chaque texte est à la profondeur de son support
    const mat = textMat(this.t);
    for (const face of [1, -1]) for (const [y0, y1, z] of [[2.72, 3.45, 0.125], [1.0, 2.72, 0.108], [0.2, 1.0, 0.058]]) {
      const g = new THREE.PlaneGeometry(2.6, y1 - y0), uv = g.attributes.uv;
      for (let i = 0; i < 4; i++) uv.setY(i, (y0 - 0.2 + uv.getY(i) * (y1 - y0)) / 3.25);
      const m = new THREE.Mesh(g, mat);
      m.position.set(0, (y0 + y1) / 2, face * z); if (face < 0) m.rotation.y = Math.PI;
      m.renderOrder = 1; n.add(m);
    }
  }
  update() {
    const K = this.game.cakes[this.k];
    const state = !K.unlocked ? F('Rapporte la fève n°{0}', this.k) : K.found ? (K.remaining <= 0.5 ? T('Fève trouvée · tout croqué !') : T('Fève trouvée !')) : T('Fève à trouver');
    const title = F('Gâteau {0}', K.n), name = T(K.theme.name), sub = F('×{0} par miette', fmt(K.vm)), key = [title, name, sub, state].join('|');
    if (key === this.last) return;
    this.last = key;
    const g = this.g, Y = (y: number) => 640 - ((y - 0.2) / 3.25) * 640;
    g.clearRect(0, 0, 512, 640);
    write(g, title, 256, Y(2.965), 270, 46, '#fff4dc', 'Fredoka', '#6e1414');
    write(g, name, 256, Y(2.22), 470, 76, '#f6f0dc', 'Pacifico');
    write(g, sub, 256, Y(1.58), 460, 38, '#ffd98a', 'Fredoka');
    write(g, state, 256, Y(0.63), 330, 34, '#4a2a12', 'Fredoka');
    this.t.needsUpdate = true;
  }
}
