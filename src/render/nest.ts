// ─────────────────────────────────────────────────────────────
// La fourmilière : une butte de terre et d'aiguilles de pin adossée à
// une vieille souche moussue. Le sol affiché est exactement le relief
// de la simulation (terrain.ts) : on marche sur ce que l'on voit.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { NEST, NEST_DOCKS } from '../core/cfg';
import { TAU, clamp, mulberry, smoothstep } from '../core/math';
import { STUMP, nestSoil, noise2 } from '../sim/terrain';
import { castShadow, gfx, solidMat, surf } from './gfx';
import { Builder, defMat } from './models';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const H = (x: number, z: number) => nestSoil(x, z);
const normalAt = (x: number, z: number, e = 0.12) => V(H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e)).normalize();
const nearDock = (x: number, z: number, m: number) => NEST_DOCKS.some(d => { const u = d.x + 0.5 - NEST.x, w = d.z + 0.5 - NEST.z, k = Math.max(0, x * d.ox + z * d.oz); return k > 4 && Math.hypot(x - (d.ox ? k * d.ox : u), z - (d.oz ? k * d.oz : w)) < m; });

// tube souple de rayon variable (racines, branches)
export function branch(b: Builder, pts: THREE.Vector3[], r0: number, r1: number, mat: number, seg = 8, knots = 0.12, div = 4) {
  const c = new THREE.CatmullRomCurve3(pts), n = pts.length * div, f = c.computeFrenetFrames(n), ring: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = c.getPoint(t), r = (r0 + (r1 - r0) * t) * (1 + knots * Math.sin(i * 2.3) + knots * 0.6 * Math.sin(i * 5.1)), row: number[] = [];
    for (let k = 0; k < seg; k++) { const a = (k / seg) * TAU, d = f.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(f.binormals[i], Math.sin(a)), q = r * (1 + 0.1 * Math.sin(k * 2.9 + i)); row.push(b.vertex(p.x + d.x * q, p.y + d.y * q, p.z + d.z * q, d.x, d.y, d.z, mat, 0.95)); }
    ring.push(row);
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) { const m = (k + 1) % seg; b.tri(ring[i][k], ring[i + 1][k], ring[i + 1][m]); b.tri(ring[i][k], ring[i + 1][m], ring[i][m]); }
  const e = c.getPoint(1), d = c.getTangent(1), tip = b.vertex(e.x + d.x * r1, e.y + d.y * r1, e.z + d.z * r1, d.x, d.y, d.z, mat); for (let k = 0; k < seg; k++) b.tri(ring[n][k], tip, ring[n][(k + 1) % seg]);
}

// ───── La butte ─────
// terre, aiguilles tassées et graviers : la même matière sur la butte et, en fondu, dans l'herbe autour
export const DIRT = `vec3 nestDirt(vec3 W, float y, float hr, out float nd, out float peb) {
      float c = vn(W * 2.3), big = fbm1(W * .22); vec3 col;
      vec3 humus = vec3(.075, .042, .022), earth = vec3(.21, .115, .055), sand = vec3(.40, .255, .135);
      col = mix(humus, earth, smoothstep(.1, 1.3, y + big * 1.3 - .5));
      col = mix(col, sand, smoothstep(1.7, .95, hr + (c - .5) * .9) * .85 + .3 * smoothstep(.55, .75, big));
      // aiguilles tassées : fibres croisées
      vec2 u = W.xz * 1.; float a1 = floor(vn(W * .9) * 6.) * .55, f1 = vn(vec3(dot(u, vec2(cos(a1), sin(a1))) * 2.2, y, dot(u, vec2(-sin(a1), cos(a1))) * 26.)), f2 = vn(vec3(dot(u, vec2(cos(a1 + 1.1), sin(a1 + 1.1))) * 24., y + 7., dot(u, vec2(-sin(a1 + 1.1), cos(a1 + 1.1))) * 2.));
      nd = smoothstep(.62, .8, max(f1, f2)) * smoothstep(1.1, 1.8, hr);
      col = mix(col, vec3(.36, .19, .075) * (.7 + .6 * c), nd * .65);
      vec2 pb = cells(W * 5.); peb = 1. - smoothstep(.16, .26, pb.x); peb *= step(.72, pb.y); col = mix(col, mix(vec3(.34, .29, .23), vec3(.5, .4, .28), fract(pb.y * 9.)), peb);
      return col; }`;
