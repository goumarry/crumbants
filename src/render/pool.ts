// ─────────────────────────────────────────────────────────────
// Objets répétés : un appel de dessin par modèle, quel que soit leur
// nombre, avec une version simplifiée au loin.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { castShadow } from './gfx';

export interface PoolOpts { far?: THREE.BufferGeometry | null; dist?: number; shadow?: 'static' | 'moving' | null; depth?: THREE.Material; order?: number; extra?: boolean }
const all: Pool[] = [];

export class Pool {
  n = 0;
  private M = new Float32Array(16 * 16); private T = new Float32Array(16 * 4);
  private readonly near: THREE.InstancedMesh; private readonly far: THREE.InstancedMesh | null = null;
  constructor(private readonly scene: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, private readonly o: PoolOpts = {}) {
    this.near = this.make(geo, mat);
    if (o.far) this.far = this.make(o.far, mat);
    all.push(this);
  }
  private make(g: THREE.BufferGeometry, mat: THREE.Material) {
    const own = new THREE.BufferGeometry();
    for (const k in g.attributes) own.setAttribute(k, g.attributes[k]);
    own.setIndex(g.index);
    const m = new THREE.InstancedMesh(own, mat, 16);
    m.frustumCulled = false; m.count = 0; m.visible = false; m.renderOrder = this.o.order ?? 0;
    if (this.o.extra !== false) own.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array(16 * 4), 4));
    this.scene.add(m);
    if (this.o.shadow) castShadow(m, this.o.shadow, this.o.depth);
    return m;
  }
  begin() { this.n = 0; return this; }
  add(m: THREE.Matrix4, r = 1, g = 1, b = 1, a = 1) {
    if (this.n * 16 >= this.M.length) {
      const M = new Float32Array(this.M.length * 2), T = new Float32Array(this.T.length * 2);
      M.set(this.M); T.set(this.T); this.M = M; this.T = T;
    }
    this.M.set(m.elements, this.n * 16);
    const o = this.n++ * 4; this.T[o] = r; this.T[o + 1] = g; this.T[o + 2] = b; this.T[o + 3] = a;
  }
  remove(i: number) { this.M[i * 16] = this.M[i * 16 + 5] = this.M[i * 16 + 10] = 0; this.M[i * 16 + 1] = this.M[i * 16 + 2] = this.M[i * 16 + 4] = this.M[i * 16 + 6] = this.M[i * 16 + 8] = this.M[i * 16 + 9] = 0; this.M[i * 16 + 13] = -50; }
  // répartit les exemplaires entre le modèle détaillé et le modèle lointain
  flush(cam: THREE.Vector3) {
    let a = 0, b = 0;
    const d2 = (this.o.dist ?? 20) ** 2, N = this.fit(this.near), F = this.far && this.fit(this.far);
    for (let i = 0; i < this.n; i++) {
      const o = i * 16, dx = this.M[o + 12] - cam.x, dy = this.M[o + 13] - cam.y, dz = this.M[o + 14] - cam.z;
      const t = F && dx * dx + dy * dy + dz * dz > d2 ? F : N, k = t === N ? a++ : b++;
      for (let q = 0; q < 16; q++) t.M[k * 16 + q] = this.M[o + q];
      if (t.T) for (let q = 0; q < 4; q++) t.T[k * 4 + q] = this.T[i * 4 + q];
    }
    this.commit(this.near, a);
    if (this.far) this.commit(this.far, b);
  }
  private fit(m: THREE.InstancedMesh) {
    const cap = m.instanceMatrix.count;
    if (cap < this.n) {
      const c = Math.max(this.n, cap * 2);
      m.dispose();
      m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(c * 16), 16);
      if (m.geometry.attributes.iT) m.geometry.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array(c * 4), 4));
    }
    return { M: m.instanceMatrix.array as Float32Array, T: m.geometry.attributes.iT?.array as Float32Array | undefined };
  }
  private commit(m: THREE.InstancedMesh, n: number) {
    m.count = n; m.visible = n > 0;
    if (!n) return;
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
    const t = m.geometry.attributes.iT as THREE.InstancedBufferAttribute | undefined;
    if (t) { t.clearUpdateRanges(); t.addUpdateRange(0, n * 4); t.needsUpdate = true; }
  }
  static count() { return all.length; }
}

const M = new THREE.Matrix4();
// matrice « posée au sol » : position, orientation autour de la verticale, échelle
export function at(x: number, y: number, z: number, yaw = 0, sx = 1, sy = sx, sz = sx) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return M.set(c * sx, 0, s * sz, x, 0, sy, 0, y, -s * sx, 0, c * sz, z, 0, 0, 0, 1);
}

// Surface de révolution (ou grille refermée) lisse, colorée par sommet
export type Ring = { nu: number; nv: number; pos: (u: number, v: number) => [number, number, number]; col: (u: number, v: number) => [number, number, number, number?] };
export function lathe(parts: Ring[]): THREE.BufferGeometry {
  const P: number[] = [], C: number[] = [], I: number[] = [];
  for (const { nu, nv, pos, col } of parts) {
    const base = P.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { P.push(...pos(i / nu, j / nv)); const c = col(i / nu, j / nv); C.push(c[0], c[1], c[2], c[3] ?? 0); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * nu + i, b = base + j * nu + ((i + 1) % nu); I.push(a, a + nu, b, b, a + nu, b + nu); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('col', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
// profil : liste de (rayon, hauteur, couleur) ; les couleurs sont données en linéaire, a = 1 si la partie se teinte
export type P3 = [number, number, [number, number, number, number?]];
export const profile = (rings: P3[], seg: number, x = 0, y = 0, z = 0, mod?: (r: number, s: number) => number): Ring => ({
  nu: seg, nv: rings.length - 1,
  pos: (u, v) => { const j = Math.round(v * (rings.length - 1)), a = u * Math.PI * 2, r = rings[j][0] * (mod?.(j, Math.round(u * seg)) ?? 1); return [x + Math.cos(a) * r, y + rings[j][1], z + Math.sin(a) * r]; },
  col: (_u, v) => rings[Math.round(v * (rings.length - 1))][2],
});
