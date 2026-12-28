// ─────────────────────────────────────────────────────────────
// Miettes libres : les morceaux qu'un éboulement arrache tombent,
// rebondissent, roulent sur les pentes, se font pousser par les fourmis…
// et se ramassent en passant dessus.
// ─────────────────────────────────────────────────────────────
import { TAU, type V3 } from '../core/math';
import type { GameState } from './game';
import { groundAt } from './terrain';

export interface Loose { id: number; n: number; cake: number; r: number; x: number; y: number; z: number; px: number; py: number; pz: number; vx: number; vy: number; vz: number; ax: number; az: number; spin: number; roll: number; proll: number; t: number; sleep: boolean; grab: number; seed: number }
const MAX = 260, LIFE = 75;

export class LooseCrumbs {
  readonly list: Loose[] = [];
  private ids = 1;
  onGone: ((id: number) => void) | null = null;   // coop : prévenir les autres
  constructor(private readonly g: GameState) {}
  clear() { this.list.length = 0; }

  add(p: V3, n: number, cake: number, push = 1.6, id = 0, rnd = Math.random): Loose | null {
    if (n <= 0) return null;
    // trop de morceaux : le plus ancien laisse sa place (et ses miettes), les éboulements en lâchent donc toujours
    if (this.list.length >= MAX) { const o = this.list.shift()!; this.onGone?.(o.id); if (o.cake === cake) n += o.n; }
    const a = rnd() * TAU, v = push * (0.4 + rnd()), c: Loose = {
      id: id || this.ids++, n, cake, r: 0.1 + 0.13 * rnd() * rnd() + Math.min(0.08, n / 6000), x: p.x + (rnd() - 0.5) * 0.7, y: p.y + 0.15 + rnd() * 0.5, z: p.z + (rnd() - 0.5) * 0.7, px: 0, py: 0, pz: 0,
      vx: Math.sin(a) * v, vy: 1.2 + 2.4 * rnd() * push * 0.6, vz: Math.cos(a) * v, ax: 1, az: 0, spin: 4 * rnd(), roll: rnd() * TAU, proll: 0, t: 0, sleep: false, grab: -1, seed: rnd(),
    };
    c.px = c.x; c.py = c.y; c.pz = c.z; c.proll = c.roll;
    this.list.push(c);
    return c;
  }
  private solid(x: number, y: number, z: number) {
    if (y >= 12 || y < 0) return false;
    const K = this.g.cakeAtCell(Math.floor(x), Math.floor(z));
    return !!K && K.solidAt(Math.floor(x), Math.floor(y), Math.floor(z));
  }
  remove(id: number) { const i = this.list.findIndex(c => c.id === id); if (i >= 0) this.list.splice(i, 1); }

  tick(dt: number) {
    const L = this.list, g = this.g;
    if (!L.length) return;
    const ps = g.players();
    for (let i = L.length - 1; i >= 0; i--) {
      const c = L[i];
      c.px = c.x; c.py = c.y; c.pz = c.z; c.proll = c.roll; c.t += dt;
      if (c.t > LIFE) { L.splice(i, 1); continue; }
      // aspirée par la fourmi qui passe, si elle a de la place
      if (c.t > 0.7) for (const p of ps) {
        const dx = p.pos.x - c.x, dy = p.pos.y + 0.3 - c.y, dz = p.pos.z - c.z, d = Math.hypot(dx, dy, dz);
        if (d > 1.7 || p.ko > 0 || p.bag >= g.stats().cap) continue;
        c.sleep = false; c.grab = p.id;
        if (d < 0.42) { g.takeLoose(p, c); L.splice(i, 1); this.onGone?.(c.id); break; }
        const k = (9 * dt) / d; c.vx += dx * k * 6; c.vz += dz * k * 6; c.vy += dy * k * 5 + 12 * dt; c.vx *= 0.86; c.vz *= 0.86;
      }
      // un bloc est tombé dessus : elle ressort par le haut
      if (this.solid(c.x, c.y, c.z)) { let y = Math.floor(c.y) + 1; while (y < 12 && this.solid(c.x, y, c.z)) y++; c.y = c.py = y + c.r; c.vy = 1; c.sleep = false; }
      if (c.sleep) {
        // réveillée si le sol a disparu, ou par une patte qui la pousse
        if (((i + (g.playTime * 20 | 0)) & 7) === 0 && !this.solid(c.x, c.y - c.r - 0.06, c.z) && c.y - c.r > groundAt(c.x, c.z) + 0.08) c.sleep = false;
        else continue;
      }
      c.vy -= 20 * dt;
      const r = c.r;
      let nx = c.x + c.vx * dt, nz = c.z + c.vz * dt, ny = c.y + c.vy * dt;
      if (this.solid(nx + Math.sign(c.vx) * r, c.y, c.z)) { c.vx *= -0.35; nx = c.x; }
      if (this.solid(c.x, c.y, nz + Math.sign(c.vz) * r)) { c.vz *= -0.35; nz = c.z; }
      let floor = groundAt(nx, nz), soft = false;
      if (this.solid(nx, ny - r, nz)) { const f = Math.floor(ny - r) + 1; if (f > floor && f - (c.y - r) < 0.6) { floor = f; soft = true; } }
      if (ny - r <= floor) {
        ny = floor + r;
        if (c.vy < -1.6) c.vy *= -0.32; else c.vy = 0;
        // sur une pente (nid, assiette), elle roule vers le bas
        if (!soft) { const e = 0.18; c.vx -= (groundAt(nx + e, nz) - groundAt(nx - e, nz)) / (2 * e) * 9 * dt; c.vz -= (groundAt(nx, nz + e) - groundAt(nx, nz - e)) / (2 * e) * 9 * dt; }
        const fr = Math.max(0, 1 - dt * (2.4 + 0.25 / r)); c.vx *= fr; c.vz *= fr;
        if (c.vy === 0 && c.vx * c.vx + c.vz * c.vz < 0.012) { c.sleep = true; c.vx = c.vz = 0; }
      }
      c.x = nx; c.y = ny; c.z = nz;
      const v = Math.hypot(c.vx, c.vz);
      if (v > 0.05) { c.ax = c.vz / v; c.az = -c.vx / v; }
      c.roll += (v / r) * dt;
    }
    if (g.mirror) return;
    // les ouvrières poussent les miettes posées, et ramassent celles qui traînent
    const cap = g.colony.wstats().load;
    for (const w of g.colony.workers) if (w.state === 'travel' && w.stun <= 0 && ((w.id + (g.playTime * 20 | 0)) & 3) === 0) for (let i = L.length - 1; i >= 0; i--) {
      const c = L[i], dx = c.x - w.pos.x, dz = c.z - w.pos.z;
      if (dx * dx + dz * dz > 0.3 || Math.abs(c.y - w.pos.y) > 0.6) continue;
      if (c.t > 9 && w.load < cap && (w.load === 0 || w.loadC === c.cake)) {
        const t = Math.min(cap - w.load, Math.floor(c.n));
        w.load += t; w.loadV += t * g.cakes[c.cake].vm; w.loadC = c.cake; w.biteT = 1;
        this.onGone?.(c.id); L.splice(i, 1);
        break;
      }
      const l = Math.hypot(dx, dz) || 1; c.vx += (dx / l) * 1.3; c.vz += (dz / l) * 1.3; c.vy = Math.max(c.vy, 0.9); c.sleep = false;
    }
  }
}