function mound() {
  const NR = gfx.quality ? 96 : 60, NA = gfx.quality ? 220 : 130, RM = 7.4, P: number[] = [], C: number[] = [], I: number[] = [];
  for (let j = 0; j <= NR; j++) {
    const r = RM * (j / NR) ** 1.12;
    for (let i = 0; i < NA; i++) {
      const a = (i / NA) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, h = H(x, z); let s = 0;
      for (let k = 0; k < 6; k++) { const q = (k / 6) * TAU; s += H(x + Math.cos(q) * 0.45, z + Math.sin(q) * 0.45); }
      // au bord, elle plonge franchement sous la prairie : jamais deux surfaces à la même hauteur (sinon ça clignote)
      const rim = 6.65 + 0.4 * noise2(Math.cos(a) * 4 + 9, Math.sin(a) * 4 + 9); P.push(x, h - 0.6 * smoothstep(rim, rim + 0.45, r), z); C.push(clamp(1 - (s / 6 - h) * 2.6, 0.35, 1.25)); // creux sombres, arêtes claires
    }
  }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const m = (i + 1) % NA, a = j * NA + i, b = j * NA + m, c = a + NA, d = b + NA; I.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('cav', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I); g.computeVertexNormals();
  return new THREE.Mesh(g, surf({
    decl: 'VARY float vCav;', vdecl: 'in float cav;', vert: 'vCav = cav;', fdecl: DIRT,
    frag: `vec3 q = W - vec3(${NEST.x}, 0., ${NEST.z}); float hr = length(q.xz), g = vn(W * 11.), c = vn(W * 2.3);
      float nd, peb; s.col = nestDirt(W, q.y, hr, nd, peb);
      float moss = smoothstep(.56, .7, fbm(W * .7 + 4.)) * smoothstep(.2, 1., q.y) * smoothstep(3.1, 1.6, q.y) * smoothstep(.55, .85, G.y); s.col = mix(s.col, mix(vec3(.07, .16, .02), vec3(.2, .34, .04), g), moss * .85);
      s.col *= (.74 + .34 * g + .12 * c) * mix(.5, 1., vCav);
      float hole = 1. - smoothstep(.35, 1.15, hr); s.col *= mix(1., .03, hole); s.ao = clamp(vCav, 0., 1.) * (1. - hole * .95) * mix(.8, 1., smoothstep(0., .5, q.y));
      s.rough = mix(.95, .7, peb); s.rim = moss * .3; N = bump(N, W, g * .035 + nd * .03 + peb * .05 + moss * .03 * c);`,
  }));
}

