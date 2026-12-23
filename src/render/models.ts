// Lecture de models.bin (voir tools/assets.mjs) : géométries prêtes à dessiner et table des matériaux.
import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { U, glassMat, propMat } from './gfx';

interface Mat { name: string; kind: number; scale: number; bump: number; color: number[]; rough: number; metal: number; glow: number }
interface Rec { nv: number; ni: number; lo: number[]; ext: number; v: [number, number]; i: [number, number] }
let head: { mats: Mat[]; meshes: Record<string, Rec>; markers: Record<string, { pos: number[]; fwd: number[] }> };
const geos = new Map<string, THREE.BufferGeometry>();

export async function loadModels(progress: (f: number) => void) {
  const res = await fetch('./models.bin');
  if (!res.ok || !res.body) throw new Error('models.bin introuvable');
  const total = +(res.headers.get('content-length') ?? 0) || 1.9e6, parts: Uint8Array[] = [], rd = res.body.getReader();
  let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress(Math.min(1, got / total)); }
  const buf = new Uint8Array(got);
  let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  await MeshoptDecoder.ready;
  const n = new DataView(buf.buffer).getUint32(0, true), base = 4 + n;
  head = JSON.parse(new TextDecoder().decode(buf.subarray(4, base)));
  for (const [name, m] of Object.entries(head.meshes)) {
    const V = new Uint8Array(m.nv * 16), I = new Uint32Array(m.ni);
    MeshoptDecoder.decodeVertexBuffer(V, m.nv, 16, buf.subarray(base + m.v[0], base + m.v[0] + m.v[1]));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(I.buffer), m.ni, 4, buf.subarray(base + m.i[0], base + m.i[0] + m.i[1]));
    const u16 = new Uint16Array(V.buffer), i16 = new Int16Array(V.buffer), P = new Float32Array(m.nv * 3), N = new Int8Array(m.nv * 4), M = new Float32Array(m.nv * 2), X = new Uint8Array(m.nv * 4);
    for (let i = 0; i < m.nv; i++) {
      for (let k = 0; k < 3; k++) P[i * 3 + k] = m.lo[k] + (u16[i * 8 + k] / 65535) * m.ext;
      let x = i16[i * 8 + 4] / 32767, y = i16[i * 8 + 5] / 32767; const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) { const a = x; x = (1 - Math.abs(y)) * (a >= 0 ? 1 : -1); y = (1 - Math.abs(a)) * (y >= 0 ? 1 : -1); }
      const l = 127 / Math.hypot(x, y, z);
      N[i * 4] = Math.round(x * l); N[i * 4 + 1] = Math.round(y * l); N[i * 4 + 2] = Math.round(z * l);
      M[i * 2] = V[i * 16 + 6]; M[i * 2 + 1] = V[i * 16 + 7] / 255;
      for (let k = 0; k < 4; k++) X[i * 4 + k] = V[i * 16 + 12 + k];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
    g.setAttribute('mat', new THREE.BufferAttribute(M, 2));                 // numéro de matériau, occlusion
    g.setAttribute('extra', new THREE.BufferAttribute(X, 4, false));        // uv ou couleur (0-255), numéro de pièce
    g.setIndex(new THREE.BufferAttribute(m.nv < 65536 ? new Uint16Array(I) : I, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    geos.set(name, g);
  }
  head.mats.forEach(writeMat);
  matCount = head.mats.length;
  matTex.needsUpdate = true;
  U.uMats.value = matTex;
}

