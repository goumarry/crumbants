// ─────────────────────────────────────────────────────────────
// Toutes les fourmis du jeu (joueuse, ouvrières, personnel) : une
// géométrie complète par niveau de détail (sculptée dans bugs.ts), et le squelette (marche en
// trépied, pattes en cinématique inverse, antennes, mandibules)
// calculé dans le shader de sommets. Un seul appel de dessin par niveau.
// Le modèle regarde vers +Z.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { NEST, crumbColor } from '../core/cfg';
import { TAU, clamp, lerp, type V3 } from '../core/math';
import type { CakeSim } from '../sim/gallery';
import type { GameState } from '../sim/game';
import { groundAt } from '../sim/terrain';
import { sculptAnt } from './bugs';
import { HatPools } from './hats';
import { castShadow, depthOf, surf, type SurfOpts } from './gfx';
import { geo, matId } from './models';

export const STRIDE = 0.56; // distance parcourue par cycle de marche

export interface AntPose {
  x: number; y: number; z: number; scale: number;
  q?: THREE.Quaternion; yaw?: number; pitch?: number; roll?: number;
  gait?: number; walk?: number; bite?: number; load?: number; loadColor?: THREE.Color;
  time: number; stun?: number; hang?: number; helmet?: boolean; worker?: boolean; color: THREE.Color; hat?: string;
}
export const mandOpen = (bite: number, load: number) => 0.42 * (1 - Math.sin(bite * Math.PI)) + 0.08 + (load > 0 ? 0.15 : 0);

