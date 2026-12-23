// node tools/assets.mjs : art/models/*.glb → public/models.bin
// Un maillage par objet (tous ses matériaux fusionnés, un numéro de matériau par sommet), simplifié
// à tolérance fixe, avec occlusion ambiante par sommet, quantifié et compressé (meshoptimizer).
import fs from 'node:fs';
import { createServer } from 'vite';
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer';
await S.ready; await E.ready;
const vite = await createServer({ server: { middlewareMode: true, ws: false, hmr: false }, appType: 'custom', logLevel: 'error', configFile: false, optimizeDeps: { noDiscovery: true } });
const { BVH } = await vite.ssrLoadModule('/src/core/bvh.ts');
const KINDS = JSON.parse(fs.readFileSync('src/render/materials.json', 'utf8'));
const ANT_PARTS = ['thorax', 'gaster', 'head', 'mandible_L', 'mandible_R', 'antenna_scape', 'antenna_flag', 'femur', 'tibia', 'crumb_load', 'hardhat'];
const GLASS = new Set(['Glass', 'JarGlass', 'BottleGlass']);

// ───── Lecture ─────
function readGlb(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(20 + n + 8);
  const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, C = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const acc = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], K = T[a.componentType], c = C[a.type], st = v.byteStride || c * K.BYTES_PER_ELEMENT;
    const out = new Float64Array(a.count * c), base = (v.byteOffset || 0) + (a.byteOffset || 0), dv = new DataView(bin.buffer, bin.byteOffset);
    const get = { 5121: 'getUint8', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    const div = a.normalized ? (a.componentType === 5121 ? 255 : 65535) : 1;
    for (let q = 0; q < a.count; q++) for (let k = 0; k < c; k++) out[q * c + k] = dv[get](base + q * st + k * K.BYTES_PER_ELEMENT, true) / div;
    return { a: out, c, n: a.count };
  };
  return { j, acc };
}

const mats = [], matKey = new Map();
function matOf(m) {
  const name = m.name.replace(/\.\d+$/, ''), p = m.pbrMetallicRoughness ?? {}, em = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? (m.emissiveFactor?.some(v => v > 0) ? 1 : 0);
  const [kind, scale, bump] = em ? [16, 1, 0] : KINDS[name] ?? [0, 1, 1];
  const r = v => +v.toFixed(4), c = (em ? m.emissiveFactor : p.baseColorFactor ?? [1, 1, 1]).slice(0, 3).map(r);
  const rec = { name, kind, scale, bump, color: c, rough: r(p.roughnessFactor ?? 1), metal: r(p.metallicFactor ?? 1), glow: r(em) }, key = JSON.stringify({ ...rec, name: '' });
  if (!matKey.has(key)) { matKey.set(key, mats.length); mats.push(rec); }
  return matKey.get(key);
}

// ───── Un objet : sommets fusionnés (position, normale, matériau, extra) ─────
function gather(glb, node, filter) {
  const m = glb.j.meshes[node.mesh], V = [], I = [], seen = new Map();
  for (const p of m.primitives) {
    const mat = glb.j.materials[p.material];
    if (!filter(mat.name.replace(/\.\d+$/, ''))) continue;
    const P = glb.acc(p.attributes.POSITION), N = glb.acc(p.attributes.NORMAL), idx = glb.acc(p.indices).a, id = matOf(mat);
    const U = node.name.startsWith('belt_band') ? glb.acc(p.attributes.TEXCOORD_0) : null, C = p.attributes.COLOR_0 !== undefined ? glb.acc(p.attributes.COLOR_0) : null;
    for (const q of idx) {
      const v = [P.a[q * 3], P.a[q * 3 + 1], P.a[q * 3 + 2], N.a[q * 3], N.a[q * 3 + 1], N.a[q * 3 + 2], id, U ? U.a[q * 2] : C ? C.a[q * C.c] : 0, U ? U.a[q * 2 + 1] : C ? C.a[q * C.c + 1] : 0, C ? C.a[q * C.c + 2] : 0];
      const key = v.map((x, k) => (k < 3 ? x.toFixed(4) : k < 6 ? x.toFixed(2) : x.toFixed(3))).join();
      let g = seen.get(key);
      if (g === undefined) { g = V.length; seen.set(key, g); V.push(v); }
      I.push(g);
    }
  }
  return { V, I: new Uint32Array(I) };
}

function simplify(g, err, target = 0) {
  if (!g.I.length) return g;
  const pos = new Float32Array(g.V.length * 3), at = new Float32Array(g.V.length * 3);
  g.V.forEach((v, i) => { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = v[k]; at[i * 3 + k] = v[3 + k]; } });
  const flags = ['ErrorAbsolute'];
  const [I] = S.simplifyWithAttributes(g.I, pos, 3, at, 3, [err * 0.6, err * 0.6, err * 0.6], null, target * 3, err, flags);
  return compact(g.V, I);
}
function compact(V, I) {
  const map = new Int32Array(V.length).fill(-1), W = [];
  const J = new Uint32Array(I.length);
  I.forEach((v, q) => { if (map[v] < 0) { map[v] = W.length; W.push(V[v]); } J[q] = map[v]; });
  return { V: W, I: J };
}

