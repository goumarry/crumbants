// ─────────────────────────────────────────────────────────────
// Les lieux de la prairie : la cour de terre battue du nid et ses
// sentiers, et les terriers des araignées (butte, porche, toiles,
// cocons), d'où sortent les raids et où rentrent les voleuses. Et, derrière
// le nid, la grotte d'Arachna.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { BLANKET, CAVE, NEST } from '../core/cfg';
import { TAU, clamp, mulberry, smoothstep, type V3 } from '../core/math';
import { BURROW_MOUTH, BURROW_R, CAVE_END, CAVE_H, CAVE_MOUTH, CAVE_RF, CAVE_RS, CAVE_W, PATHS, YARD_R, bareAt, burrowH, burrowLocal, burrows, caveShell, noise2 } from '../sim/terrain';
import type { War } from '../sim/war';
import { PROP_OPTS, castShadow, gfx, solidMat, surf } from './gfx';
import { Builder, defMat } from './models';
import { DIRT, branch } from './nest';

// Même tracé que terrain.bareAt. Résultat : terre (0-1), terrier (0-1), toile au sol (0-1), distance au bord
const n = (v: number) => v.toFixed(3);
export const ZONE = `vec4 zone(vec2 p) {
  float d = length(p - vec2(${n(NEST.x)}, ${n(NEST.z)})) - ${n(YARD_R)}, w = 0., web = 0.;
  ${PATHS.map(([ax, az, bx, bz, r]) => `{ vec2 a = vec2(${n(ax)}, ${n(az)}), u = vec2(${n(bx - ax)}, ${n(bz - az)}); d = min(d, length(p - a - u * clamp(dot(p - a, u) / dot(u, u), 0., 1.)) - ${n(r)}); }`).join('\n  ')}
  ${burrows.map(b => `{ vec2 q = p - vec2(${n(b.x)}, ${n(b.z)}); float f = dot(q, vec2(${n(b.ux)}, ${n(b.uz)})), s = abs(q.x * ${n(b.uz)} - q.y * ${n(b.ux)}), r = length(q), e = min(r - 6.2, max(s - 1.9 + .11 * f, max(-f, f - 15.)));
    if (e < d) d = e; w = max(w, smoothstep(17., 7., r));
    if (r < 9.) { vec2 m = vec2(f - 1.4, s); float an = atan(m.y, m.x), l = length(m); web = max(max(1. - smoothstep(.02, .05, abs(fract(an * 2.2) - .5) * l * .9), 1. - smoothstep(.02, .05, abs(fract(l * 1.1 + .12 * cos(an * 13.8)) - .5) * .9)) * smoothstep(8.4, 4.5, l), web); } }`).join('\n  ')}
  d = min(d, (length((p - vec2(${n(CAVE.x)}, ${n(CAVE.z)})) / vec2(${n(CAVE_RS + 1.2)}, ${n(CAVE_RF + 1.2)})) - 1.) * ${n(CAVE_RF)}); w = max(w, smoothstep(13., 5., length(p - vec2(${n(CAVE.x)}, ${n(CAVE.z - 2)}))));
  return vec4(smoothstep(.7, -.5, d + (vn(vec3(p * .9, 2.)) - .5) * 1.6), w, web, d); }`;

// le sol sous la prairie
export const ZONE_FRAG = `if (p.y > 41. && p.y < ${n(CAVE.z + 14)} && abs(p.x) < 50.) { vec4 z = zone(p); if (z.x > 0.) {
  float hr = length(p - vec2(${n(NEST.x)}, ${n(NEST.z)})), nd, pb; vec3 e = nestDirt(vec3(p.x, 0., p.y), 0., 3. + .3 * min(hr, 8.), nd, pb) * 1.15;
  e = mix(e, vec3(.34, .215, .115) * (.8 + .4 * b), .55 * smoothstep(-.4, -2.4, z.w) * (1. - z.y) * smoothstep(7., 8.4, hr + (b - .5) * 1.4)); e *= mix(.62, 1., smoothstep(6.6, 8.2, hr + (b - .5) * 1.4));               // foulée par des milliers de pattes : plus claire au milieu
  e = mix(e, e * vec3(.50, .44, .52), z.y); e = mix(e, vec3(.62, .64, .72), z.z * .5 * z.y * smoothstep(.1, .3, px * -1. + .4)); // terrier : terre noire, fils de soie
  e *= 1. - .35 * smoothstep(-1.1, -.1, z.w); s.col = mix(s.col, e, z.x); } }`;

const pebble = () => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.16 * Math.sin(x * 5 + z * 3) + 0.1 * Math.sin(y * 7); p.setXYZ(i, x * k, y * k * 0.68, z * k); } g.computeVertexNormals(); return g; };

const cocoon = () => { const coc = new THREE.SphereGeometry(1, 18, 14); { const p = coc.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), k = (1 + 0.05 * Math.sin(y * 22 + a * 2) + 0.05 * Math.sin(a * 3)) * (1 - 0.18 * y); p.setXYZ(i, p.getX(i) * k, y * 1.45, p.getZ(i) * k); } coc.computeVertexNormals(); } return coc; };

