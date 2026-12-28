// ─────────────────────────────────────────────────────────────
// Araignées : une géométrie par niveau de détail (sculptée dans bugs.ts),
// un appel de dessin chacune. Le squelette
// (huit pattes en cinématique inverse, abdomen, crochets) est calculé
// dans le shader, comme pour les fourmis. Le modèle regarde vers +Z.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { TAU } from '../core/math';
import type { FoeKind } from '../sim/war';
import { sculptSpider } from './bugs';
import { castShadow, depthOf, surf, type SurfOpts } from './gfx';

export interface SpiderPose { x: number; y: number; z: number; scale: number; q: THREE.Quaternion; gait: number; walk: number; bite: number; dead: number; rear: number; hurt: number; time: number; kind: FoeKind }
export const LEG_STRIDE = 0.9;
const LOOK: Record<FoeKind, [string, string]> = { scout: ['#7a4a2a', '#e8b06a'], weaver: ['#5b4a86', '#e6dcff'], brute: ['#2e211c', '#f08a24'], boss: ['#120c12', '#e3122c'] };
const cols = Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, v.map(c => new THREE.Color(c))])) as Record<FoeKind, THREE.Color[]>;

const RIG = /* glsl */`
mat3 rx(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 ry(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 alongY(vec3 d, vec3 hint) { vec3 y = normalize(d), x = normalize(cross(hint, y)); return mat3(x, y, normalize(cross(x, y))); }
mat3 quat(vec4 q) { vec3 a = q.xyz * 2.; float xx = q.x * a.x, yy = q.y * a.y, zz = q.z * a.z, xy = q.x * a.y, xz = q.x * a.z, yz = q.y * a.z; vec3 w = q.w * a; return mat3(1. - yy - zz, xy + w.z, xz - w.y, xy - w.z, 1. - xx - zz, yz + w.x, xz + w.y, yz - w.x, 1. - xx - yy); }
const float L1 = .52, L2 = .8;
// a : allure, marche, morsure, mort · b : temps, cabrée, sorte
void rig(int k, vec4 a, vec4 b, out mat3 R, out vec3 O, out float S) {
  float w = a.y, t = b.x, rear = b.y, dead = a.w, lunge = sin(a.z * 3.14159);
  mat3 B = rx(-.45 * rear + .12 * lunge + .04 * sin(t * 2.) * (1. - w)); vec3 bo = vec3(0., .44 + .025 * abs(sin(a.x * 2.)) * w + .16 * rear + .012 * sin(t * 2.7), .12 * lunge); S = 1.; R = B; O = bo;
  if (k == 0) return;
  if (k > 20) S = k == 21 ? (b.z < 2.5 ? 1. : 0.) : abs(b.z - float(k - 21)) < .5 ? 1. : 0.; // parures propres à chaque sorte
  if (k == 1 || k > 20) { R = B * rx(.16 + .06 * sin(t * 2.1) - .25 * rear) * ry(.09 * sin(a.x) * w); O = bo + B * vec3(0., .05, -.2); return; }
  if (k < 4) { float sd = k == 2 ? -1. : 1.; R = B * rx(-.5 * lunge - .5 * rear) * ry(sd * (.12 + .3 * lunge)); O = bo + B * vec3(sd * .07, -.06, .27); return; }
  if (k == 20) { S = b.z > 2.5 ? 1. : 0.; O = bo + B * vec3(0., .19, .1); return; }
  int l = (k - 4) % 8, row = l >> 1; float sd = (l & 1) == 0 ? -1. : 1., an = row == 0 ? .5 : row == 1 ? 1.13 : row == 2 ? 1.82 : 2.55, rr = row == 0 ? 1.14 : row == 3 ? 1.16 : .98;
  vec3 dir0 = vec3(sd * sin(an), 0., cos(an)), hip = bo + B * vec3(dir0.x * .17, -.04, dir0.z * .2 + .04), foot = vec3(dir0.x * rr, 0., dir0.z * rr);
  // deux groupes de quatre pattes en alternance ; le pied reste planté pendant l'appui
  float u = fract(a.x / 6.2831853 + ((row + (l & 1)) % 2 == 0 ? 0. : .5) + float(row) * .04), v = (u - .55) / .45, fz = u < .55 ? .225 - .818 * u : -.225 + .45 * v, lift = u < .55 ? 0. : sin(v * 3.14159) * .24;
  foot += vec3(0., lift, fz) * w;
  if (row == 0) foot = mix(foot, vec3(sd * .62, 1.25 + .12 * sin(t * 11. + sd), 1.0), clamp(rear + lunge * .5, 0., 1.));
  foot = mix(foot, vec3(dir0.x * .34, .16 + .05 * sin(float(l) * 2.3), dir0.z * .34), dead);
  vec3 d = foot - hip; float dl = clamp(length(d), .32, L1 + L2 - .004); vec3 dir = normalize(d);
  float q = (L1 * L1 + dl * dl - L2 * L2) / (2. * dl), h = sqrt(max(0., L1 * L1 - q * q));
  vec3 pole = normalize(vec3(dir0.x * .25, 1., dir0.z * .25)), perp = normalize(pole - dir * dot(pole, dir)), knee = hip + dir * q + perp * h;
  if (k < 12) { R = alongY(knee - hip, vec3(0., 0., 1.)); O = hip; } else { R = alongY(hip + dir * dl - knee, vec3(0., 0., 1.)); O = knee; }
}`;