// ───── Occlusion ambiante : part de ciel vue depuis chaque sommet ─────
const DIRS = Array.from({ length: 40 }, (_, i) => { const y = 1 - (i + 0.5) / 40 * 2, a = i * 2.399963, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; });
function bakeAO(g, others, ground, size) {
  const src = new Float32Array((g.I.length + others.reduce((s, o) => s + o.I.length, 0)) * 3);
  let n = 0;
  for (const o of [g, ...others]) for (const i of o.I) for (let k = 0; k < 3; k++) src[n++] = o.V[i][k];
  const bvh = new BVH(src), max = size * 0.35, eps = size * 0.002 + 0.002;
  return g.V.map(v => {
    let open = 0, tot = 0;
    const ox = v[0] + v[3] * eps, oy = v[1] + v[4] * eps, oz = v[2] + v[5] * eps;
    for (const [x, y, z] of DIRS) {
      const c = x * v[3] + y * v[4] + z * v[5];
      if (c <= 0.05) continue;
      tot += c;
      let d = bvh.ray(ox, oy, oz, x, y, z, max);
      if (ground && y < 0) { const t = Math.max(0, -oy / y); if (t < max && (d < 0 || t < d)) d = t; }
      open += d < 0 ? c : c * 0.75 * (d / max) ** 0.6;
    }
    return tot ? open / tot : 1;
  });
}

// ───── Sortie ─────
const chunks = [], meshes = {}; let offset = 0;
const push = u8 => { const o = offset; chunks.push(Buffer.from(u8)); offset += u8.length; const pad = -offset & 3; if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; } return [o, u8.length]; };
let tv = 0, tt = 0, t0 = 0;
function emit(name, g, ao, part) {
  if (!g.I.length) return;
  // ordre des triangles pour le cache de sommets
  const I0 = g.I.slice(), [remap, nv] = E.reorderMesh(I0, true, true), V = new Array(nv), A = new Float32Array(nv), Q = new Uint8Array(nv);
  g.V.forEach((v, i) => { if (remap[i] !== 0xffffffff) { V[remap[i]] = v; A[remap[i]] = ao ? ao[i] : 1; Q[remap[i]] = part ? part[i] : 0; } });
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const v of V) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); }
  const ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-6), buf = new ArrayBuffer(nv * 16), dv = new DataView(buf);
  V.forEach((v, i) => {
    const o = i * 16, s = Math.abs(v[3]) + Math.abs(v[4]) + Math.abs(v[5]) || 1;
    for (let k = 0; k < 3; k++) dv.setUint16(o + k * 2, Math.round((v[k] - lo[k]) / ext * 65535), true);
    dv.setUint8(o + 6, v[6]); dv.setUint8(o + 7, Math.round(Math.min(1, A[i]) * 255));
    let x = v[3] / s, y = v[4] / s; const z = v[5] / s;
    if (z < 0) { const a = x; x = (1 - Math.abs(y)) * (a >= 0 ? 1 : -1); y = (1 - Math.abs(a)) * (y >= 0 ? 1 : -1); }
    dv.setInt16(o + 8, Math.round(x * 32767), true); dv.setInt16(o + 10, Math.round(y * 32767), true);
    for (let k = 0; k < 3; k++) dv.setUint8(o + 12 + k, Math.round(Math.min(1, Math.max(0, v[7 + k])) * 255));
    dv.setUint8(o + 15, Q[i]);
  });
  const [vo, vl] = push(E.encodeVertexBuffer(new Uint8Array(buf), nv, 16)), [io, il] = push(E.encodeIndexBuffer(new Uint8Array(I0.buffer, I0.byteOffset, I0.byteLength), I0.length, 4));
  meshes[name] = { nv, ni: I0.length, lo: lo.map(v => +v.toFixed(5)), ext: +ext.toFixed(5), v: [vo, vl], i: [io, il] };
  tv += nv; tt += I0.length / 3;
}