const RIG = /* glsl */`
mat3 rx(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 ry(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 rz(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
mat3 alongY(vec3 d, vec3 hint) { vec3 y = normalize(d), x = normalize(cross(hint, y)); return mat3(x, y, normalize(cross(x, y))); }
mat3 quat(vec4 q) {
  vec3 a = q.xyz * 2.; float xx = q.x * a.x, yy = q.y * a.y, zz = q.z * a.z, xy = q.x * a.y, xz = q.x * a.z, yz = q.y * a.z; vec3 w = q.w * a;
  return mat3(1. - yy - zz, xy + w.z, xz - w.y, xy - w.z, 1. - xx - zz, yz + w.x, xz + w.y, yz - w.x, 1. - xx - yy);
}
const float L1 = .27, L2 = .34;
// pièce k, dans le repère de la fourmi : rotation R, origine O, échelle S
void rig(int k, vec4 a, vec4 b, out mat3 R, out vec3 O, out float S) {
  float gait = a.x, w = a.y, t = b.x, stun = b.y, sg = sin(gait);
  float bob = abs(sg) * .018 * w + sin(t * 2.2) * .005 * (1. - w), sway = sin(gait * .5) * .035 * w + stun * sin(t * 18.) * .12;
  mat3 B = rz(-sway); vec3 bo = vec3(0., .31 + bob, .06); S = 1.; R = B; O = bo;
  if (k == 0) return;
  if (k == 1) { R = B * ry(sg * .08 * w) * rx(.22 + sin(t * 2.2) * .035); O = bo + B * vec3(0., -.01, -.14); return; }
  if (k < 9 || k > 20) {
    mat3 H = B * rx(sin(a.z * 3.14159) * .5 - .05) * ry(sin(t * .9) * .06 * (1. - w)); vec3 ho = bo + B * vec3(0., .05, .13);
    R = H; O = ho;
    if (k == 2) return;
    if (k < 5) { float sd = k == 3 ? -1. : 1., op = .42 * (1. - sin(a.z * 3.14159)) + .08 + (a.w > 0. ? .15 : 0.); R = H * ry(sd * op); O = ho + H * vec3(sd * .07, -.07, .228); return; }
    if (k == 21) { S = a.w > .001 ? .55 + .75 * a.w : 0.; O = ho + H * vec3(0., -.08, .36); return; }
    if (k == 24) return;
    if (k > 21) { S = k == 22 ? mod(b.w, 2.) : 1. - mod(b.w, 2.); return; }
    int i = (k - 5) % 2; float sd = i == 0 ? -1. : 1., wig = sin(t * 3.1 + float(i) * 1.7), wig2 = sin(t * 2.3 + float(i));
    vec3 bp = vec3(sd * .065, .13, .17), d1 = normalize(vec3(sd * .45, .8, .35 + .1 * wig));
    if (k < 7) { R = H * alongY(d1, vec3(0., 0., -1.)); O = ho + H * bp; }
    else { R = H * alongY(vec3(sd * (.3 + .12 * wig2), .1 + .2 * wig, .95), vec3(0., 1., 0.)); O = ho + H * (bp + d1 * .17); }
    return;
  }
  // pattes : les pieds restent plantés pendant l'appui
  int l = (k - 9) % 6, row = l >> 1; float sd = (l & 1) == 0 ? -1. : 1., fl = float(l);
  vec3 hip = (row == 0 ? vec3(sd * .07, .29, .17) : row == 1 ? vec3(sd * .08, .28, .09) : vec3(sd * .075, .28, .02)) + bo - vec3(0., .31, .06);
  vec3 foot = row == 0 ? vec3(sd * .36, 0., .46) : row == 1 ? vec3(sd * .47, 0., .08) : vec3(sd * .40, 0., -.34);
  float u = fract((gait + (l == 1 || l == 2 || l == 5 ? 3.14159265 : 0.)) / 6.2831853), v = (u - .5) * 2., fz = u < .5 ? .14 - .56 * u : -.14 + .28 * v, lift = u < .5 ? 0. : sin(v * 3.14159) * .13;
  foot.yz += vec2(lift, fz) * w; foot.y += stun * abs(sin(t * 14. + fl)) * .1;
  if (b.z > 0.) { float wg = sin(t * 6. + fl * 1.3); foot = mix(foot, row == 2 ? vec3(sd * .1, .47, -.55) : row == 1 ? vec3(sd * (.36 + .04 * wg), .12, .3 + .05 * wg) : vec3(sd * (.2 + .05 * wg), .16, .58 + .05 * wg), b.z); }
  vec3 d = foot - hip; float dl = clamp(length(d), .05, L1 + L2 - .002); vec3 dir = normalize(d);
  float q = (L1 * L1 + dl * dl - L2 * L2) / (2. * dl), h = sqrt(max(0., L1 * L1 - q * q));
  vec3 pole = normalize(vec3(sd * .6, 1.2, 0.)), perp = normalize(pole - dir * dot(pole, dir)), knee = hip + dir * q + perp * h;
  if (k < 15) { R = alongY(knee - hip, vec3(0., 0., -1.)); O = hip; } else { R = alongY(hip + dir * dl - knee, vec3(0., 0., -1.)); O = knee; }
}`;
const VDECL = `in vec4 kit; in vec4 iP, iQ, iA, iB; in vec3 iC, iL; uniform sampler2D uMats; ${RIG}`;
const VERT = `int part = int(kit.x + .5); mat3 pr, qr = quat(iQ); vec3 po; float ps; rig(part, iA, iB, pr, po, ps);
  // paupières : elle cligne des yeux, chacune à son heure ; les yeux se plissent quand elle est sonnée
  if (part == 24) { float bt = fract(iB.x * .23 + iP.w * 3.7), bl = max(1. - smoothstep(0., .016, abs(bt - .5)), iB.y * .6); P.y = .075 + (P.y - .075) * (1. - .9 * bl); }
  vec3 lp = P; P = iP.xyz + qr * (pr * (P * ps) + po) * iP.w; mat3 nr = qr * pr; N = nr * N; M = mat4(1.);`;

const LODS = [{ d: 5.5, max: 12 }, { d: 26, max: 160 }, { d: 1e9, max: 420 }];
const STR = 22; // flottants par fourmi