const STR = 22, MAX = 40;
export class SpiderSwarm {
  private readonly lods: { g: THREE.InstancedBufferGeometry; buf: Float32Array; ib: THREE.InstancedInterleavedBuffer; mesh: THREE.Mesh; n: number }[] = [];
  private cam = new THREE.Vector3();
  constructor(scene: THREE.Scene) {
    const o: SurfOpts = {
      decl: 'VARY vec3 vO, vC, vA; VARY vec2 vE; flat VARY int vK; flat VARY float vS, vH;',
      vdecl: `in vec4 kit; in vec4 iP, iQ, iA, iB; in vec3 iC, iL; ${RIG}`,
      vert: `mat3 pr, qr = quat(iQ); vec3 po; float ps; rig(int(kit.x + .5), iA, iB, pr, po, ps); vK = int(kit.y + .5); vE = kit.zw / 255.; vO = P; vC = iC; vA = iL; vS = iB.z; vH = iB.w;
        P = iP.xyz + qr * (pr * (P * ps) + po) * iP.w; mat3 nr = qr * pr; N = nr * N; M = mat4(1.);`,
      frag: `float hair = vn(vK == 3 ? vO * vec3(52., 52., 13.) : vO * vec3(60., 15., 60.)), soft = vn(vO * 9.); vec3 base = vC, acc = vA;
        if (vK == 1) { s.col = mix(vec3(.012), acc * .25, step(2.5, vS) * .8); s.rough = .06; s.spec = .9; s.coat = 1.; s.glow = acc * step(2.5, vS) * .7; }
        else if (vK == 2) { s.col = mix(vec3(.03, .018, .014), acc * .5, vE.y * .4); s.rough = .25; s.coat = .6; }
        else if (vK == 4) { s.col = vec3(.95, .62, .14); s.rough = .22; s.metal = .8; s.glow = vec3(.12, .06, 0.); s.col *= mix(.4, 1., vE.x) * (.85 + .4 * vE.y); }
        else {
          float m = 0.;
          if (vK == 3) {
            vec2 q = vec2(abs(vO.x), vO.z + .34);
            if (vS < .5) m = smoothstep(.45, .6, sin((q.y + q.x * .9) * 26.) * .5 + .5) * step(.0, vO.y);           // rayures
            else if (vS < 1.5) m = max(1. - smoothstep(.02, .035, abs(fract((q.y - q.x * .8) * 6.) - .5) * .33), 1. - smoothstep(.03, .05, q.x)) * step(.05, vO.y); // chevrons
            else if (vS < 2.5) m = smoothstep(.62, .7, sin(vO.z * 24.) * .5 + .5);
            else { float w = .035 + abs(q.y) * .62; m = (1. - smoothstep(w, w + .02, q.x)) * (1. - smoothstep(.19, .21, abs(q.y))) * step(.1, vO.y); } // le sablier rouge
          } else if (vK >= 5) m = smoothstep(.55, .7, sin(vO.y * (vK == 5 ? 13. : 16.) + 1.) * .5 + .5) * (vS > 2.5 ? step(float(vK), 5.5) * .8 : .75);
          s.col = mix(base * (.6 + .7 * hair), acc * (.65 + .45 * hair), m) * (.85 + .3 * soft) * mix(.35, 1., vE.x);
          s.col = mix(s.col, mix(s.col * 1.5, acc, .45) + .02, vE.y * vE.y * .6);   // pointes et rebords plus clairs
          s.rough = vS > 2.5 ? .36 : .75; s.coat = vS > 2.5 ? .4 * vE.x : .05; s.rim = .7; s.sss = .1; s.glow = acc * m * step(2.5, vS) * .35;
          s.ao = mix(.5, 1., smoothstep(-.6, .5, G.y)) * mix(.6, 1., vE.x);
          #if QUALITY > 0
          N = bump(N, W, hair * .02);
          #endif
        }
        float fl = vH * vH * vH; s.col = mix(s.col, vec3(1., .5, .35), fl * .2); s.glow += vec3(.16, .03, .01) * fl;`,
    };
    const mat = surf(o), depth = depthOf(o);
    for (const lod of [0, 1]) {
      const g = sculptSpider(lod).geometry(new THREE.InstancedBufferGeometry()), buf = new Float32Array(MAX * STR), ib = new THREE.InstancedInterleavedBuffer(buf, STR, 1); ib.setUsage(THREE.DynamicDrawUsage); g.instanceCount = 0;
      [['iP', 4, 0], ['iQ', 4, 4], ['iA', 4, 8], ['iB', 4, 12], ['iC', 3, 16], ['iL', 3, 19]].forEach(([n, s, o]) => g.setAttribute(n as string, new THREE.InterleavedBufferAttribute(ib, s as number, o as number)));
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh); castShadow(mesh, 'moving', depth); this.lods.push({ g, buf, ib, mesh, n: 0 });
    }
  }
  begin(cam: THREE.Vector3) { this.cam.copy(cam); for (const l of this.lods) l.n = 0; }
  add(p: SpiderPose) {
    const L = this.lods[Math.hypot(p.x - this.cam.x, p.y - this.cam.y, p.z - this.cam.z) < 7.5 * p.scale ? 0 : 1]; if (L.n >= MAX) return;
    const b = L.buf, k = p.kind === 'scout' ? 0 : p.kind === 'weaver' ? 1 : p.kind === 'brute' ? 2 : 3, [c, l] = cols[p.kind]; let o = L.n++ * STR;
    for (const v of [p.x, p.y, p.z, p.scale, p.q.x, p.q.y, p.q.z, p.q.w, p.gait % (TAU * 4), p.walk, p.bite, p.dead, p.time % 1000, p.rear, k, p.hurt, c.r, c.g, c.b, l.r, l.g, l.b]) b[o++] = v;
  }
  end() { for (const l of this.lods) { l.g.instanceCount = l.n; l.mesh.visible = l.n > 0; if (!l.n) continue; l.ib.clearUpdateRanges(); l.ib.addUpdateRange(0, l.n * STR); l.ib.needsUpdate = true; } }
}
