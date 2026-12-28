// ─────────────────────────────────────────────────────────────
// La fève : une vraie figurine de galette, en porcelaine peinte à la
// main. Un haricot joufflu, son visage, sa frise bleue aux couleurs du
// gâteau, son filet d'or, et sa couronne sertie.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { crumbColor } from '../core/cfg';
import { TAU } from '../core/math';
import { propMat, surf } from './gfx';
import { Builder, defMat } from './models';

let _body: THREE.BufferGeometry | null = null, _crown: THREE.BufferGeometry | null = null;
// le corps : des anneaux le long d'un arc, plus ventru en bas
function body(): THREE.BufferGeometry {
  if (_body) return _body;
  const NV = 34, NU = 40, P: number[] = [], S: number[] = [], I: number[] = [];
  for (let j = 0; j <= NV; j++) {
    const s = -Math.cos((j / NV) * Math.PI), f = s * 1.32, cx = 0.21 - 0.33 * Math.cos(f), cy = 0.465 + 0.36 * Math.sin(f), tx = 0.33 * Math.sin(f), ty = 0.36 * Math.cos(f), tl = Math.hypot(tx, ty), nx = ty / tl, ny = -tx / tl;
    const r = 0.228 * Math.sqrt(Math.max(0, 1 - Math.abs(s) ** 3)) * (1 - 0.06 * s);
    for (let i = 0; i <= NU; i++) {
      const a = (i / NU) * TAU, side = Math.sin(a), front = Math.cos(a), seam = side > 0 ? 1 - 0.09 * Math.exp(-((front / 0.22) ** 2)) * Math.exp(-((s / 0.42) ** 2)) : 1; // le petit creux du germe
      P.push(cx + nx * side * r * seam, cy + ny * side * r * seam, front * r); S.push(s, side);
    }
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + NU + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('bq', new THREE.Float32BufferAttribute(S, 2)); g.setIndex(I); g.computeVertexNormals();
  // couture refermée : mêmes normales des deux côtés
  const N = g.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let j = 0; j <= NV; j++) { const a = j * (NU + 1), b = a + NU; v.fromBufferAttribute(N, a).add(w.fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  for (const j of [0, NV]) for (let i = 0; i <= NU; i++) N.setXYZ(j * (NU + 1) + i, j ? 0.6 : 0.6, j ? 0.8 : -0.8, 0);
  // orientée vers l'extérieur ?
  v.fromBufferAttribute(N, 17 * (NU + 1)); if (v.z < 0) { for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); for (let i = 0; i < I.length; i += 3) { const q = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = q; } g.setIndex(I); for (const j of [0, NV]) for (let i = 0; i <= NU; i++) N.setXYZ(j * (NU + 1) + i, 0.6, j ? 0.8 : -0.8, 0); }
  g.computeBoundingSphere(); return (_body = g);
}
function crown(): THREE.BufferGeometry {
  if (_crown) return _crown;
  const B = new Builder(), gold = defMat('#f7c23c', { rough: 0.18, metal: 0.75, glow: 0.12 }), ruby = defMat('#d3122f', { kind: 3, rough: 0.06 }), sapphire = defMat('#1f56c9', { kind: 3, rough: 0.06 }), velvet = defMat('#8f1430', { rough: 0.95 }), n = 40;
  // bandeau ajouré : cinq pointes festonnées, deux faces
  const ring: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), h = 0.075 + 0.105 * Math.abs(Math.cos(a * 2.5)) ** 2.2;
    ring.push([[0.15, 0, 1], [0.158, 0.03, 1], [0.15, 0.045, 1], [0.172, h, 1], [0.158, h + 0.004, -0.2], [0.137, 0.04, -1], [0.138, 0, -1]].map(([r, y, o]) => B.vertex(c * r, y, s * r, c * o, o > 0 ? 0.25 : 0.4, s * o, gold)));
  }
  for (let i = 0; i < n; i++) { const p = ring[i], q = ring[(i + 1) % n]; for (let k = 0; k < p.length - 1; k++) { B.tri(p[k], p[k + 1], q[k + 1]); B.tri(p[k], q[k + 1], q[k]); } }
  B.at(new THREE.SphereGeometry(0.135, 20, 8, 0, TAU, 0, Math.PI / 2), velvet, 0, 0.02, 0, 0, 0, 0, 1, 0.55, 1);
  for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5, c = Math.cos(a), s = Math.sin(a); B.at(new THREE.SphereGeometry(0.026, 12, 9), gold, c * 0.17, 0.2, s * 0.17); B.at(new THREE.OctahedronGeometry(0.026, 1), i % 2 ? sapphire : ruby, c * 0.163, 0.082, s * 0.163, 0, -a, 0, 0.7, 1.1, 1); }
  return (_crown = B.build());
}
const paint = (cake: number) => surf({
  cut: false, uniforms: { bCol: { value: new THREE.Color(crumbColor(cake)) } }, fdecl: 'uniform vec3 bCol;', side: THREE.DoubleSide,
  decl: 'VARY vec3 vO; VARY vec2 vQ;', vdecl: 'in vec2 bq;', vert: 'vO = P; vQ = bq;',
  frag: `vec3 p = vO; float px = max(length(fwidth(p.xy)), .0008), fr = step(0., p.z), n = vn(p * 9.);
    #define INK(d) (1. - smoothstep(-px, px, d))
    vec3 cream = mix(vec3(.86, .70, .47), vec3(.93, .81, .60), n), blue = vec3(.035, .12, .46), gold = vec3(.86, .56, .13), pink = vec3(.93, .30, .26); s.col = cream; float metal = 0.;
    // frise de Delft autour du ventre : festons, points, petites fleurs de la couleur du gâteau
    float an = atan(p.x + .05, p.z) / ${TAU.toFixed(5)}, h = p.y - .02 * sin(an * 6.283), cell = fract(an * 9.) - .5, id = floor(an * 9.), w = cell * .17;
    float band = INK(abs(h - .27) - .088); s.col = mix(s.col, mix(blue, blue * 1.7, n * .5), band);
    float pet = 9.; for (int k = 0; k < 5; k++) { float a = float(k) * 1.2566 + .3; pet = min(pet, length(vec2(w, h - .27) - vec2(cos(a), sin(a)) * .032) - .021); }
    s.col = mix(s.col, cream, INK(pet - .009) * band); s.col = mix(s.col, bCol * 1.05, INK(pet) * band); s.col = mix(s.col, gold, INK(length(vec2(w, h - .27)) - .015) * band);
    float scal = abs(h - .372 - .022 * abs(sin(an * 6.283 * 9.))) - .006; s.col = mix(s.col, blue, INK(scal)); s.col = mix(s.col, blue, INK(length(vec2(w, h - .425)) - .011));
    float rim = min(abs(h - .362), abs(h - .178)) - .0075; metal = INK(rim); s.col = mix(s.col, gold, metal);
    // le germe, côté creux : une couture caramel
    s.col = mix(s.col, vec3(.42, .20, .07), INK(length(vec2(p.z * 2.4, (p.y - .47) * .7)) - .062) * step(.12, vQ.y));
    // le visage
    vec2 f = p.xy - vec2(-.062, .665); float ex = abs(f.x) - .078; vec2 e = vec2(ex, f.y);
    s.col = mix(s.col, pink, (1. - smoothstep(.012, .06, length(vec2(abs(f.x) - .135, f.y + .056)))) * .75 * fr);
    s.col = mix(s.col, vec3(.02, .012, .02), INK(length(e * vec2(1.25, 1.)) - .038) * fr);
    s.col = mix(s.col, vec3(1.), max(INK(length(vec2(f.x - .078 * sign(f.x) + .012, f.y - .016)) - .013), INK(length(vec2(f.x - .078 * sign(f.x) - .012, f.y + .016)) - .006)) * fr);
    float arc = abs(length(f - vec2(0., -.02)) - .052) - .0085; s.col = mix(s.col, vec3(.25, .05, .04), INK(max(arc, f.y + .045)) * fr);
    // faïence : émail épais, craquelures à peine visibles
    #if QUALITY > 0
    vec2 cr = cells(p * 11.); s.col *= 1. - .10 * smoothstep(.42, .62, cr.x); N = bump(N, W, (vn(p * 5.) * .02 + (1. - band) * .003) * .6);
    #endif
    s.metal = metal * .6; s.rough = mix(.16, .24, metal); s.spec = .8; s.coat = .9; s.sss = .25 * (1. - band); s.rim = .15; s.glow = s.col * .03;`,
});
// posée debout, le visage vers +z ; environ un bloc de haut
export function beanModel(cake: number): THREE.Group {
  const g = new THREE.Group(), c = new THREE.Mesh(crown(), propMat()); c.position.set(0.03, 0.905, 0); c.rotation.z = -0.1; c.scale.setScalar(1);
  g.add(new THREE.Mesh(body(), paint(cake)), c); return g;
}