// ───── La souche : plaques d'écorce sculptées, cassure en échardes, contreforts, nœud creux, racines du même bois ─────
const rand2 = (i: number, k: number) => { const v = Math.sin(i * 269.5 + k * 183.3) * 43758.5453; return v - Math.floor(v); };
// réseau de plaques allongées, périodique en u (n plaques par tour) : [relief 0 crevasse → 1 plaque, teinte de la plaque]
function plates(u: number, v: number, n: number, seed: number): [number, number] {
  const i = Math.floor(u), j = Math.floor(v); let f1 = 9, f2 = 9, id = 0;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const I = (((i + a) % n) + n) % n + seed * 57, J = j + b, d = (i + a + 0.15 + 0.7 * rand2(I, J) - u) ** 2 + (J + 0.1 + 0.8 * rand2(I + 31, J + 17) - v) ** 2;
    if (d < f1) { f2 = f1; f1 = d; id = rand2(I + 7, J + 3); } else if (d < f2) f2 = d;
  }
  return [smoothstep(0.02, 0.23, Math.sqrt(f2) - Math.sqrt(f1)), id];
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
// racines : x, z, hauteur en plus du sol ; rayons de départ et d'arrivée
const ROOTS: [number[][], number, number][] = [
  [[[3.05, 3.1, 0.75], [2.55, 2.55, 0.42], [1.85, 2.55, 0.05], [0.9, 2.95], [-0.2, 2.75], [-1.1, 3.4], [-1.9, 4.2], [-2.5, 5.1, -0.25]], 0.42, 0.06],
  [[[3.8, 3.2, 0.8], [4.35, 2.65, 0.38], [4.5, 1.95, 0.05], [4.1, 1.35], [4.35, 0.6], [3.6, -0.3], [3.7, -1.3], [3.2, -2.3, -0.2]], 0.4, 0.05],
  [[[3.25, 4.0, 0.75], [3.05, 4.65, 0.35], [2.4, 5.1, 0.02], [1.7, 4.95], [1.2, 5.5], [0.95, 6.1, -0.3]], 0.38, 0.06],
  [[[3.8, 3.85, 0.7], [4.6, 4.2, 0.3], [5.25, 4.2, -0.02], [5.9, 3.7, -0.3]], 0.38, 0.08],
  [[[3.0, 2.8, 0.5], [2.6, 2.2, 0.12], [2.1, 1.6], [2, 0.8], [1.4, 0.25, -0.12]], 0.2, 0.035],
];
function stump() {
  const Q = gfx.quality, P: number[] = [], L: number[] = [], D: number[] = [], I: number[] = [];
  const NA = [132, 260, 340][Q], NV = [54, 110, 150][Q];
  // B : position « déroulée » du bois (les fibres du shader la suivent) ; D : relief, teinte, bois à nu, creux
  const add = (x: number, y: number, z: number, bx: number, by: number, bz: number, h: number, id: number, wood: number, ao: number) => { P.push(x, y, z); L.push(bx, by, bz); D.push(h, id, wood, ao); return P.length / 3 - 1; };
  const grid = (o: number, na: number, n: number) => { for (let j = 0; j < n; j++) for (let i = 0; i < na; i++) { const m = (i + 1) % na, a = o + j * na + i, b = o + j * na + m; I.push(a, b + na, b, a, a + na, b + na); } };

  // tronc
  const legs = ROOTS.map(([p]) => Math.atan2(p[1][1] - STUMP.z, p[1][0] - STUMP.x)), KNOT = { a: 1.05, y: 2.75 };
  const soil = Array.from({ length: NA }, (_, i) => { const a = (i / NA) * TAU; return H(STUMP.x + Math.cos(a) * 1.35, STUMP.z + Math.sin(a) * 1.35); });
  // cassure : haute d'un côté, basse de l'autre, déchirée en lames
  const top = (a: number) => STUMP.h - 0.12 + 0.62 * Math.cos(a + 1.75) + 0.16 * Math.sin(a * 3 + 1) + 0.55 * Math.max(0, noise2(Math.cos(a) * 5 + 20, Math.sin(a) * 5 + 20) - 0.45) + 0.34 * Math.abs(noise2(Math.cos(a) * 17 + 40, Math.sin(a) * 17 + 40) - 0.5);
  const skin = (a: number, y: number, i: number) => {
    const c = Math.cos(a), s = Math.sin(a), up = Math.max(0, y - soil[i]), w = noise2(c * 2.4 + y * 0.5 + 5, s * 2.4 + 5) - 0.5;
    const [p, id] = plates((a / TAU + 1) * 15 + w * 1.5 + 0.25 * Math.sin(y * 1.1), y * 0.92 + w * 0.9, 15, 1), [f] = plates((a / TAU + 1) * 34 + w * 3, y * 2.6 + w * 2, 34, 2);
    let r = 1.03 + 0.05 * Math.sin(a * 3 + 0.5 * y) + 0.05 * Math.sin(a * 5 + 2) + 0.05 * w - 0.03 * y + 0.24 * Math.exp(-up * 1.5);
    for (const l of legs) r += 0.5 * Math.exp(-up * 1.25) * Math.exp(-((wrap(a - l) / 0.3) ** 2)) + 0.07 * Math.exp(-((wrap(a - l) / 0.22) ** 2)) * Math.exp(-up * 0.35);
    let h = p * (0.78 + 0.22 * f), ao = 1;
    const str = Math.abs(noise2(c * 19 + w * 2 + 90, s * 19 + y * 0.45 + 90) - 0.5) * 2, chip = noise2(c * 7 + 30 + id * 9, y * 5.5 + s * 7);
    r += 0.115 * h + 0.045 * id * p + p * (0.05 * str + 0.035 * (chip - 0.5)); h *= 0.72 + 0.4 * str;
    // nœud creux : bourrelet cicatrisé, puis le trou
    const q = Math.hypot(wrap(a - KNOT.a) * 1.15, (y - KNOT.y) * 0.72), lip = Math.exp(-(((q - 0.36) / 0.1) ** 2)), pit = smoothstep(0.32, 0.2, q);
    r += 0.13 * lip - 0.5 * pit - 0.12 * h * smoothstep(0.42, 0.3, q); ao -= 0.93 * smoothstep(0.31, 0.21, q); h = Math.max(h, lip * 0.8);
    return { r, h, id, ao };
  };
  for (let j = 0; j <= NV; j++) for (let i = 0; i < NA; i++) {
    const a = (i / NA) * TAU, y = -0.3 + (top(a) + 0.3) * (j / NV), k = skin(a, y, i), c = Math.cos(a), s = Math.sin(a), R = k.r;
    add(STUMP.x + c * R, y, STUMP.z + s * R, c * 1.15, y, s * 1.15, k.h, k.id, 0, k.ao);
  }
  // dessus : tranche d'écorce, aubier arraché en échardes, cœur pourri en cuvette
  const T = [8, 22, 30][Q];
  for (let j = 0; j <= T; j++) for (let i = 0; i < NA; i++) {
    const a = (i / NA) * TAU, c = Math.cos(a), s = Math.sin(a), R = skin(a, top(a), i).r, t = j / T, r = R * (1 - t) - 0.02 * (j === 0 ? 1 : 0), e = smoothstep(0, 0.42, t);
    const fib = noise2(c * 26 * (0.4 + r) + 60, s * 26 * (0.4 + r) + 60), lame = noise2(c * 8 + 80 + r * 2, s * 8 + 80), mid = STUMP.h - 0.42 - 0.22 * smoothstep(0.75, 0, r);
    const y = top(a) * (1 - e) + mid * e + (j ? (0.42 * fib * lame + 0.12 * fib) * smoothstep(0.02, 0.12, t) * (1 - 0.75 * smoothstep(0.3, 0.75, t)) - 0.05 : 0);
    add(STUMP.x + c * r, y, STUMP.z + s * r, c * r, y, s * r, fib, lame, j ? 1 : 0.6, 0.55 + 0.45 * smoothstep(0, 0.7, r) * (0.6 + 0.4 * fib));
  }
  grid(0, NA, NV + 1 + T);

  // racines et moignon de branche : tubes à l'écorce plissée
  const tube = (pts: THREE.Vector3[], r0: number, r1: number, seed: number, cut = false) => {
    const c = new THREE.CatmullRomCurve3(pts), len = c.getLength(), n = Math.round(len * [5, 13, 18][Q]), na = [9, 18, 24][Q], f = c.computeFrenetFrames(n), o = P.length / 3, np = Math.max(4, Math.round(r0 * 20));
    for (let i = 0; i <= n + (cut ? 2 : 0); i++) {
      const end = Math.max(0, i - n), t = Math.min(1, i / n), p = c.getPointAt(t), r = (r1 + (r0 - r1) * (1 - t) ** 1.35) * (1 + 0.14 * Math.sin(t * len * 2.1 + seed) * (1 - t)) * [1, 0.72, 0][end], v = t * len;
      for (let k = 0; k < na; k++) {
        const a = (k / na) * TAU, ca = Math.cos(a), sa = Math.sin(a), w = noise2(ca * 1.6 + v * 1.1 + seed * 9, sa * 1.6 + 5) - 0.5, [h, id] = plates((k / na + 1) * np + w * 1.2, v * 1.5 + w, np, seed + 3), q = end ? r : r * (0.92 + 0.22 * h + 0.24 * w);
        const N = f.normals[Math.min(i, n)], B = f.binormals[Math.min(i, n)], dx = N.x * ca + B.x * sa, dy = N.y * ca + B.y * sa, dz = N.z * ca + B.z * sa, jag = end || (cut && i === n) ? 0.12 * noise2(ca * 9 + 3, sa * 9 + end * 5) : 0, g = f.tangents[Math.min(i, n)];
        add(p.x + dx * q + g.x * jag, p.y + dy * q + g.y * jag, p.z + dz * q + g.z * jag, ca * r0 + seed * 5, v, sa * r0, h, id, end ? 1 : 0, 1);
      }
    }
    const G = I.length; grid(o, na, n + (cut ? 2 : 0)); for (let i = G; i < I.length; i += 3) { const z = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = z; }
  };
  ROOTS.forEach(([p, r0, r1], i) => tube(p.map(([x, z, y = 0]) => V(x, H(x, z) + y + 0.08, z)), r0, r1, i + 1));
  { const a = 0.3, x = STUMP.x, z = STUMP.z, c = Math.cos(a), s = Math.sin(a); tube([V(x + c * 0.7, 3.2, z + s * 0.7), V(x + c * 1.15, 3.42, z + s * 1.15), V(x + c * 1.55, 3.78, z + s * 1.5), V(x + c * 1.75, 4.2, z + s * 1.62)], 0.27, 0.17, 7, true); }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('bk', new THREE.Float32BufferAttribute(L, 3)); g.setAttribute('bd', new THREE.Float32BufferAttribute(D, 4)); g.setIndex(I); g.computeVertexNormals();
  return new THREE.Mesh(g, surf({
    decl: 'VARY vec3 vB; VARY vec4 vD;', vdecl: 'in vec3 bk; in vec4 bd;', vert: 'vB = bk; vD = bd;',
    frag: `vec3 q = W - vec3(${NEST.x + STUMP.x}, 0., ${NEST.z + STUMP.z}); float r = length(q.xz), wd = smoothstep(.45, .75, vD.z), px = length(fwidth(vB)), h = vD.x, det = 1. - smoothstep(.02, .12, px);
      // écorce : fibres dans le sens du bois, écailles, plaques de teintes différentes, arêtes délavées par la pluie
      float fib = vn(vec3(vB.x * 15., vB.y * 1.7, vB.z * 15.)), fin = vn(vec3(vB.x * 34., vB.y * 5., vB.z * 34.)), flk = vn(vec3(vB.x * 5., vB.y * 11., vB.z * 5.) + fib), g = vn(W * 9.), gr = 1. - abs(2. * vn(vec3(vB.x * 21., vB.y * 1.3, vB.z * 21.) + 3.) - 1.), cr = smoothstep(.80, .97, gr); // cr : gerçures fines
      vec3 deep = vec3(.045, .024, .013), mid = mix(vec3(.17, .092, .048), vec3(.235, .15, .09), vD.y), crest = mix(vec3(.36, .255, .165), vec3(.40, .325, .25), g);
      vec3 bark = mix(deep, mid, smoothstep(.02, .5, h)); bark = mix(bark, crest, smoothstep(.55, 1., h) * smoothstep(.25, .75, fib * .6 + flk * .4) * .8); bark *= (.66 + .36 * fib + .3 * fin) * (1. - .62 * cr * smoothstep(.2, .6, h));
      vec2 lc = cells(W * 1.9 + .3 * vn(W * 6.)); float lich = (1. - smoothstep(.2, .34, lc.x)) * step(.66, lc.y) * smoothstep(.4, .8, h) * smoothstep(.3, .6, g + .2); bark = mix(bark, vec3(.40, .45, .31) * (.75 + .4 * fin), lich * .7);
      // bois à nu : cernes sur le plat, fibres sur les échardes, cœur pourri
      float ring = .5 + .5 * sin((r + .035 * vn(vec3(q.xz * 3., 1.)) ) * 78.), flat_ = smoothstep(.55, .9, G.y), ray = smoothstep(.74, .9, vn(vec3(normalize(q.xz + 1e-4) * 9., r * .6)));
      vec3 heart = mix(vec3(.44, .265, .125), vec3(.72, .51, .29), mix(fib, ring * .55 + fin * .3, flat_)) * mix(.55, 1.08, h) * mix(1., .6, ray * flat_); heart = mix(heart, vec3(.10, .052, .026) * (.7 + .8 * g), smoothstep(.62, .2, r + .3 * (g - .5)) * step(${(STUMP.h - 1.2).toFixed(2)}, W.y));
      s.col = mix(bark, heart, wd);
      // mousse : au pied, au nord, dans le creux des crevasses puis par-dessus
      float mo = smoothstep(.50, .66, fbm(W * .8 + 2.) + .24 * max(G.y, 0.) + .17 * dot(G, vec3(-.55, 0., -.6)) + .16 * smoothstep(1.4, .1, W.y) - .07 * smoothstep(1.5, 4., W.y) - .07 * h) * (1. - .6 * wd), tuft = vn(W * 17.);
      s.col = mix(s.col, mix(vec3(.045, .10, .012), vec3(.23, .36, .05), tuft) , mo * .93);
      s.col *= mix(.12, 1., vD.w); s.ao = vD.w * mix(.6, 1., smoothstep(0., .9, W.y)) * mix(mix(.4, 1., smoothstep(0., .6, h)), 1., max(wd, mo * .6)); s.rough = mix(.93, .8, wd); s.rim = mo * .4; s.sss = mo * .3; ink = .8;
      N = bump(N, W, (mix((fib * .05 + flk * .04 + fin * .022 - cr * .045) * smoothstep(.1, .5, h), mix(fib * .04, ring * .008 - ray * .02, flat_), wd) * (1. - mo) + mo * (tuft * .05 + vn(W * 31.) * .02)) * det);`,
  }));
}