// ───── Table des matériaux : ceux du fichier, puis ceux ajoutés par le code ─────
const MW = 256, matData = new Float32Array(MW * 3 * 4), matTex = new THREE.DataTexture(matData, MW, 3, THREE.RGBAFormat, THREE.FloatType), added = new Map<string, number>();
let matCount = 0;
type MatDef = Pick<Mat, 'color' | 'glow' | 'rough' | 'metal' | 'kind' | 'scale' | 'bump'>;
function writeMat(m: MatDef, i: number) {
  matData.set([...m.color, m.glow], i * 4);
  matData.set([m.rough, m.metal, 0, 0], (MW + i) * 4);
  matData.set([m.kind, m.scale, m.bump, 0], (2 * MW + i) * 4);
}
export function defMat(color: string, o: Partial<Omit<MatDef, 'color'>> = {}): number {
  const key = color + JSON.stringify(o);
  let id = added.get(key);
  if (id === undefined) {
    id = matCount++;
    added.set(key, id);
    const c = new THREE.Color(color);
    writeMat({ color: [c.r, c.g, c.b], glow: 0, rough: 0.6, metal: 0, kind: 0, scale: 1, bump: 1, ...o }, id);
    matTex.needsUpdate = true;
  }
  return id;
}

// ───── Assemblage de formes simples en un seul maillage (un appel de dessin) ─────
export class Builder {
  private readonly P: number[] = []; private readonly N: number[] = []; private readonly M: number[] = []; private readonly I: number[] = [];
  get empty() { return !this.I.length; }
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, mat: number, ao = 1) {
    const p = g.attributes.position, n = g.attributes.normal, idx = g.index, base = this.P.length / 3, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m), own = g.attributes.mat;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); this.P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); this.N.push(v.x, v.y, v.z);
      this.M.push(mat < 0 && own ? own.getX(i) : mat, own ? own.getY(i) : ao);
    }
    const k = idx ? idx.count : p.count;
    for (let i = 0; i < k; i++) this.I.push(base + (idx ? idx.getX(i) : i));
    return this;
  }
  at(g: THREE.BufferGeometry, mat: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    return this.add(g, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz)), mat);
  }
  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, mat: number, ao = 1) { this.P.push(x, y, z); this.N.push(nx, ny, nz); this.M.push(mat, ao); return this.P.length / 3 - 1; }
  tri(a: number, b: number, c: number) { this.I.push(a, b, c); }
  build(): THREE.BufferGeometry {
    const { P, N, I } = this;
    // l'ordre des sommets suit les normales
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x1 = P[b] - P[a], y1 = P[b + 1] - P[a + 1], z1 = P[b + 2] - P[a + 2], x2 = P[c] - P[a], y2 = P[c + 1] - P[a + 1], z2 = P[c + 2] - P[a + 2];
      if ((y1 * z2 - z1 * y2) * (N[a] + N[b] + N[c]) + (z1 * x2 - x1 * z2) * (N[a + 1] + N[b + 1] + N[c + 1]) + (x1 * y2 - y1 * x2) * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const q = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = q; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('mat', new THREE.Float32BufferAttribute(this.M, 2));
    g.setIndex(I); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

export function geo(name: string): THREE.BufferGeometry {
  const g = geos.get(name);
  if (!g) throw new Error(`modèle « ${name} » introuvable`);
  return g;
}
export const hasGeo = (name: string) => geos.has(name);
export const marker = (name: string) => head.markers[name];
export function matId(name: string) { return Math.max(0, head.mats.findIndex(m => m.name === name)); }

// Objet complet : partie opaque et partie vitrée
export function model(name: string): THREE.Object3D {
  const g = new THREE.Group();
  if (geos.has(name)) g.add(new THREE.Mesh(geo(name), propMat()));
  if (geos.has(name + '~glass')) { const m = new THREE.Mesh(geo(name + '~glass'), glassMat()); m.renderOrder = 5; g.add(m); }
  return g;
}

// Triangles (monde) d'un objet, pour les collisions et la carte de hauteur
export function trisOf(g: THREE.BufferGeometry, m: THREE.Matrix4, out: number[]) {
  const p = g.attributes.position, idx = g.index, v = new THREE.Vector3(), n = idx ? idx.count : p.count;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(m); out.push(v.x, v.y, v.z); }
}