export class Zones {
  private readonly heat = burrows.map(() => ({ value: 0 })); private readonly left = burrows.map(() => 0); private dustT = 0; private readonly caveHeat = { value: 0 }; private boss = false;
  private readonly webGeo = new THREE.CircleGeometry(1, 28);
  private readonly web = surf({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, decl: 'VARY vec2 vU;', vert: 'vU = P.xy; P.z += (.18 + .03 * sin(uTime * 1.1 + M[3].x)) * (dot(P.xy, P.xy) - 1.);',
    frag: `float d = length(vU), an = atan(vU.y, vU.x), px = length(fwidth(vU)), sp = abs(fract(an * 2.2282) - .5) * d * .45, sc = d * (1. + .07 * cos(an * 14.)), rg = abs(fract(sc * 7.) - .5) / 7., w = .007 + px * .6;
      alpha = max(1. - smoothstep(w * .4, w, sp), 1. - smoothstep(w * .4, w, rg)) * step(.03, d) * smoothstep(1.02, .92, sc) * .8 + .045 * step(sc, 1.); s.col = vec3(.93, .95, 1.); s.rough = .4; s.rim = .5; if (alpha < .02) discard;`,
  });
  constructor(scene: THREE.Scene, private readonly dust: (p: V3, n: number) => void) {
    this.stones(scene); burrows.forEach((b, i) => this.burrow(scene, b, i)); this.cave(scene);
  }

