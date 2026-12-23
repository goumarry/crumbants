// Fil séparé : garde une copie des paliers de chaque gâteau et renvoie les tranches demandées.
import { AREA, BLOCKS, LAYERS } from '../core/cfg';
import { buildChunk } from './mesher';

export interface MeshJob { cake: number; full?: Uint8Array; cols?: Uint16Array; lev?: Uint8Array; chunks: number[] }
const levels = new Map<number, Uint8Array>();
self.onmessage = (e: MessageEvent<MeshJob>) => {
  const { cake, full, cols, lev, chunks } = e.data;
  let L = levels.get(cake);
  if (full) levels.set(cake, (L = full));
  if (!L) levels.set(cake, (L = new Uint8Array(BLOCKS)));
  if (cols && lev) for (let q = 0; q < cols.length; q++) for (let y = 0; y < LAYERS; y++) L[cols[q] + y * AREA] = lev[q * LAYERS + y];
  for (const n of chunks) {
    const m = buildChunk(L, n);
    (self as unknown as Worker).postMessage({ cake, n, m }, [m.pos.buffer, m.nor.buffer, m.sh.buffer, m.idx.buffer, m.cells.buffer]);
  }
};