// ───── Une entrée : disque sombre où l'on devine un tunnel et sa lampe ─────
const mouthMat = () => surf({
  decl: 'VARY vec3 vL; VARY vec3 vE;', vert: 'vL = P; vE = (inverse(M) * vec4(cameraPosition, 1.)).xyz;', unlit: true,
  frag: `vec3 d = normalize(vL - vE); float A = max(dot(d.xy, d.xy), 1e-4), B = dot(vL.xy, d.xy), D = sqrt(max(B * B - A * (dot(vL.xy, vL.xy) - 1.), 0.)), t = (D - B) / A, z = max(0., -d.z * t); vec3 hp = vL + d * t;
    float an = atan(hp.y, hp.x), n = vn(vec3(an * 2.2, z * 3., 2.)), end = smoothstep(2.6, 3.4, z);
    s.col = vec3(.13, .068, .032) * (.55 + .9 * n) * exp(-z * 1.25) + vec3(1., .42, .1) * (.16 * exp(-abs(z - 2.2) * 1.6) + .3 * end * smoothstep(4.6, 2.8, z)) * (.92 + .08 * sin(uTime * 7. + vE.x)); ink = 0.;`,
});

// entrées secondaires : angle, distance, taille
const HOLES = [[-1.05, 2.45, 0.46], [-2.35, 3.35, 0.4], [2.45, 3.2, 0.5], [0.2, 2.75, 0.42], [1.55, 3.6, 0.38], [-0.35, 3.75, 0.3]];
export function buildNest(scene: THREE.Scene, halo: (x: number, y: number, z: number, r: number, c: string, k: number) => THREE.Object3D) {
  const rnd = mulberry(77), root = new THREE.Group(), O = V(NEST.x, 0, NEST.z); root.position.copy(O); scene.add(root);
  const soil = mound(), trunk = stump(), Q = gfx.quality; root.add(soil, trunk); castShadow(soil); castShadow(trunk);
  const b = new Builder(), M = new THREE.Matrix4(), q = new THREE.Quaternion();
  const twig = [defMat('#7a4a22', { kind: 1, scale: 0.3, rough: 0.8 }), defMat('#a06a30', { kind: 1, scale: 0.3, rough: 0.75 }), defMat('#5b3a1e', { kind: 1, scale: 0.3, rough: 0.85 }), defMat('#c08a45', { kind: 1, scale: 0.3, rough: 0.7 })];
  const plank = defMat('#b98a52', { kind: 1, scale: 0.35, rough: 0.7 }), iron = defMat('#3a3430', { kind: 5, scale: 0.4, metal: 0.5 }), glow = defMat('#ffb347', { kind: 16, glow: 2.2 }), rope = defMat('#d8c08a', { kind: 4, scale: 0.12, rough: 0.9 });

  // aiguilles de pin et brindilles, couchées dans le sens de la pente
  const needle = new THREE.CylinderGeometry(0.35, 1, 1, 4, 1, true), far = (x: number, z: number) => Math.hypot(x - STUMP.x, z - STUMP.z) < STUMP.r + 0.35 || nearDock(x, z, 1.1);
  for (let i = 0, m = [260, 720, 1100][Q]; i < m; i++) {
    const a = rnd() * TAU, r = 1.25 + 5 * rnd() ** 0.8, x = Math.cos(a) * r, z = Math.sin(a) * r, h = H(x, z); if (h < 0.12 && rnd() < 0.7 || far(x, z)) continue;
    const n = normalAt(x, z, 0.2), down = V(n.x, 0, n.z).addScaledVector(V(Math.cos(i * 2.4), 0, Math.sin(i * 2.4)), 0.35).addScaledVector(n, 0.02); down.addScaledVector(n, -down.dot(n)).normalize().addScaledVector(n, 0.1 * rnd() - 0.02).normalize();
    const big = i % 13 === 0, L = big ? 0.8 + 0.9 * rnd() : 0.35 + 0.5 * rnd(), w = big ? 0.035 + 0.03 * rnd() : 0.011 + 0.012 * rnd();
    b.add(needle, M.compose(V(x, h + w * 0.8, z), q.setFromUnitVectors(UP, down), V(w, L, w)), twig[i % 4], 0.95);
  }
  // grains, graviers et galets (jamais devant une entrée)
  const stones = ['#7d7466', '#94846b', '#5f574d', '#a88a5c', '#6b553f'].map(c => defMat(c, { kind: 9, scale: 0.2, rough: 0.8 })), peb = new THREE.IcosahedronGeometry(1, 1); { const p = peb.attributes.position; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), k = 1 + 0.16 * Math.sin(v.x * 5 + v.z * 3) + 0.1 * Math.sin(v.y * 7); p.setXYZ(i, v.x * k, v.y * k * 0.7, v.z * k); } peb.computeVertexNormals(); }
  for (let i = 0, m = [50, 130, 190][Q]; i < m; i++) { const a = rnd() * TAU, r = i % 3 ? 4.2 + 2.9 * rnd() : 1.2 + 3.6 * rnd(), x = Math.cos(a) * r, z = Math.sin(a) * r; if (far(x, z) || (z < -4.2 && Math.abs(x) < 1.2) || HOLES.some(([a2, r2, s2]) => Math.hypot(x - Math.cos(a2) * r2, z - Math.sin(a2) * r2) < s2 + 0.45)) continue; const s = (i % 11 === 0 ? 0.2 + 0.2 * rnd() : 0.045 + 0.09 * rnd()); b.at(peb, stones[i % 5], x, H(x, z) + s * 0.25, z, rnd() * 0.5, rnd() * TAU, 0, s, s, s * (0.8 + 0.4 * rnd())); }

  // l'escalier de demi-rondins, en spirale jusqu'au sommet
  const step = new THREE.CylinderGeometry(0.075, 0.075, 0.62, 8).rotateZ(Math.PI / 2);
  for (let i = 0; i < 34; i++) { const t = i / 33, a = -Math.PI / 2 - 0.35 - t * 3.7, r = 4.9 - 3.5 * t, x = Math.cos(a) * r, z = Math.sin(a) * r; b.at(step, i % 3 ? plank : twig[1], x, H(x, z) + 0.05, z, 0, Math.atan2(Math.cos(a + 0.35), Math.sin(a + 0.35)) + Math.PI, 0.02 * Math.sin(i * 5)); }

  // entrées secondaires : bourrelet de terre, cadre de brindilles, tunnel en trompe-l'œil
  const mm = mouthMat(), disc = new THREE.CircleGeometry(1, 28), rim = new THREE.TorusGeometry(1.06, 0.17, 8, 30), clod = defMat('#6b4426', { kind: 9, scale: 0.18, rough: 0.95, bump: 1.4 });
  { const p = rim.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = 1 + 0.07 * Math.sin(a * 7) + 0.05 * Math.sin(a * 13 + p.getZ(i) * 9); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * (1 + 0.4 * Math.sin(a * 5))); } rim.computeVertexNormals(); }
  for (const [ang, rad, s] of HOLES) {
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad, n = normalAt(x, z, 0.45), y = H(x, z); n.y *= 0.45; n.normalize();
    const c = V(x, y + 0.12 * s, z).addScaledVector(n, 0.13), R = new THREE.Matrix4().lookAt(n, V(0, 0, 0), UP).setPosition(c), sc = new THREE.Matrix4().makeScale(s, s * 0.92, s);
    const d = new THREE.Mesh(disc, mm); d.matrixAutoUpdate = false; d.matrix.multiplyMatrices(R, sc); root.add(d);
    b.add(rim, d.matrix, clod, 0.9);
    // collerette de grains sortis du trou
    for (let i = 0; i < (Q ? 22 : 10); i++) { const a = -Math.PI * (0.05 + 0.9 * rnd()), k = 1.15 + 0.55 * rnd(), gx = c.x + (R.elements[0] * Math.cos(a) + R.elements[4] * Math.sin(a)) * s * k, gz = c.z + (R.elements[2] * Math.cos(a) + R.elements[6] * Math.sin(a)) * s * k, g = 0.03 + 0.05 * rnd(); b.at(peb, i % 3 ? clod : stones[3], gx, H(gx, gz) + g * 0.3, gz, 0, rnd() * 6, 0, g); }
    if (s > 0.41) {
      const side = V(R.elements[0], R.elements[1], R.elements[2]), up = V(R.elements[4], R.elements[5], R.elements[6]);
      const at = (u: number, v: number, o = 0.1) => c.clone().addScaledVector(side, u * s).addScaledVector(up, v * s).addScaledVector(n, o);
      branch(b, [at(-1.16, -1), at(-1.12, 0), at(-1.04, 1.12)], 0.05, 0.04, twig[0], 7, 0.1); branch(b, [at(1.16, -1), at(1.1, 0), at(1.06, 1.12)], 0.05, 0.04, twig[2], 7, 0.1); branch(b, [at(-1.5, 1.08, 0.13), at(0, 1.2, 0.15), at(1.5, 1.05, 0.13)], 0.055, 0.045, twig[1], 7, 0.1);
      const L = at(1.35, 0.55, 0.22); b.at(new THREE.SphereGeometry(0.075, 10, 8), glow, L.x, L.y, L.z).at(new THREE.CylinderGeometry(0.05, 0.075, 0.04, 8), iron, L.x, L.y + 0.075, L.z); branch(b, [at(1.45, 1.05, 0.13), L.clone().add(V(0, 0.09, 0))], 0.008, 0.008, iron, 4, 0); scene.add(halo(L.x + O.x, L.y, L.z + O.z, 0.6, '#ffb45a', 0.4));
    }
  }

  // champignons : langues sur la souche, petite famille au pied
  const cap = defMat('#c9803f', { kind: 8, scale: 0.6, rough: 0.5 }), capR = defMat('#cf3a28', { kind: 11, rough: 0.35 }), pale = defMat('#f1e2c4', { kind: 10, scale: 0.3, rough: 0.8 }), dot = defMat('#fff6e6', { rough: 0.8 });
  const shelf = new THREE.SphereGeometry(1, 26, 10, 0, TAU, 0, Math.PI / 2), mush = (x: number, z: number, h: number, w: number, red: boolean, lean = 0.1) => {
    const y = H(x, z) - 0.05, tx = x + lean * h, prof = [[0.01, 0.55], [0.3, 0.52], [0.62, 0.38], [0.88, 0.12], [1, -0.12], [0.9, -0.16], [0.5, -0.02], [0.14, 0]].map(([r, v]) => new THREE.Vector2(r * w, v * w));
    branch(b, [V(x, y, z), V(x + lean * h * 0.3, y + h * 0.5, z), V(tx, y + h, z)], w * 0.24, w * 0.15, pale, 10, 0.04); b.at(new THREE.LatheGeometry(prof, 28), red ? capR : cap, tx, y + h, z, lean * 0.6, 0, -lean); b.at(new THREE.TorusGeometry(w * 0.2, w * 0.045, 6, 16).rotateX(Math.PI / 2), pale, x + lean * h * 0.7, y + h * 0.7, z);
    if (red) for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.25 + 0.06 * i, v = 0.5 - 0.42 * r * r * 1.5; b.at(new THREE.SphereGeometry(w * 0.085, 7, 5), dot, tx + Math.cos(a) * r * w, y + h + v * w, z + Math.sin(a) * r * w, 0, 0, 0, 1, 0.5, 1); }
  };
  mush(-3.9, 3.3, 1.15, 0.62, true, -0.12); mush(-4.6, 2.75, 0.72, 0.4, true, 0.14); mush(-3.45, 4.05, 0.5, 0.3, true, 0.1); mush(4.9, -2.8, 0.62, 0.36, false, 0.1); mush(5.25, -2.3, 0.42, 0.27, false, 0.2); mush(4.5, -3.25, 0.34, 0.22, false, -0.1);
  for (const [a, y, s] of [[-2.2, 3.5, 0.5], [-1.75, 4, 0.4], [-2.55, 4.25, 0.34], [2.9, 2.6, 0.46], [2.5, 3.1, 0.36], [-0.6, 3.6, 0.42]]) { const x = STUMP.x + Math.cos(a) * 1.02, z = STUMP.z + Math.sin(a) * 1.02; b.at(shelf, cap, x, y, z, 0, 0, 0, s, s * 0.3, s).at(shelf, pale, x, y, z, Math.PI, 0, 0, s * 0.97, s * 0.12, s * 0.97); }

  // un gland, sa cupule, et des feuilles tombées
  const nut = defMat('#a8743a', { kind: 1, scale: 0.9, rough: 0.35, bump: 0.4 }), cup = defMat('#6d4a2a', { kind: 2, scale: 0.28, rough: 0.8 });
  const acorn = new THREE.LatheGeometry([[0.01, -0.62], [0.05, -0.56], [0.2, -0.46], [0.33, -0.2], [0.36, 0.1], [0.33, 0.25]].map(([r, y]) => new THREE.Vector2(r, y)), 26), hat = new THREE.LatheGeometry([[0.34, 0.12], [0.41, 0.16], [0.41, 0.28], [0.3, 0.44], [0.08, 0.5], [0.045, 0.52], [0.04, 0.72], [0.01, 0.73]].map(([r, y]) => new THREE.Vector2(r, y)), 26);
  for (const [x, z, rx, ry, s, whole] of [[-5.3, -2.6, 1.35, 0.8, 1, 1], [-4.5, -3.4, Math.PI, 0, 0.9, 0], [5.6, -3.6, 1.5, 2.6, 0.85, 1]]) { const y = H(x, z) + (whole ? 0.36 : 0.5) * s; if (whole) b.at(acorn, nut, x, y, z, rx, ry, 0, s); b.at(hat, cup, x, y, z, rx, ry, 0, s); }
  const lm = ['#8f4d1c', '#a86a20', '#6f3516'].map(c => defMat(c, { kind: 12, scale: 0.9, rough: 0.6 }));
  [[-3.75, -2.5, 1.05, 0.4], [2.1, -4.1, 0.85, 2.1], [-5, 0.9, 1, 4.2], [0.3, 4.6, 1, 5.1], [5.4, 1.5, 0.9, 1.2]].forEach(([x, z, s, yaw], i) => {
    const row: number[][] = [], N1 = 14, W = 5, lift = (u: number, v: number) => 0.09 + 0.22 * u * u + 0.18 * Math.abs(v) * Math.sin(u * 3);
    for (let j = 0; j <= N1; j++) { const t = j / N1, wd = 0.42 * Math.sin(Math.PI * Math.min(1, t * 0.96 + 0.02)) ** 0.7 * (1 + 0.22 * Math.sin(t * 21)), r: number[] = []; for (let k = -W; k <= W; k++) { const v = k / W, u = (t - 0.5) * s, w = v * wd * s, px = x + Math.cos(yaw) * u - Math.sin(yaw) * w, pz = z + Math.sin(yaw) * u + Math.cos(yaw) * w, m = normalAt(px, pz, 0.4); r.push(b.vertex(px, H(px, pz) + lift(t, v) * s, pz, m.x, m.y, m.z, lm[i % 3], 0.95)); } row.push(r); }
    for (let j = 0; j < N1; j++) for (let k = 0; k < 2 * W; k++) { b.tri(row[j][k], row[j + 1][k], row[j + 1][k + 1]); b.tri(row[j][k], row[j + 1][k + 1], row[j][k + 1]); }
  });

  // guirlande de lampions, de la souche au portail
  const strand = (p: THREE.Vector3, e: THREE.Vector3, n: number, sag: number) => { const f = (t: number) => p.clone().lerp(e, t).add(V(0, -sag * 4 * t * (1 - t), 0)); branch(b, [0, 0.2, 0.4, 0.6, 0.8, 1].map(f), 0.018, 0.018, rope, 4, 0); for (let i = 1; i <= n; i++) { const c = f(i / (n + 1)); b.at(new THREE.CylinderGeometry(0.035, 0.05, 0.06, 8), iron, c.x, c.y - 0.04, c.z).at(new THREE.SphereGeometry(0.085, 10, 8), glow, c.x, c.y - 0.13, c.z); if (Q) scene.add(halo(c.x + O.x, c.y - 0.13, c.z + O.z, 0.55, '#ffb45a', 0.32)); } };
  strand(V(3.9, 5.3, 2.7), V(4.2, 4.5, -4.1), 6, 0.6); strand(V(2.5, 5.35, 2.9), V(-4.2, 4.5, -4.1), 8, 0.1);

  const deco = new THREE.Mesh(b.build(), solidMat()); root.add(deco); castShadow(deco);
}