  // ───── Bordure de galets : elle s'efface sous les bâtiments ─────
  private stones(scene: THREE.Scene) {
    const Q = gfx.quality, rnd = mulberry(91), at: [number, number, number][] = [], lane = (x: number, z: number) => Math.abs(x - NEST.x) < (z < NEST.z ? 2.1 : 3.5) || Math.abs(z - 55.5) < 1.5;
    for (let i = 0, m = [56, 110, 150][Q]; i < m; i++) { const a = (i / m) * TAU, r = YARD_R + 0.15 + 0.5 * (rnd() - 0.5), x = NEST.x + Math.cos(a) * r, z = NEST.z + Math.sin(a) * r; if (!lane(x, z) && !PATHS.some(([ax, az, bx, bz, w]) => { const ux = bx - ax, uz = bz - az, t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz), 0, 1); return Math.hypot(x - ax - ux * t, z - az - uz * t) < w; })) at.push([x, z, (i % 4 ? 0.13 : 0.26) + 0.12 * rnd()]); }
    for (const [ax, az, bx, bz, w] of PATHS) { const l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l; for (let t = 0.2; t < l; t += [0.9, 0.5, 0.38][Q]) for (const s of [-1, 1]) { const o = s * (w + 0.1 + 0.3 * rnd()), x = ax + ux * t - uz * o, z = az + uz * t + ux * o; if (Math.hypot(x - NEST.x, z - NEST.z) > YARD_R - 0.3 && z > BLANKET.z1 + 0.5) at.push([x, z, 0.1 + 0.14 * rnd()]); } }
    const stone = ['#8d8474', '#a39680', '#756a5e', '#b59a70'].map(c => defMat(c, { kind: 9, scale: 0.2, rough: 0.8 })), peb = pebble(), id = new THREE.Matrix4(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    stone.forEach((m, k) => {
      const mine = at.filter((_, i) => i % 4 === k), im = new THREE.InstancedMesh(new Builder().add(peb, id, m).build(), surf({
        ...PROP_OPTS, cut: false, vdecl: `${PROP_OPTS.vdecl} uniform sampler2D uOcc;`,
        vert: `${PROP_OPTS.vert} { vec2 c = (M[3].xz - vec2(${BLANKET.x0 - 12}., ${BLANKET.z0 - 12}.)) / 448.; float o = 0.; for (int k = 0; k < 4; k++) o = max(o, textureLod(uOcc, c + (vec2(k & 1, k >> 1) - .5) * (1.1 / 448.), 0.).r); P *= 1. - smoothstep(.05, .5, o); }`,
      }), mine.length);
      mine.forEach(([x, z, s], i) => im.setMatrixAt(i, M.compose(new THREE.Vector3(x, s * 0.2, z), q.setFromEuler(e.set(rnd() * 0.5, rnd() * TAU, 0)), new THREE.Vector3(s, s, s * (0.8 + 0.5 * rnd())))));
      im.computeBoundingSphere(); scene.add(im);
    });
  }

  // ───── Un terrier ─────
  private burrow(scene: THREE.Scene, b: (typeof burrows)[number], idx: number) {
    const Q = gfx.quality, rnd = mulberry(400 + idx * 7), root = new THREE.Group(); root.position.set(b.x, 0, b.z); root.rotation.y = b.yaw; scene.add(root); // repère local : +z vers le nid, +x à gauche
    const H = (x: number, z: number) => burrowLocal(z, x), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // la butte
    {
      const NR = [34, 54, 70][Q], NA = [72, 120, 160][Q], P: number[] = [], C: number[] = [], I: number[] = [];
      for (let j = 0; j <= NR; j++) for (let i = 0; i < NA; i++) {
        const r = BURROW_R * (j / NR), a = (i / NA) * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r, h = H(x, z); let s = 0; for (let k = 0; k < 6; k++) s += H(x + Math.cos(k * 1.047) * 0.45, z + Math.sin(k * 1.047) * 0.45);
        P.push(x, h - 0.5 * smoothstep(BURROW_R - 0.45, BURROW_R, r) - (h < 0.04 ? 0.12 : 0), z); C.push(clamp(1 - (s / 6 - h) * 1.7, 0.35, 1.25));
      }
      for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const m = (i + 1) % NA, p = j * NA + i, q = j * NA + m; I.push(p, p + NA, q + NA, p, q + NA, q); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('cav', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I); g.computeVertexNormals();
      const m = new THREE.Mesh(g, surf({
        decl: 'VARY float vCav; VARY vec3 vO;', vdecl: 'in float cav;', vert: 'vCav = cav; vO = P;', fdecl: DIRT,
        frag: `float g = vn(W * 11.), c = vn(W * 2.3), nd, peb; s.col = nestDirt(W, vO.y * .5, 4. + c, nd, peb) * mix(vec3(.62, .54, .60), vec3(.95, .80, .72), smoothstep(.3, 3., vO.y));
          float moss = smoothstep(.54, .68, fbm(W * .7 + 9.)) * smoothstep(.5, .85, G.y) * smoothstep(-.5, -2.5, vO.z); s.col = mix(s.col, mix(vec3(.05, .11, .02), vec3(.16, .27, .05), g), moss * .85);
          // voile de soie autour du porche
          float l = length(vec2(vO.x, vO.y - .8)), an = atan(vO.y - .8, vO.x), silk = max(1. - smoothstep(.02, .06, abs(fract(an * 2.4) - .5) * l * .6), 1. - smoothstep(.015, .05, abs(fract(l * 1.6 + .1 * cos(an * 15.)) - .5) * .6)) * smoothstep(3.6, 2., l) * smoothstep(-.8, 1.2, vO.z);
          s.col *= (.72 + .36 * g) * mix(.45, 1., vCav); s.col = mix(s.col, vec3(.72, .74, .82), silk * .5); s.ao = clamp(vCav, 0., 1.); s.rough = .92; N = bump(N, W, g * .035 + nd * .03 + peb * .05 + silk * .03);`,
      }));
      root.add(m); castShadow(m);
    }
    // le porche : un tunnel qui plonge, et des yeux qui s'allument quand ça bouge
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(1, 40), surf({
      unlit: true, uniforms: { heat: this.heat[idx] }, fdecl: 'uniform float heat;', decl: 'VARY vec3 vL; VARY vec3 vE;', vert: 'vL = P; vE = (inverse(M) * vec4(cameraPosition, 1.)).xyz;',
      frag: `vec3 d = normalize(vL - vE); float A = max(dot(d.xy, d.xy), 1e-4), B = dot(vL.xy, d.xy), D = sqrt(max(B * B - A * (dot(vL.xy, vL.xy) - 1.), 0.)), z = max(0., -d.z * (D - B) / A); vec3 hp = vL + d * (D - B) / A;
        float an = atan(hp.y, hp.x), n = vn(vec3(an * 2.2, z * 2.4, 2.)), rg = 1. - smoothstep(.02, .10, abs(fract(z * 1.7 + .12 * cos(an * 9.)) - .5) * .6), sp = 1. - smoothstep(.02, .10, abs(fract(an * 1.43) - .5));
        s.col = vec3(.105, .062, .050) * (.5 + .9 * n) * exp(-z * 1.5) + vec3(.30, .31, .36) * max(rg, sp) * exp(-z * 1.9) * .45;
        // des yeux par paires, au fond
        vec3 q = vL + d * (.55 / max(-d.z, .15));
        for (int k = 0; k < 3; k++) { float f = float(k); vec2 c = vec2(sin(f * 2.4 + .6) * .42, -.12 + .28 * cos(f * 3.1)) + .04 * vec2(sin(uTime * 1.3 + f * 2.), cos(uTime * 1.7 + f)); float bl = step(.06, fract(uTime * .37 + f * .37)), e = 0.; for (int j = 0; j < 4; j++) { vec2 o = vec2(float(j) - 1.5, abs(float(j) - 1.5) * .35) * .085; e += smoothstep(.034, .012, length(q.xy - c - o)); } s.col += vec3(1.9, .16, .05) * e * bl * smoothstep(f * .28, f * .28 + .3, heat); }
        ink = 0.;`,
    }));
    mouth.position.set(0, 0.82, BURROW_MOUTH + 0.02); mouth.scale.set(1.86, 1.72, 1.7); mouth.rotation.x = -0.12; root.add(mouth);

    const B = new Builder(), clod = defMat('#4a3022', { kind: 9, scale: 0.18, rough: 0.95, bump: 1.4 }), wood = [defMat('#4b3a2c', { kind: 1, scale: 0.35, rough: 0.9, bump: 1.5 }), defMat('#6a5540', { kind: 1, scale: 0.35, rough: 0.9, bump: 1.4 })], silk = defMat('#a9adb9', { kind: 4, scale: 0.5, rough: 0.75, bump: 1.6 }), stone = ['#57504a', '#6b6259'].map(c => defMat(c, { kind: 9, scale: 0.2, rough: 0.85 }));
    // bourrelet de terre retournée autour du trou
    { const g = new THREE.TorusGeometry(1.86, 0.36, 10, 44), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), a = Math.atan2(y, x), k = 1 + 0.05 * Math.sin(a * 7 + idx) + 0.06 * (noise2(Math.cos(a) * 6 + 9, Math.sin(a) * 6 + p.getZ(i) * 4 + 9) - 0.5); p.setXYZ(i, x * k, y * k * 0.94, p.getZ(i) * (1 + 0.45 * Math.sin(a * 5 + 1))); } g.computeVertexNormals(); B.at(g, clod, 0, 0.82, BURROW_MOUTH + 0.05, -0.12); }
    // racines mortes : elles encadrent le porche comme des crocs
    for (const s of [-1, 1]) {
      branch(B, [V(2.5 * s, -0.3, 1.5), V(2.35 * s, 1.1, 1.95), V(1.75 * s, 2.35, 1.95), V(0.7 * s, 3.05, 1.7), V(-0.35 * s, 3.2 + 0.2 * s, 1.35)], 0.24, 0.07, wood[0], [6, 9, 11][Q], 0.14, 5);
      branch(B, [V(2.0 * s, 1.9, 2.0), V(2.6 * s, 2.7, 2.15), V(2.75 * s, 3.6, 1.95), V(2.4 * s, 4.3, 1.6)], 0.12, 0.03, wood[1], [5, 7, 8][Q], 0.12, 4);
      branch(B, [V(3.6 * s, -0.2, 2.6), V(3.75 * s, 0.9, 2.8), V(3.5 * s, 1.9, 2.75), V(3.62 * s, 2.6, 2.6)], 0.12, 0.05, wood[1], [5, 7, 8][Q], 0.12, 4);
    }
    for (let i = 0; i < 5; i++) { const a = 2.2 + 0.5 * i + 0.3 * rnd(), x = Math.sin(a) * 2.8, z = Math.cos(a) * 2.8, h = H(x, z); branch(B, [V(x, h - 0.15, z), V(x * 1.12, h + 0.5 + 0.4 * rnd(), z * 1.12), V(x * 1.2 + 0.3 * rnd(), h + 1.1 + 0.6 * rnd(), z * 1.05)], 0.09, 0.02, wood[i % 2], 5, 0.12, 3); }
    // cailloux au pied, et sur le parvis
    const peb = pebble();
    for (let i = 0, m = [14, 30, 44][Q]; i < m; i++) { const a = rnd() * TAU, r = i % 3 ? 5.1 + 1.2 * rnd() : 3.2 + 1.8 * rnd(), x = Math.sin(a) * r, z = Math.cos(a) * r; if (Math.abs(x) < 1.9 && z > 0) continue; const s = 0.09 + 0.2 * rnd() ** 2; B.at(peb, stone[i % 2], x, Math.max(0, H(x, z)) + s * 0.2, z, rnd() * 0.5, rnd() * TAU, 0, s); }
    // cocons de soie : le garde-manger
    const coc = cocoon();
    for (const [x, z, s, r] of [[3.0, 3.5, 0.42, 1.35], [3.7, 3.9, 0.3, 1.7], [-3.4, 3.4, 0.5, -1.3]]) B.at(coc, silk, x, s * 0.8, z, 0.2, r, 1.35, s);
    B.at(coc, silk, -2.42, 3.15, 1.75, 0, 0, 0.1, 0.24).at(new THREE.CylinderGeometry(0.014, 0.014, 0.8, 5), silk, -2.42, 3.8, 1.72);
    // une capsule de guerrière, oubliée là
    B.at(new THREE.CylinderGeometry(0.2, 0.25, 0.06, 22), defMat('#b5372c', { rough: 0.4, metal: 0.3, kind: 3 }), -2.1, 0.12, 4.6, 0.35, 0.4, 0.1);
    // l'écriteau : on sait où l'on met les pattes
    {
      const plank = defMat('#a87b48', { kind: 1, scale: 0.35, rough: 0.8 }), ink = defMat('#1c1210', { rough: 0.8 }), x = 3.1, z = 6.1, M = new THREE.Matrix4().makeRotationY(-0.35).setPosition(x, 0, z), put = (g: THREE.BufferGeometry, m: number, px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => B.add(g, new THREE.Matrix4().compose(V(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)).premultiply(M), m);
      put(new THREE.CylinderGeometry(0.07, 0.09, 1.9, 8), wood[1], 0, 0.75, -0.06, 0.03, 0, 0.04); put(new THREE.BoxGeometry(1.35, 0.95, 0.09), plank, 0, 1.5, 0, 0, 0, 0.05);
      const dot = new THREE.SphereGeometry(1, 16, 10); put(dot, ink, 0, 1.44, 0.05, 0, 0, 0, 0.17, 0.2, 0.02); put(dot, ink, 0, 1.68, 0.05, 0, 0, 0, 0.1, 0.1, 0.02);
      const leg = new THREE.BoxGeometry(0.035, 1, 0.02); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const a = 1.0 - k * 0.62, x1 = s * (0.12 + 0.2 * Math.cos(a)), y1 = 1.5 + 0.2 * Math.sin(a) + 0.05; put(leg, ink, s * 0.12 + (x1 - s * 0.12) * 0.5, (1.52 - k * 0.03 + y1) / 2, 0.055, 0, 0, Math.atan2(-(x1 - s * 0.1), y1 - 1.52 + k * 0.03), 1, 0.24, 1); put(leg, ink, x1 + s * 0.07, y1 - 0.1 * (k > 1 ? 1 : -0.6), 0.055, 0, 0, s * (k > 1 ? 0.6 : -0.75), 1, 0.24, 1); }
    }
    const m = new THREE.Mesh(B.build(), solidMat()); root.add(m); castShadow(m);
    // toiles tendues entre les racines
    for (const [x, y, z, ry, rx, s] of [[2.9, 1.5, 2.3, 0.35, 0, 1.0], [-2.95, 1.35, 2.35, -0.4, 0, 0.95], [1.5, 2.6, 2.1, 0.15, -0.35, 0.8], [-1.55, 3.5, 1.55, -0.2, 0, 0.75]]) { const w = new THREE.Mesh(this.webGeo, this.web); w.position.set(x, y, z); w.rotation.set(rx, ry, 0.3 * x); w.scale.setScalar(s); w.renderOrder = 5; root.add(w); }
  }

  // ───── La grotte d'Arachna ─────
  private cave(scene: THREE.Scene) {
    const Q = gfx.quality, rnd = mulberry(1313), root = new THREE.Group(); root.position.set(CAVE.x, 0, CAVE.z); scene.add(root); // repère local : -z vers le nid
    const H = (x: number, z: number) => caveShell(-z, x), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), D = CAVE_MOUTH - CAVE_END, ARCH = `length(vec2(vO.x / ${n(CAVE_W)}, max(vO.y, 0.) / ${n(CAVE_H)}))`;
    const ROCK = `float g = vn(W * 5.), c = vn(W * 1.1), nd, peb; vec3 di = nestDirt(W, 1.4 + c, 4., nd, peb); float st = vn(vec3(W.x * .5, W.y * 2.6 + c * 1.5, W.z * .5)), rk = fbm(vec3(W.x, W.y * 1.7, W.z) * .8), cr = smoothstep(.035, .0, abs(rk - .5)) * smoothstep(.45, .65, vn(W * .6 + 7.));
          s.col = mix(vec3(.12, .095, .10), vec3(.33, .275, .25), st * .45 + rk * .5 + g * .2 - .1) * (1. - .55 * cr);`;
    // la butte, trouée à l'entrée
    {
      const st = [0.62, 0.42, 0.32][Q], NX = Math.ceil((2 * CAVE_RS) / st), NZ = Math.ceil((2 * CAVE_RF) / st), P: number[] = [], C: number[] = [], I: number[] = [];
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
        const x = -CAVE_RS + (2 * CAVE_RS * i) / NX, z = -CAVE_RF + (2 * CAVE_RF * j) / NZ, h = H(x, z); let s = 0; for (let k = 0; k < 6; k++) s += H(x + Math.cos(k * 1.047) * 0.9, z + Math.sin(k * 1.047) * 0.9);
        P.push(x, h < 0.04 ? -0.25 : h, z); C.push(clamp(1 - (s / 6 - h) * 0.8, 0.4, 1.2));
      }
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; if (Math.max(P[a * 3 + 1], P[a * 3 + 4], P[b * 3 + 1], P[b * 3 + 4]) > 0) I.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('cav', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I); g.computeVertexNormals();
      const m = new THREE.Mesh(g, surf({
        decl: 'VARY float vCav; VARY vec3 vO;', vdecl: 'in float cav;', vert: 'vCav = cav; vO = P;', fdecl: DIRT,
        frag: `if (${ARCH} < 1. && vO.z < ${n(-CAVE_END)}) discard; ${ROCK}
          s.col = mix(s.col, di * .8, smoothstep(.45, .8, G.y + (c - .5) * .5) * .8);
          float moss = smoothstep(.46, .64, fbm(W * .45 + 9.)) * smoothstep(.35, .75, G.y); s.col = mix(s.col, mix(vec3(.04, .09, .02), vec3(.15, .26, .05), g), moss * .9);
          s.col *= mix(.4, 1., vCav) * mix(.45, 1., smoothstep(1., 1.35, ${ARCH})) * mix(.6, 1., smoothstep(0., 1.6, vO.y)); s.ao = clamp(vCav, 0., 1.); s.rough = .9; N = bump(N, W, st * .12 + rk * .5 + g * .05 - cr * .06 + peb * .04);`,
      }));
      root.add(m); castShadow(m);
    }
    // la galerie : des parois qui s'enfoncent dans le noir
    {
      const NA = [20, 32, 44][Q], ND = [10, 16, 22][Q], P: number[] = [], I: number[] = [];
      for (let j = 0; j <= ND; j++) for (let i = 0; i <= NA; i++) { const a = Math.PI * (i / NA), d = -0.5 + (D + 0.5) * (j / ND), k = 1.04 + (j < ND ? 0.12 * noise2(Math.cos(a) * 3 + 8, Math.sin(a) * 3 + d * 0.9 + 5) : 0); P.push(Math.cos(a) * CAVE_W * k, i % NA ? Math.sin(a) * CAVE_H * k : -0.2, -CAVE_MOUTH + d); }
      for (let j = 0; j < ND; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
      root.add(new THREE.Mesh(g, surf({
        decl: 'VARY vec3 vO;', vert: 'vO = P;', fdecl: `uniform float heat; ${DIRT}`, uniforms: { heat: this.caveHeat },
        frag: `${ROCK} float d = vO.z + ${n(CAVE_MOUTH)}, k = smoothstep(${n(D - 0.5)}, -.5, d); k *= k; float an = atan(vO.y * ${n(CAVE_W / CAVE_H)}, vO.x), silk = max(1. - smoothstep(.0, .05, abs(fract(an * 3.2) - .5)), 1. - smoothstep(.0, .06, abs(fract(d * .55 + .16 * cos(an * 20.1)) - .5))) * smoothstep(.35, .75, vn(W * .35 + 3.));
          s.col = mix(s.col * .8, vec3(.55, .56, .62), silk * .35) * k; s.ao = k; s.rough = .95; s.spec = .5 * k; s.glow = vec3(.5, .035, .01) * heat * (.75 + .25 * sin(uTime * 2.1)) * smoothstep(1., ${n(D - 3.5)}, d) * smoothstep(${n(D)}, ${n(D - 3)}, d) * (.25 + .75 * st) * .5; N = bump(N, W, st * .12 + rk * .5 + g * .05 - cr * .06); ink = 0.;`,
      })));
      // le sol s'assombrit avec la profondeur
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(CAVE_W * 2.3, D + 3).rotateX(-Math.PI / 2), surf({ unlit: true, transparent: true, decl: 'VARY vec3 vO;', vert: 'vO = P;', fdecl: 'uniform float heat;', uniforms: { heat: this.caveHeat }, frag: `float d = vO.z + ${n((D + 3) / 2)}; alpha = smoothstep(0., ${n(D + 1.5)}, d); alpha = 1. - (1. - alpha) * (1. - alpha); alpha *= smoothstep(${n(CAVE_W * 1.15)}, ${n(CAVE_W * 0.8)}, abs(vO.x) - 3. * smoothstep(3., 5., d)); s.col = vec3(.10, .008, .003) * heat * smoothstep(3., ${n(D - 2)}, d) * smoothstep(${n(D + 1.4)}, ${n(D - 2)}, d);` }));
      fl.position.set(0, 0.035, (-CAVE_MOUTH - CAVE_END) / 2 - 1.5); fl.renderOrder = 1; root.add(fl);
      // le fond : du noir, et huit yeux qui s'ouvrent quand elle se réveille
      const back = new THREE.Mesh(new THREE.PlaneGeometry(CAVE_W * 2.6, CAVE_H * 1.3), surf({
        unlit: true, decl: 'VARY vec3 vO;', vert: 'vO = P;', fdecl: 'uniform float heat;', uniforms: { heat: this.caveHeat },
        frag: `if (length(vec2(vO.x / ${n(CAVE_W * 1.12)}, max(vO.y + ${n(CAVE_H * 0.65 - 0.3)}, 0.) / ${n(CAVE_H * 1.12)})) > 1.) discard; vec2 q = vO.xy - vec2(.35 * sin(uTime * .5), ${n(-CAVE_H * 0.65 + 3.4)} + .12 * sin(uTime * .9)); s.col = vec3(.16, .010, .003) * heat * exp(-dot(q, q) * .10);
          float lid = smoothstep(.0, .06, abs(fract(uTime * .21) - .5)) * smoothstep(.0, .8, heat); vec2 a = vec2(abs(q.x), q.y);
          for (int k = 0; k < 4; k++) { vec2 c = k == 0 ? vec2(.52, 0.) : k == 1 ? vec2(1.30, .34) : k == 2 ? vec2(.36, .92) : vec2(1.02, 1.12); float r = k == 0 ? .40 : k == 1 ? .25 : .19; vec2 o = a - c; o.y /= max(lid, .05); float l = length(o) / r;
            s.col += vec3(1.7, .10, .03) * (smoothstep(1., .75, l) * (.55 + .45 * smoothstep(.1, .8, l)) + .35 * exp(-l * l * .55)) * lid; s.col += vec3(1.2, .9, .7) * smoothstep(.22, .1, length(o / r - vec2(-.3, .35))) * lid; }
          ink = 0.;`,
      }));
      back.rotation.y = Math.PI; back.position.set(0, CAVE_H * 0.65 - 0.3, -CAVE_END); root.add(back);
    }
    const B = new Builder(), stone = ['#5d5355', '#4a4245', '#71645f'].map(c => defMat(c, { kind: 9, scale: 0.16, rough: 0.88, bump: 1.3 })), wood = [defMat('#4b3a2c', { kind: 1, scale: 0.35, rough: 0.9, bump: 1.5 }), defMat('#6a5540', { kind: 1, scale: 0.35, rough: 0.9, bump: 1.4 })], silk = defMat('#a9adb9', { kind: 4, scale: 0.5, rough: 0.75, bump: 1.6 }), bone = defMat('#e4d8bd', { rough: 0.6 });
    // rochers : ils bordent l'ogive et s'éboulent de chaque côté
    const rocks = [0, 1, 2].map(k => { const g = new THREE.IcosahedronGeometry(1, Q ? 2 : 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 0.72 + 0.75 * noise2(x * 1.4 + 9 + k * 7, y * 1.4 + z * 1.1 + 9) + 0.12 * noise2(x * 4 + 20, y * 4 + z * 3 + 20 + k); p.setXYZ(i, x * r, y * r, z * r); } g.computeVertexNormals(); return g; });
    for (let i = 0; i <= 14; i++) { const a = Math.PI * (i / 14), j = (rnd() - 0.5) * 0.3, s = i % 14 ? 0.8 + 0.65 * rnd() : 1.5, k = 1.08 + 0.07 * rnd(); B.at(rocks[i % 3], stone[i % 3], Math.cos(a) * CAVE_W * k, Math.sin(a) * CAVE_H * k + (i % 14 ? 0 : 0.5), -CAVE_MOUTH - 0.1 + j, rnd() * 0.5, rnd() * 6, a - Math.PI / 2 + 0.6 * (rnd() - 0.5), s * 1.25, s * 0.8, s); }
    for (let i = 0, m = [12, 22, 30][Q]; i < m; i++) { const sd = i % 2 ? 1 : -1, x = sd * (CAVE_W + 0.5 + 8.5 * rnd()), z = -(7.4 + 2.2 * rnd()) + Math.abs(x) * 0.12, s = 0.25 + 0.75 * rnd() ** 2; B.at(rocks[i % 3], stone[i % 3], x, Math.max(0, H(x, z)) + s * 0.25, z, rnd() * 6, rnd() * 6, 0, s, s * 0.8, s); }
    // crocs de pierre : en haut de l'entrée, et au sol dans les coins
    const fang = new THREE.ConeGeometry(0.34, 1, 9, 4).rotateX(Math.PI).translate(0, -0.5, 0); { const p = fang.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.16 * Math.sin(a * 3 + y * 5); p.setXYZ(i, p.getX(i) * k + 0.05 * Math.sin(y * 4), y, p.getZ(i) * k); } fang.computeVertexNormals(); }
    for (const [u, l, d] of [[-0.62, 1.3, 0], [-0.4, 2.1, 0.2], [-0.2, 1.5, 0], [0.03, 2.5, 0.3], [0.25, 1.4, 0], [0.45, 2.2, 0.2], [0.66, 1.2, 0], [-0.3, 1.8, 3], [0.35, 1.5, 3.6], [0.05, 1.4, 5]]) B.at(fang, stone[l > 1.9 ? 2 : 0], u * CAVE_W, CAVE_H * Math.sqrt(1 - u * u) + 0.35, -CAVE_MOUTH + d, 0, u * 9, u * 0.15, 1 + l * 0.35, l, 1 + l * 0.35);
    for (const [x, z, l] of [[-4.7, -4.4, 1.7], [4.8, -4.2, 2.1], [-4.9, -2.6, 1.1], [4.9, -1.9, 1.3], [-4.8, 0.4, 1.6]]) B.at(fang, stone[1], x, -0.1, z, Math.PI, x, 0, 1.5, l, 1.5);
    // racines mortes qui retombent sur l'entrée
    for (const s of [-1, 1]) {
      branch(B, [V(1.5 * s, 11, 0.5), V(3.6 * s, 10.4, -3.4), V(5.9 * s, 8.2, -5.7), V(7.2 * s, 5, -6.8), V(7.4 * s, 2.2, -7.9), V(8.2 * s, -0.3, -9.6)], 0.62, 0.22, wood[0], [6, 10, 12][Q], 0.14, 5);
      branch(B, [V(5.4 * s, 9, -5.2), V(4.2 * s, 9.4, -6.4), V(2.9 * s, 8.4, -6.5), V(2.6 * s, 6.9, -5.9)], 0.26, 0.05, wood[1], [5, 8, 9][Q], 0.14, 4);
      branch(B, [V(6.9 * s, 6, -6.4), V(8.6 * s, 6.6, -7.3), V(9.8 * s, 8.4, -6.9), V(9.5 * s, 10.4, -6.2)], 0.3, 0.05, wood[1], [5, 8, 9][Q], 0.13, 4);
      branch(B, [V(3.2 * s, 10.6, 0), V(4 * s, 12.6, -0.8), V(3.3 * s, 14.4, -0.4), V(4.2 * s, 15.8, 0.3)], 0.34, 0.05, wood[0], [5, 8, 9][Q], 0.14, 4);
    }
    // le garde-manger : cocons pendus et posés, os de sucette et bouts de paille
    const coc = cocoon(), thread = new THREE.CylinderGeometry(0.03, 0.03, 1, 5).translate(0, 0.5, 0);
    for (const [x, y, z, s] of [[-3.1, 5.0, -4.6, 0.55], [2.5, 5.6, -5, 0.42], [3.4, 4.7, -2.6, 0.6], [-1.9, 5.7, -1.6, 0.5]]) { const top = CAVE_H * Math.sqrt(1 - (x / CAVE_W) ** 2) + 0.4; B.at(coc, silk, x, y, z, 0, x, 0, s).at(thread, silk, x, y + s * 1.3, z, 0, 0, 0, 1, Math.max(0.1, top - y - s * 1.3), 1); }
    for (const [x, z, s, r] of [[-6.4, -8.6, 0.75, 1.35], [-7.5, -9.1, 0.5, 1.7], [6.7, -9.3, 0.65, -1.3], [4.0, -0.6, 0.6, 1.2], [-3.9, 1.2, 0.7, -1.5]]) B.at(coc, silk, x, Math.max(0, H(x, z)) * 0.5 + s * 0.8, z, 0.2, r, 1.35, s);
    { const shaft = new THREE.CylinderGeometry(0.09, 0.09, 1.5, 8), knob = new THREE.SphereGeometry(0.17, 10, 8); for (const [x, z, a] of [[3.3, -8.2, 0.5], [-3.6, -7.2, 2.1], [2.9, -3.2, 1.2], [-2.8, -0.8, 0.2]]) { B.at(shaft, bone, x, 0.12, z, Math.PI / 2, 0, a); for (const e of [-1, 1]) for (const o of [-1, 1]) B.at(knob, bone, x - Math.sin(a) * 0.75 * e + Math.cos(a) * 0.1 * o, 0.14, z + Math.cos(a) * 0.75 * e + Math.sin(a) * 0.1 * o); } }
    const m = new THREE.Mesh(B.build(), solidMat()); root.add(m); castShadow(m);
    for (const [x, y, z, ry, rx, s] of [[-4.0, 6.6, -5.3, 0.5, 0.1, 1.9], [4.3, 6.2, -5.2, -0.55, 0.1, 1.7], [-6.6, 2.4, -8.0, 0.35, 0, 1.7], [6.8, 2.7, -7.9, -0.4, 0, 1.8], [8.6, 7.6, -7, -0.2, 0, 1.2], [-3.4, 3.2, -0.4, 0.9, 0, 1.9]]) { const w = new THREE.Mesh(this.webGeo, this.web); w.position.set(x, y, z); w.rotation.set(rx, ry, 0.3 * x); w.scale.setScalar(s); w.renderOrder = 5; root.add(w); }
  }

  // ça gratte là-dessous : les yeux s'allument, la terre vole
  stir(p: V3, secs: number) { let k = 0; burrows.forEach((b, i) => { if (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(burrows[k].x - p.x, burrows[k].z - p.z)) k = i; }); this.left[k] = Math.max(this.left[k], secs); }
  // le terrier qui s'agite le plus, à montrer à la joueuse
  get alert(): V3 | null { if (this.boss) return { x: CAVE.x, y: 6, z: CAVE.z - CAVE_MOUTH }; const k = this.left.indexOf(Math.max(...this.left)); return this.left[k] > 0 ? { x: burrows[k].x, y: 2.6, z: burrows[k].z } : null; }
  clear() { this.left.fill(0); }
  update(dt: number, W: War, me: V3) {
    const tick = (this.dustT -= dt) <= 0; if (tick) this.dustT = 0.13;
    // la grotte : ses yeux s'ouvrent quand Arachna s'annonce, elle sort dans un nuage de terre
    const q = W.queen; this.boss = W.boss === 1 && !q; const out = q?.state === 'rise', awake = this.boss ? 1 : W.boss === 2 || q ? 0 : Math.hypot(me.x - CAVE.x, me.z - CAVE.z) < 22 ? 0.3 : 0;
    this.caveHeat.value += (awake - this.caveHeat.value) * Math.min(1, dt * (q ? 5 : 1.5));
    if (tick && (out || (this.boss && Math.random() < 0.4))) this.dust({ x: CAVE.x + (Math.random() - 0.5) * 9, y: 0.3 + Math.random() * (out ? 5 : 1), z: (out ? q.pos.z : CAVE.z - CAVE_MOUTH) - 3 * Math.random() }, out ? 5 : 2);
    burrows.forEach((b, i) => {
      const busy = W.foes.some(f => (f.state === 'rise' || f.state === 'sink') && Math.hypot(f.pos.x - b.x, f.pos.z - b.z) < 7);
      this.left[i] = Math.max(0, this.left[i] - dt);
      const h = this.heat[i], near = Math.hypot(me.x - b.x, me.z - b.z) < 16 ? 0.3 : 0, want = busy ? 1 : this.left[i] > 0 ? 0.85 : near; h.value += (want - h.value) * Math.min(1, dt * 2.5);
      if (tick && (busy || (this.left[i] > 0 && Math.random() < 0.3))) { const a = (Math.random() - 0.5) * 2.6, r = 2 + 1.2 * Math.random(); this.dust({ x: b.x + Math.sin(b.yaw + a) * r, y: 0.25 + Math.random() * 0.6, z: b.z + Math.cos(b.yaw + a) * r }, busy ? 3 : 1); }
    });
  }
}
export { bareAt, burrowH };
