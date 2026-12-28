// ─────────────────────────────────────────────────────────────
// Affichage d'un gâteau : 25 tranches maillées dans un fil séparé,
// et la matière procédurale de chaque recette.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { AREA, BLOCKS, CAKE_R, CW, LAYERS } from '../core/cfg';
import type { CakeSim } from '../sim/gallery';
import { CAKE_GLSL, CAP_GLSL } from './cake.glsl';
import { castShadow, gfx, markShadows, surf } from './gfx';
import { CELLS, CHUNK, NCH, LEVELS, buildChunk, densityAt, levelOf, type ChunkMesh } from './mesher';
import type { MeshJob } from './mesher.worker';

let worker: Worker | null = null;
const views: CakeView[] = [];
let pending = 0;
function post(job: MeshJob, transfer: Transferable[] = []) {
  pending += job.chunks.length;
  worker!.postMessage(job, transfer);
}
export function startMesher(): Promise<void> {
  return new Promise(res => {
    try {
      worker = new Worker(new URL('./mesher.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<{ cake: number; n: number; m: ChunkMesh }>) => { pending--; views[e.data.cake]?.apply(e.data.n, e.data.m); };
      worker.onerror = () => { worker = null; pending = 0; for (const v of views) v.rebuildAll(); }; // pas de fil séparé : on maille ici
    } catch { worker = null; }
    res();
  });
}
export const mesherIdle = () => pending === 0;

export class CakeView {
  readonly level = new Uint8Array(BLOCKS);
  readonly chunks: (ChunkMesh | null)[] = new Array(NCH * NCH).fill(null);
  readonly group = new THREE.Group();
  private readonly meshes: (THREE.Mesh | null)[] = new Array(NCH * NCH).fill(null);
  private readonly mat: THREE.ShaderMaterial;
  private readonly want = new Set<number>(); private readonly cols = new Set<number>();
  private busy = 0;
  private readonly cap: THREE.Mesh; // la pâte coupée devant la caméra, quand elle est dedans

  constructor(readonly K: CakeSim, scene: THREE.Scene) {
    views[K.index] = this;
    const c = (h: string) => ({ value: new THREE.Color(h) }), t = K.theme;
    this.mat = surf({
      cut: true, defines: { STYLE: K.index }, decl: 'VARY vec3 vS;', vdecl: 'in vec4 sh;', vert: 'vS = sh.rgb;',
      uniforms: { crust: c(t.crust), glaze: c(t.glaze), fill: c(t.fill), accent: c(t.accent), chunk: c(t.chunk), center: { value: new THREE.Vector2(K.cx, K.cz) } },
      ...CAKE_GLSL,
    });
    this.group.position.set(K.cx, 0, K.cz);
    scene.add(this.group);
    const cap = (this.cap = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).translate(0, 0, -0.4), surf({ unlit: true, defines: { STYLE: K.index }, uniforms: this.mat.uniforms, ...CAP_GLSL })));
    cap.renderOrder = -20; cap.frustumCulled = false; cap.matrixAutoUpdate = cap.matrixWorldAutoUpdate = false; cap.visible = false;
    cap.onBeforeRender = (_r, _s, cam) => { cap.matrixWorld.copy(cam.matrixWorld); }; scene.add(cap);
    this.rebuildAll();
  }

  rebuildAll() {
    const { cake, cpv } = this.K;
    for (let b = 0; b < BLOCKS; b++) this.level[b] = levelOf(cake[b], cpv);
    this.K.clearDirty();
    this.want.clear(); this.cols.clear();
    const all = Array.from({ length: NCH * NCH }, (_, i) => i);
    if (worker) { this.busy += all.length; post({ cake: this.K.index, full: this.level.slice(), chunks: all }); }
    else for (const n of all) { this.busy++; this.apply(n, buildChunk(this.level, n)); }
  }

  apply(n: number, m: ChunkMesh) {
    this.busy--;
    this.chunks[n] = m;
    let mesh = this.meshes[n];
    if (!m.idx.length) { if (mesh) mesh.visible = false; markShadows(); return; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 4, true));
    g.setAttribute('sh', new THREE.BufferAttribute(m.sh, 4, true));
    g.setIndex(new THREE.BufferAttribute(m.idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3((n % NCH) * CHUNK - 31, 6, Math.floor(n / NCH) * CHUNK - 31), 13.5);
    if (mesh) { mesh.geometry.dispose(); mesh.geometry = g; mesh.visible = true; markShadows(); return; }
    mesh = new THREE.Mesh(g, this.mat);
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh); this.meshes[n] = mesh;
    castShadow(mesh);
  }

  // Colonnes modifiées par la simulation → tranches à refaire
  update() {
    const K = this.K;
    this.mat.side = gfx.slice ? THREE.DoubleSide : THREE.FrontSide; // percé, on voit la pâte en coupe
    this.cap.visible = gfx.cap === K.index;
    if (K.dirtyCols.length) {
      for (const c of K.dirtyCols) {
        let ch = false;
        for (let y = 0; y < LAYERS; y++) { const b = c + y * AREA, l = levelOf(K.cake[b], K.cpv); if (l !== this.level[b]) { this.level[b] = l; ch = true; } }
        if (ch) this.changed(c);
      }
      K.clearDirty();
    }
    if (!this.want.size || this.busy > 0) return;
    const cols = Uint16Array.from(this.cols), lev = new Uint8Array(cols.length * LAYERS), chunks = [...this.want];
    cols.forEach((c, q) => { for (let y = 0; y < LAYERS; y++) lev[q * LAYERS + y] = this.level[c + y * AREA]; });
    this.want.clear(); this.cols.clear(); this.busy += chunks.length;
    if (worker) post({ cake: K.index, cols, lev, chunks }, [lev.buffer]);
    else for (const n of chunks) this.apply(n, buildChunk(this.level, n));
  }
  private changed(c: number) {
    this.cols.add(c);
    const i = c % CW, k = Math.floor(c / CW), cl = (v: number) => Math.min(NCH - 1, Math.max(0, Math.floor(v / CHUNK)));
    for (const a of [-2, 2]) for (const b of [-2, 2]) this.want.add(cl(i + a) + cl(k + b) * NCH);
  }

  // ───── Collisions ─────
  density(x: number, y: number, z: number) { return densityAt(this.level, x - this.K.cx, y, z - this.K.cz); }
  near(x: number, z: number, r: number) { const dx = x - this.K.cx, dz = z - this.K.cz; return dx * dx + dz * dz < (CAKE_R + 1.5 + r) ** 2; }
  // f reçoit les triangles (monde) proches de la boîte, dans un tampon de 9 flottants
  private static buf = new Float32Array(9);
  tris(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, f: (t: Float32Array, o: number) => void) {
    if (y0 > LAYERS + 1) return;
    const { cx, cz } = this.K, T = CakeView.buf;
    // colonne (i, k) : ses sommets sont entre i − 1,5 et i + 1,5 (repère : i − 39 + 0,5)
    const i0 = Math.floor(x0 - cx + 39 - 1.5), i1 = Math.floor(x1 - cx + 39 + 1), k0 = Math.floor(z0 - cz + 39 - 1.5), k1 = Math.floor(z1 - cz + 39 + 1);
    for (let k = Math.max(-1, k0); k <= Math.min(CW - 1, k1); k++) for (let i = Math.max(-1, i0); i <= Math.min(CW - 1, i1); i++) {
      const ci = Math.max(0, Math.floor(i / CHUNK)), ck = Math.max(0, Math.floor(k / CHUNK)), m = this.chunks[ci + ck * NCH];
      if (!m) continue;
      const q = i - ci * CHUNK + 1 + (k - ck * CHUNK + 1) * CELLS;
      for (let t = m.cells[q], e = m.cells[q + 1]; t < e; t += 3) {
        let ylo = 1e9, yhi = -1e9;
        for (let v = 0; v < 3; v++) { const o = m.idx[t + v] * 3; T[v * 3] = m.pos[o] + cx; T[v * 3 + 1] = m.pos[o + 1]; T[v * 3 + 2] = m.pos[o + 2] + cz; if (T[v * 3 + 1] < ylo) ylo = T[v * 3 + 1]; if (T[v * 3 + 1] > yhi) yhi = T[v * 3 + 1]; }
        if (ylo <= y1 && yhi >= y0) f(T, 0);
      }
    }
  }
}
export { LEVELS };
