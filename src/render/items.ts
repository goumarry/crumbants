// Objets de la chaîne de production, chacun à la couleur des miettes de SON gâteau :
// miette → boulette → petit gâteau en caissette → gâteau royal à étages.
import * as THREE from 'three';
import type { ItemType } from '../core/cfg';
import { surf } from './gfx';
import { lathe, profile, type P3, type Ring } from './pool';

const hash = (a: number, b: number) => { let h = (a * 374761393 + b * 668265263) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return (h & 0xffff) / 65535; };
const lin = (h: string): [number, number, number, number] => { const c = new THREE.Color(h); return [c.r, c.g, c.b, 0]; };
const t = (k: number): [number, number, number, number] => [k * k, k * k, k * k, 1];
const sphere = (r: number, c: [number, number, number, number], n: number, squash = 1): P3[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = (Math.PI * i) / n - Math.PI / 2, y = Math.sin(a) * r;
  return [Math.max(0.0005, Math.cos(a) * r), y < 0 ? y * squash : y, c] as P3;
});

export function itemGeo(type: ItemType, far = false): THREE.BufferGeometry {
  const k = far ? 0.45 : 1, n = (s: number) => Math.max(5, Math.round(s * k));
  if (type === 'ball') return lathe([profile(sphere(0.14, [1, 0.92, 0.8, 0.8], n(10), 0.75), n(18), 0, 0, 0, (r, s) => 1 + 0.025 * Math.sin(s * 2.1 + r * 1.3))]);
  if (type === 'small') {
    const paper = lin('#fbf6ec'), seg = far ? 10 : 24, baked: P3[2] = [0.64, 0.34, 0.15, 1], top: P3[2] = [0.39, 0.18, 0.07, 1];
    return lathe([
      profile([[0.0005, -0.08, paper], [0.105, -0.08, paper], [0.14, 0.03, paper], [0.142, 0.035, t(1)]], seg, 0, 0, 0, (r, s) => (r >= 1 ? (s % 2 ? 0.97 : 1.05) : 1)),
      profile([[0.142, 0.035, baked], [0.16, 0.07, baked], [0.15, 0.11, baked], [0.11, 0.145, top], [0.05, 0.16, top], [0.0005, 0.163, top]], seg, 0, 0, 0, (r, s) => 1 + 0.03 * (hash(r, s) - 0.5)),
    ]);
  }
  if (type === 'royal') {
    const ice = lin('#fffaf2'), seg = n(28);
    const parts: Ring[] = [
      profile([[0.0005, -0.08, t(0.85)], [0.179, -0.08, t(0.85)], [0.18, -0.078, t(0.85)], [0.18, 0.02, t(1)]], seg),
      profile([[0.183, 0.006, ice], [0.183, 0.028, ice], [0.17, 0.04, ice], [0.0005, 0.04, ice]], seg),
      profile([[0.115, 0.04, t(0.9)], [0.115, 0.12, t(1)]], seg),
      profile([[0.118, 0.105, ice], [0.118, 0.125, ice], [0.105, 0.138, ice], [0.0005, 0.14, ice]], seg),
      profile(sphere(0.04, lin('#d3122c'), n(8)), n(12), 0, 0.178, 0),
      profile([[0.006, 0.21, lin('#4f7a22')], [0.005, 0.26, lin('#4f7a22')]], 5, 0.008),
    ];
    if (!far) {
      for (let q = 0; q < 28; q++) if (hash(q, 7) >= 0.5) {
        const a = (q * Math.PI) / 14, len = 0.02 + 0.035 * hash(q, 3);
        parts.push(profile(Array.from({ length: 6 }, (_, i) => [0.0005 + 0.016 * Math.sin(Math.PI * Math.min(1, (i / 5) * 1.6)), 0.018 - len * (1 - i / 5), ice] as P3), 6, Math.cos(a) * 0.178, 0, Math.sin(a) * 0.178));
      }
      for (let q = 0; q < 10; q++) { const a = (q * Math.PI) / 5; parts.push(profile(sphere(0.022, ice, 5), 7, Math.cos(a) * 0.15, 0.05, Math.sin(a) * 0.15)); }
    }
    return lathe(parts);
  }
  return lathe([profile(sphere(0.12, t(1), 4, 0.7).map(([r, y], i) => [r, y, t(0.82 + 0.045 * i)] as P3), 7, 0, 0, 0, (r, s) => 0.78 + 0.4 * hash(r * 13 + 5, s))]);
}

// Teinte par exemplaire (iT) : les parties à alpha 1 prennent la couleur des miettes, les autres gardent la leur
let _m: THREE.ShaderMaterial | null = null;
export const itemMat = () => (_m ??= surf({
  decl: 'VARY vec4 vCol; VARY vec3 vO;', vdecl: 'in vec4 col; in vec4 iT;', vert: 'vCol = vec4(mix(col.rgb, col.rgb * iT.rgb, col.a), col.a); vO = P;',
  frag: `s.col = vCol.rgb; s.rough = mix(.45, .8, vCol.a); s.rim = .2; s.sss = .15;
    #if QUALITY > 0
    float g = vn(vO * 34.); s.col *= .9 + .2 * g * vCol.a; N = bump(N, W, g * .008 * vCol.a);
    #endif`,
}));