export class AntSwarm {
  private readonly lods: { g: THREE.InstancedBufferGeometry; buf: Float32Array; ib: THREE.InstancedInterleavedBuffer; n: number }[] = [];
  private readonly frustum = new THREE.Frustum(); private readonly cam = new THREE.Vector3(); private readonly sph = new THREE.Sphere();
  private readonly ghosts: THREE.Mesh[] = []; private readonly hats: HatPools;

  constructor(scene: THREE.Scene) {
    const shell = matId('Shell'), dark = matId('ShellDark'), crumb = matId('Crumb');
    const opts: SurfOpts = {
      decl: 'VARY vec3 vO, vC, vG; VARY vec3 vK; VARY float vE; flat VARY int vKind;', // vK : rugosité, métal, creux · vE : arête
      vdecl: VDECL,
      vert: `${VERT}
        int id = int(kit.y + .5); vec4 mc = texelFetch(uMats, ivec2(id, 0), 0); vO = lp; vK = vec3(texelFetch(uMats, ivec2(id, 1), 0).xy, kit.z / 255.); vE = kit.w / 255.; vG = mc.rgb * mc.a;
        vKind = id == ${shell} || id == ${dark} ? 1 : id == ${crumb} ? 2 : 0; vC = vKind == 1 ? iC * (id == ${dark} ? .55 : 1.) * .72 : vKind == 2 ? iL : mc.rgb;`,
      frag: `s.col = vC; s.rough = vK.x; s.metal = vK.y; s.ao = vK.z; s.glow = vG;
        if (vKind == 1) {
          // chitine : ventre foncé, creux presque noirs, arêtes usées plus claires, satinée plutôt que vernie
          float ao = vK.z, sp = vn(vO * 34.); s.col *= mix(.5, 1.3, smoothstep(.1, .95, G.y * .5 + .5)) * mix(.38, 1., ao) * (.86 + .28 * sp);
          s.col = mix(s.col, s.col * 1.7 + vec3(.05, .035, .02), vE * vE * .75);
          s.rough = .46 - .1 * vE; s.spec = .55; s.coat = .3 * ao; s.rim = .5; s.sss = .15;
          #if QUALITY > 0
          N = bump(N, W, -.007 * (1. - smoothstep(.0, .45, cells(vO * 22.).x)));   // petites piqûres
          #endif
        } else if (vKind == 2) { float c = vn(vO * 30.); s.col *= .8 + .35 * c; N = bump(N, W, c * .02); }
        else s.coat = .5;`,
    };
    const mat = surf(opts), depth = depthOf(opts);
    const ghost = surf({
      vdecl: VDECL, vert: `${VERT} if (iB.w < 1.5) P = vec3(0., -99., 0.);`, transparent: true, depthTest: false, unlit: true,
      frag: 'float f = smoothstep(.3, .75, 1. - abs(dot(G, normalize(cameraPosition - W)))); s.col = vec3(1., .02, .01) * (.9 + .8 * f); alpha = .45 + .55 * f;',
    });
    this.hats = new HatPools(scene);
    LODS.forEach((L, i) => {
      const s = sculptAnt(i, { shell, dark, eye: matId('Eye'), shine: matId('Shine') }); s.take(geo('ant' + i), 21); const g = s.geometry(new THREE.InstancedBufferGeometry()); // la miette et le casque viennent du fichier
      const buf = new Float32Array(L.max * STR), ib = new THREE.InstancedInterleavedBuffer(buf, STR, 1);
      ib.setUsage(THREE.DynamicDrawUsage);
      [['iP', 4, 0], ['iQ', 4, 4], ['iA', 4, 8], ['iB', 4, 12], ['iC', 3, 16], ['iL', 3, 19]].forEach(([n, s, o]) => g.setAttribute(n as string, new THREE.InterleavedBufferAttribute(ib, s as number, o as number)));
      g.instanceCount = 0;
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m); castShadow(m, 'moving', depth);
      const x = new THREE.Mesh(g, ghost); x.frustumCulled = false; x.visible = false; x.renderOrder = 20; scene.add(x); this.ghosts.push(x);
      this.lods.push({ g, buf, ib, n: 0 });
    });
  }
  set xray(on: boolean) { for (const g of this.ghosts) g.visible = on; }

  begin(camera: THREE.PerspectiveCamera) {
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.cam.setFromMatrixPosition(camera.matrixWorld);
    for (const l of this.lods) l.n = 0;
    this.hats.begin();
  }
  private static q = new THREE.Quaternion(); private static e = new THREE.Euler(); private static crumb = new THREE.Color(0.7, 0.4, 0.09);
  add(p: AntPose) {
    this.sph.center.set(p.x, p.y + 0.3, p.z); this.sph.radius = 2.5; // marge : son ombre peut entrer dans l'image
    if (!this.frustum.intersectsSphere(this.sph)) return;
    const d = this.cam.distanceTo(this.sph.center);
    let i = 0;
    while (i < 2 && (d > LODS[i].d * p.scale || this.lods[i].n >= LODS[i].max)) i++;
    const L = this.lods[i];
    if (L.n >= LODS[i].max) return;
    const q = p.q ?? AntSwarm.q.setFromEuler(AntSwarm.e.set(p.pitch ?? 0, p.yaw ?? 0, -(p.roll ?? 0), 'YXZ')), c = p.color, l = p.loadColor ?? AntSwarm.crumb, b = L.buf;
    if (p.hat) this.hat(p, q);
    let o = L.n++ * STR;
    b[o++] = p.x; b[o++] = p.y; b[o++] = p.z; b[o++] = p.scale; b[o++] = q.x; b[o++] = q.y; b[o++] = q.z; b[o++] = q.w;
    b[o++] = (p.gait ?? 0) % (TAU * 2); b[o++] = p.walk ?? 0; b[o++] = p.bite ?? 0; b[o++] = p.load ?? 0;
    b[o++] = p.time % 1000; b[o++] = p.stun ?? 0; b[o++] = p.hang ?? 0; b[o++] = (p.helmet ? 1 : 0) + (p.worker ? 2 : 0);
    b[o++] = c.r; b[o++] = c.g; b[o++] = c.b; b[o++] = l.r; b[o++] = l.g; b[o++] = l.b;
  }
  // le chapeau suit la tête : mêmes calculs que la pièce 2 du squelette
  private static H = new THREE.Matrix4(); private static A = new THREE.Matrix4(); private static S = new THREE.Vector3(); private static T = new THREE.Vector3();
  private hat(p: AntPose, q: THREE.Quaternion) {
    const { H, A, S, T } = AntSwarm, g = p.gait ?? 0, w = p.walk ?? 0, t = p.time % 1000, st = p.stun ?? 0, bob = Math.abs(Math.sin(g)) * 0.018 * w + Math.sin(t * 2.2) * 0.005 * (1 - w), sway = Math.sin(g * 0.5) * 0.035 * w + st * Math.sin(t * 18) * 0.12;
    H.compose(T.set(p.x, p.y, p.z), q, S.setScalar(p.scale)).multiply(A.makeTranslation(0, 0.31 + bob, 0.06)).multiply(A.makeRotationZ(-sway)).multiply(A.makeTranslation(0, 0.05, 0.13)).multiply(A.makeRotationX(Math.sin((p.bite ?? 0) * Math.PI) * 0.5 - 0.05)).multiply(A.makeRotationY(Math.sin(t * 0.9) * 0.06 * (1 - w)));
    this.hats.add(p.hat!, H);
  }
  end() {
    this.hats.flush(this.cam);
    for (const l of this.lods) { l.g.instanceCount = l.n; l.ib.clearUpdateRanges(); l.ib.addUpdateRange(0, l.n * STR); if (l.n) l.ib.needsUpdate = true; }
  }
}