const ERR = { ant: 0.0006, belts: 0.0012, buildings: 0.0025, docks: 0.006, nest: 0.006, props: 0.02 };
const ERR_NODE = { leaf_dry: 0.05, cherry: 0.02, sugar: 0.001, desk: 0.004, chair: 0.004, crown: 0.02, nest_dome: 0.004, nest_sign: 0.001 };
const lib = {}, markers = {};
for (const f of ['ant', 'belts', 'buildings', 'docks', 'nest', 'props']) {
  const glb = readGlb(`art/models/${f}.glb`);
  for (const node of glb.j.nodes) {
    if (node.mesh === undefined) continue;
    const mk = /^op_(\w+)_spot$/.exec(node.name);
    if (mk) {
      // repère d'opératrice : triangle dont la pointe donne le regard
      const v = glb.acc(glb.j.meshes[node.mesh].primitives[0].attributes.POSITION).a, p = [0, 1, 2].map(i => [...v.slice(i * 3, i * 3 + 3)]), c = [0, 1, 2].map(k => (p[0][k] + p[1][k] + p[2][k]) / 3);
      const far = p.map(q => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2])), tip = far.indexOf(Math.max(...far)), b = [0, 1, 2].map(k => (p[(tip + 1) % 3][k] + p[(tip + 2) % 3][k]) / 2);
      const d = [0, 1, 2].map(k => p[tip][k] - b[k]), l = Math.hypot(...d);
      markers[mk[1]] = { pos: b.map(x => +x.toFixed(4)), fwd: d.map(x => +(x / l).toFixed(4)) };
      continue;
    }
    const all = gather(glb, node, () => true); t0 += all.I.length / 3;
    const err = ERR_NODE[node.name] ?? ERR[f];
    lib[node.name] = { f, solid: simplify(gather(glb, node, n => !GLASS.has(n)), err), glass: simplify(gather(glb, node, n => GLASS.has(n)), err) };
    // version lointaine des modèles lourds
    const heavy = lib[node.name].solid.I.length / 3;
    if (f !== 'ant' && heavy > 1000 && !/^belt_band/.test(node.name)) lib[node.name].far = simplify(gather(glb, node, n => !GLASS.has(n)), err * (f === 'belts' ? 12 : 9));
  }
}
// pièces voisines prises en compte dans l'occlusion
for (const [name, { f, solid, glass, far }] of Object.entries(lib)) {
  if (f === 'ant' || name === 'hardhat') continue;
  let lo = 1e9, hi = -1e9, ext = 0;
  for (const v of solid.V.length ? solid.V : glass.V) { lo = Math.min(lo, v[1]); hi = Math.max(hi, v[1]); ext = Math.max(ext, Math.abs(v[0]), Math.abs(v[2]), v[1]); }
  const ground = lo < 0.2 && lo > -0.3 && !/^(crane_jib|wheel_rotor|store_pile|nest_sign|deco_cherry|comp_press|wheel_bulb)/.test(name);
  emit(name, solid, solid.V.length ? bakeAO(solid, [], ground, ext) : null);
  if (glass.V.length) emit(name + '~glass', glass, null);
  if (far) emit(name + '~far', far, bakeAO(far, [], ground, ext));
}
// ───── La fourmi : toutes ses pièces dans un maillage, répétées par patte, en trois niveaux de détail ─────
// numéros : 0 thorax, 1 gastre, 2 tête, 3-4 mandibules, 5-6 scapes, 7-8 flagelles, 9-14 fémurs, 15-20 tibias, 21 charge, 22 casque
const COPIES = [[0], [1], [2], [3], [4], [5, 6], [7, 8], [9, 10, 11, 12, 13, 14], [15, 16, 17, 18, 19, 20], [21], [22]];
const LOD = [null, [260, 300, 520, 40, 40, 24, 36, 40, 36, 60, 200], [60, 90, 150, 12, 12, 8, 12, 12, 10, 20, 60]];
LOD.forEach((budget, l) => {
  const V = [], I = [], part = [], ao = [];
  ANT_PARTS.forEach((n, k) => {
    const g = budget ? simplify(lib[n].solid, l === 1 ? 0.012 : 0.05, budget[k]) : lib[n].solid;
    for (const c of COPIES[k]) { const b = V.length; for (const v of g.V) { V.push(v); part.push(c); ao.push(1); } for (const i of g.I) I.push(b + i); }
  });
  emit('ant' + l, { V, I: new Uint32Array(I) }, ao, part);
  console.log(`fourmi ${l} : ${I.length / 3} triangles`);
});

const head = Buffer.from(JSON.stringify({ mats, meshes, markers })), h4 = Buffer.alloc(4), pad = Buffer.alloc(-(4 + head.length) & 3, 32);
h4.writeUInt32LE(head.length + pad.length);
fs.writeFileSync('public/models.bin', Buffer.concat([h4, head, pad, ...chunks]));
console.log(`${Object.keys(meshes).length} maillages, ${mats.length} matériaux, ${Math.round(t0)} → ${Math.round(tt)} triangles, ${tv} sommets, ${(fs.statSync('public/models.bin').size / 1024).toFixed(0)} Ko`);
for (const [n, m] of Object.entries(meshes)) if (m.ni > 12000) console.log(`  ${n} ${m.ni / 3}`);
await vite.close();