// ───── Ouvrières : interpolées entre deux pas de simulation ─────
const WORKER = new THREE.Color('#7a3a1c');
// hauteur lissée du dessus d'un gâteau, à la manière de sa surface affichée
function topAt(K: CakeSim, x: number, z: number) {
  const u = x - 0.5, v = z - 0.5, i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, h = (p: number, q: number) => { const c = K.idxW(p, 0, q); return c >= 0 && c < K.colTop.length ? K.colTop[c] + 1 : 0; };
  return (h(i, k) * (1 - a) + h(i + 1, k) * a) * (1 - b) + (h(i, k + 1) * (1 - a) + h(i + 1, k + 1) * a) * b;
}
export class WorkersView {
  private readonly anim = new Map<number, { gait: number; walk: number; pitch: number; x: number; y: number; z: number; off: number; low: number }>();
  constructor(private readonly game: GameState, private readonly swarm: AntSwarm) {}
  update(dt: number, alpha: number, time: number) {
    const ws = this.game.colony.wstats(), a = clamp(alpha, 0, 1), k = Math.min(1, dt * 8);
    for (const w of this.game.colony.workers) {
      const x = lerp(w.prev.x, w.pos.x, a), z = lerp(w.prev.z, w.pos.z, a);
      let y = lerp(w.prev.y, w.pos.y, a);
      if (y < 1.3 || Math.hypot(x - NEST.x, z - NEST.z) < 7) y = Math.max(y, groundAt(x, z)); // au sol, elle suit le relief (assiettes, dôme du nid)
      let s = this.anim.get(w.id);
      if (!s) this.anim.set(w.id, (s = { gait: 0, walk: 0, pitch: 0, x, y, z, off: 0, low: 0 }));
      // sur le dessus du gâteau, elle épouse l'arrondi au lieu de marcher sur des blocs invisibles
      { const K = y > 1.3 ? this.game.cakeNear(x, z, 0) : null, h = K && Math.abs(x - s.x) + Math.abs(z - s.z) > 0.2 * Math.abs(y + s.low - s.y) ? topAt(K, x, z) : 0; s.low += ((h > 0 && h < y && y - h < 1.8 ? h - y : 0) - s.low) * k; y += s.low; }
      const flat = Math.hypot(x - s.x, z - s.z), moved = Math.hypot(flat, y - s.y); // sur une paroi, elle marche à la verticale
      s.gait += (moved / (STRIDE * 0.75)) * TAU;
      s.walk += ((moved / Math.max(dt, 1e-4) > 0.3 ? 1 : 0) - s.walk) * k;
      s.pitch += ((moved > 1e-4 ? -Math.atan2(y - s.y, flat) : 0) - s.pitch) * k;
      s.x = x; s.y = y; s.z = z;
      if (y > 0.5 && Math.hypot(x - NEST.x, z - NEST.z) < 0.45) continue; // au fond du trou du nid
      // au sol, chacune tient sa droite : deux files qui se croisent, jamais une seule ligne
      s.off += ((w.state === 'travel' && y < 0.5 ? 0.14 + 0.36 * w.lane : 0) - s.off) * Math.min(1, dt * 2.5);
      this.swarm.add({
        x: x - Math.cos(w.yaw) * s.off, y, z: z + Math.sin(w.yaw) * s.off, scale: 0.75, yaw: w.yaw, pitch: s.pitch, gait: s.gait, walk: s.walk, bite: w.biteT, load: ws.load > 0 ? clamp(w.load / ws.load, 0, 1) : 0, loadColor: tint(crumbColor(Math.max(0, w.loadC))),
        time: time + w.id * 1.37, stun: w.stun > 0 ? 1 : 0, color: WORKER, worker: true,
      });
    }
  }
}
const cache = new Map<string, THREE.Color>();
export function tint(hex: string): THREE.Color { let c = cache.get(hex); if (!c) cache.set(hex, (c = new THREE.Color(hex))); return c; }
export type { V3 };
