// Tous les sons du jeu sont calculés au démarrage, hors du fil principal : aucun fichier audio à télécharger.
// D'abord des bruitages (résonances et grains, comme de vrais objets), puis une note de chaque instrument :
// l'orchestre (music.ts) les accorde et les joue en direct.
import { mulberry } from './math';
const R = 44100, M = 32000, { sin, cos, exp, floor, min, max, PI, abs, tanh } = Math;
export interface Sound { name: string; rate: number; ch: Float32Array<ArrayBuffer>[] }
type Buf = Float32Array<ArrayBuffer>;
const TAU = 2 * PI, buf = (s: number, r = R) => new Float32Array(floor(s * r));

// filtre passe-bande à deux pôles : un grain de bruit qui passe dedans devient un choc sur une matière
function band(f: number, q: number, rate = R) {
  const w = (TAU * f) / rate, a = sin(w) / (2 * q), b0 = a / (1 + a), a1 = (-2 * cos(w)) / (1 + a), a2 = (1 - a) / (1 + a); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x: number) => { const y = b0 * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
const low = (f: number, rate = R) => { const k = 1 - exp((-TAU * f) / rate); let y = 0; return (x: number) => (y += (x - y) * k); };
function norm(s: Buf, peak: number) { let m = 1e-6; for (const v of s) m = max(m, abs(v)); for (let i = 0; i < s.length; i++) s[i] *= peak / m; const f = min(400, s.length >> 2); for (let i = 0; i < f; i++) s[s.length - 1 - i] *= i / f; return s; }
// résonances amorties : bois, verre, métal, porcelaine
function modes(dur: number, list: [number, number, number][], noise = 0, seed = 1) { // fréquence, force, amortissement
  const s = buf(dur), r = mulberry(seed);
  for (const [f, a, d] of list) { const p = r() * 6; for (let i = 0; i < s.length; i++) { const t = i / R; s[i] += a * sin(TAU * f * t + p) * exp(-t * d); } }
  if (noise) { const b = low(3500); for (let i = 0; i < min(s.length, R * 0.02); i++) s[i] += b(r() * 2 - 1) * noise * exp((-i / R) * 220); }
  return s;
}
// croquer : une salve de petites ruptures ; « crisp » : feuilletage sec, sinon mie moelleuse
function crunch(seed: number, crisp: number) {
  const r = mulberry(seed * 77 + 5), s = buf(0.1 + 0.07 * crisp), n = crisp ? 16 + floor(r() * 10) : 6 + floor(r() * 4);
  for (let g = 0; g < n; g++) {
    const at = floor(s.length * 0.75 * r() ** 1.5), f = crisp ? 1400 + 3800 * r() : 380 + 900 * r(), b = band(f, crisp ? 2.5 : 1.1), len = R * (crisp ? 0.012 : 0.035), a = (0.3 + 0.7 * r()) * (1 - at / s.length);
    for (let i = 0; i < len * 3 && at + i < s.length; i++) s[at + i] += b((r() * 2 - 1) * exp((-i / len) * 1.6)) * a * 3;
  }
  const l = low(crisp ? 9000 : 2600); let th = 0; for (let i = 0; i < s.length; i++) { th += (TAU * (150 - 500 * (i / R))) / R; s[i] = l(s[i]) + sin(th) * exp((-i / R) * 60) * 0.35; }
  return norm(s, 0.75);
}
const step = (seed: number) => { const r = mulberry(seed + 40), b = band(900 + 900 * r(), 1.4), s = buf(0.035); for (let i = 0; i < s.length; i++) s[i] = b((r() * 2 - 1) * exp((-i / R) * 190)); return norm(s, 0.4); };
// miette ramassée : petit « ploc » qui monte
const pop = (f0: number, f1: number, dur: number, vol: number) => { const s = buf(dur); let p = 0; for (let i = 0; i < s.length; i++) { const t = i / s.length; p += (TAU * (f0 + (f1 - f0) * t * t)) / R; s[i] = (sin(p) + 0.25 * sin(2 * p)) * sin(PI * min(1, t * 6) * 0.5) * (1 - t) ** 1.5 * vol; } return s; };
const mix = (dur: number, ...l: [Buf, number, number?][]) => { const s = buf(dur); for (const [b, at, v = 1] of l) { const o = floor(at * R); for (let i = 0; i < b.length && o + i < s.length; i++) s[o + i] += b[i] * v; } return s; };
const bell = (f: number, dur = 0.9, bright = 1) => modes(dur, [[f, 1, 5], [f * 2.01, 0.4 * bright, 7], [f * 3.02, 0.22 * bright, 10], [f * 5.4, 0.12 * bright, 18]], 0.1);
const coinS = (seed: number) => { const r = mulberry(seed), f = 2300 + 500 * r(); return mix(0.5, [modes(0.45, [[f, 1, 14], [f * 1.48, 0.8, 17], [f * 2.36, 0.45, 24], [f * 3.1, 0.2, 40]], 0.3, seed), 0], [modes(0.4, [[f * 1.33, 0.7, 13], [f * 2.05, 0.5, 18]], 0.2, seed + 1), 0.06 + 0.03 * r()]); };
const wood = (f: number, seed = 3) => modes(0.22, [[f, 1, 32], [f * 2.76, 0.4, 55], [f * 5.4, 0.18, 90]], 0.7, seed);
function noiseHit(dur: number, f: number, q: number, decay: number, seed: number, attack = 900) { const r = mulberry(seed), b = band(f, q), s = buf(dur); for (let i = 0; i < s.length; i++) { const t = i / R; s[i] = b(r() * 2 - 1) * exp(-t * decay) * (1 - exp(-t * attack)); } return s; }
function thump(f0: number, f1: number, dur: number, decay: number, click = 0) { const s = buf(dur); let p = 0; for (let i = 0; i < s.length; i++) { const t = i / R; p += (TAU * (f1 + (f0 - f1) * exp(-t * 28))) / R; s[i] = sin(p) * exp(-t * decay) + (i < 60 ? click * (1 - i / 60) : 0); } return s; }
function rumble() { // grondement, puis une pluie de morceaux qui retombent
  const r = mulberry(9), s = buf(1.7), l = low(170), l2 = low(90);
  for (let i = 0; i < s.length; i++) { const t = i / R; s[i] = l2(l(r() * 2 - 1)) * 16 * exp(-t * 2.6) * (1 - exp(-t * 40)); }
  for (let g = 0; g < 34; g++) { const at = floor(R * (0.1 + 1.3 * r() ** 0.8)), b = band(260 + 900 * r(), 1.6), a = 1.3 * (1 - at / s.length); for (let i = 0; i < R * 0.05 && at + i < s.length; i++) s[at + i] += b((r() * 2 - 1) * exp((-i / R) * 80)) * a; }
  return norm(s, 0.9);
}
function hiss(dur: number, f0: number, f1: number, fm: number, dep: number, seed: number) { // cri d'araignée : souffle grinçant
  const r = mulberry(seed), s = buf(dur); let p = 0, q = 0; const l = low(6000);
  for (let i = 0; i < s.length; i++) { const t = i / s.length; q += (TAU * fm) / R; p += (TAU * (f0 + (f1 - f0) * t) * (1 + dep * sin(q))) / R; s[i] = l(tanh(sin(p) * 2.4) * 0.5 + (r() * 2 - 1) * 0.55 * (0.5 + 0.5 * sin(q * 1.7))) * sin(PI * t) ** 0.6; }
  return norm(s, 0.7);
}
function roar() {
  const r = mulberry(4), s = buf(1.9), a = band(420, 1.2), b = band(1150, 2); let p = 0;
  for (let i = 0; i < s.length; i++) { const t = i / s.length; p += (TAU * (92 - 42 * t) * (1 + 0.03 * sin((i / R) * 170))) / R; const saw = ((p / TAU) % 1) * 2 - 1, x = saw + (r() * 2 - 1) * 0.6; s[i] = tanh((a(x) * 3 + b(x) * 1.8 + saw * 0.3) * 1.6) * min(1, t * 9) * (1 - t) ** 0.8; }
  return norm(s, 0.95);
}
// ───── Ambiances en boucle ─────
function loop(sec: number, f: (i: number, t: number, ch: number, r: () => number) => number, seed = 2) {
  const n = floor(M * sec), out = [0, 1].map(ch => { const r = mulberry(seed + ch * 7), s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = f(i, i / M, ch, r); return s; }), k = M >> 1;
  for (const s of out) for (let i = 0; i < k; i++) { const u = i / k; s[n - k + i] = s[n - k + i] * (1 - u) + s[i] * u; } // boucle sans clic
  return out;
}
// le fond des galeries : air sourd, gouttes de sirop
const cave = () => { const l = [low(120, M), low(120, M)], drops = Array.from({ length: 9 }, (_, i) => ({ t: 0.8 + i * 1.25 + ((i * 37) % 10) / 14, f: 620 + ((i * 53) % 9) * 95 })); return loop(12, (_i, t, c, r) => { let v = l[c](r() * 2 - 1) * 1.3 + 0.05 * sin(TAU * 55 * t + c) * (0.6 + 0.4 * sin((TAU * t) / 6)); for (const d of drops) for (let e = 0; e < 3; e++) { const q = t - d.t - e * 0.19; if (q > 0 && q < 0.3) v += sin(TAU * (d.f + 900 * q) * q) * exp(-q * 26) * 0.16 * 0.4 ** e * (c === e % 2 ? 1 : 0.55); } return v; }); };
const crickets = () => loop(9, (_i, t, c) => { const a = (t * 1.4 + c * 0.4) % 1, k = a < 0.35 ? max(0, sin(TAU * a * 23)) : 0; return sin(TAU * (4300 + c * 210) * t) * k * k * 0.1 * (0.6 + 0.4 * sin((TAU * t) / 9)); });
const machine = () => { const l = [low(500, M), low(500, M)]; return loop(4, (_i, t, c, r) => { const b = (t * 4) % 1; return sin(TAU * 62 * t) * 0.16 + sin(TAU * 124.5 * t + c) * 0.07 + l[c](r() * 2 - 1) * 0.3 * (0.4 + 0.6 * exp(-b * 9)) + sin(TAU * 880 * t) * exp(-b * 70) * 0.05 * ((t * 4) % 4 < 1 ? 1 : 0.4); }); };
function bird(kind: number) {
  const r = mulberry(kind * 13 + 1), k = 2 + floor(r() * 5), gap = 0.09 + 0.09 * r(), base = 2300 + r() * 1900, tr = r() < 0.5, s = new Float32Array(floor(M * (gap * k + 0.3)));
  for (let q = 0; q < k; q++) {
    const s0 = floor(M * gap * q), f0 = base * (1 + 0.12 * (r() - 0.5)), f1 = f0 * (0.75 + 0.6 * r()), len = M * gap * (0.55 + 0.35 * r()); let p = 0;
    for (let i = s0; i < s0 + len && i < s.length; i++) { const t = (i - s0) / len; p += (TAU * (f0 + (f1 - f0) * t + (tr ? 260 * sin(t * 50) : 0))) / M; s[i] = (sin(p) + 0.15 * sin(2 * p)) * sin(PI * t) ** 1.3 * 0.4; }
  }
  return s;
}
// ───── Instruments : une note chacun, jouée à la bonne hauteur ensuite ─────
// corde pincée (Karplus-Strong) : guitare manouche, contrebasse, pizzicato
function pluck(f: number, dur: number, damp: number, bright: number, body: [number, number, number][], seed: number) {
  const n = M / f, N = floor(n), fr = n - N, d = new Float32Array(N + 2), r = mulberry(seed), s = new Float32Array(floor(M * dur)), l = low(bright, M); let p = 0, last = 0;
  for (let i = 0; i < d.length; i++) d[i] = l(r() * 2 - 1);
  const pos = floor(N * 0.18), ex = d.slice(); for (let i = 0; i < d.length; i++) d[i] = ex[i] - ex[(i + pos) % d.length] * 0.8;
  const bs = body.map(([hz, q]) => band(hz, q, M));
  for (let i = 0; i < s.length; i++) { const L = N + 1, a = d[p], b = d[(p + 1) % L], x = a * (1 - fr) + b * fr, y = (x * 0.5 + last * 0.5) * damp; last = x; d[(p + L) % L] = y; p = (p + 1) % L; let o = a; bs.forEach((bb, k) => { o += bb(a) * body[k][2]; }); s[i] = o * (1 - exp((-i / M) * 700)); }
  return norm(s, 0.8);
}
const HUM = { vib: 5.2 };
function reed(f: number, dur: number, harm: number[], att: number, breath: number) { // clarinette, accordéon
  const s = new Float32Array(floor(M * dur)), r = mulberry(8), b = band(f * 3, 1.5, M); let p = 0;
  for (let i = 0; i < s.length; i++) { const t = i / M; p += (TAU * f * (1 + 0.005 * sin(TAU * HUM.vib * t) * min(1, max(0, (t - 0.18) * 4)))) / M; let v = 0; harm.forEach((h, k) => { if (h) v += h * sin(p * (k + 1)) * (k < 2 ? 1 : min(1, t / (att * 2))); }); s[i] = (v + b(r() * 2 - 1) * breath) * min(1, t / att) * exp(-t * 0.5) * min(1, (dur - t) * 12); }
  return norm(s, 0.7);
}
const mallet = (f: number, dur: number, h: [number, number, number][], tick: number) => { const s = new Float32Array(floor(M * dur)), r = mulberry(6); for (let i = 0; i < s.length; i++) { const t = i / M; let v = 0; for (const [m, a, d] of h) v += a * sin(TAU * f * m * t) * exp(-t * d); s[i] = v * (1 - exp(-t * 1500)) + (r() * 2 - 1) * tick * exp(-t * 400); } return norm(s, 0.7); };

const out = (name: string, rate: number, ...ch: Buf[]) => (postMessage as (m: Sound, t: Transferable[]) => void)({ name, rate, ch }, ch.map(c => c.buffer));
// bruitages d'abord : ils servent dès la première seconde
for (let i = 0; i < 6; i++) { out('crunch', R, crunch(i, 1)); out('munch', R, crunch(i + 20, 0)); }
for (let i = 0; i < 4; i++) { out('step', R, step(i)); out('coin', R, norm(coinS(i + 3), 0.42)); }
out('jump', R, pop(260, 620, 0.12, 0.3)); out('hover', R, norm(wood(1250), 0.35)); out('click', R, norm(mix(0.25, [wood(620), 0], [wood(930, 5), 0.045, 0.7]), 0.5));
out('loose', R, pop(520, 1250, 0.07, 0.32)); out('loose', R, pop(620, 1500, 0.06, 0.32));
out('full', R, norm(mix(0.5, [noiseHit(0.2, 700, 2, 24, 3), 0, 3], [wood(330), 0], [wood(247), 0.13]), 0.55));
out('buy', R, norm(mix(1.3, [coinS(9), 0, 0.5], [bell(784), 0.05], [bell(988), 0.13], [bell(1175), 0.21], [bell(1568), 0.29, 1.2]), 0.55));
out('find', R, norm(mix(1.4, ...[1568, 1976, 2349, 3136, 3951].map((f, i) => [bell(f, 0.9, 0.6), i * 0.055, 1 - i * 0.12] as [Buf, number, number])), 0.42));
out('rumble', R, rumble()); out('error', R, norm(mix(0.35, [wood(210), 0], [wood(178, 5), 0.11]), 0.6)); out('pickup', R, norm(mix(0.8, [pop(400, 900, 0.14, 1), 0], [bell(1318), 0.1, 0.6], [bell(1976), 0.19, 0.5]), 0.45));
out('build', R, norm(mix(0.45, [thump(190, 90, 0.2, 20), 0], [wood(480), 0.01, 0.9], [wood(720, 7), 0.12, 0.8], [wood(720, 8), 0.2, 0.6]), 0.6)); out('smash', R, norm(mix(0.5, [thump(150, 70, 0.25, 16), 0], [noiseHit(0.4, 900, 0.8, 14, 5), 0, 3], [wood(390), 0.05, 0.7]), 0.6));
out('squish', R, norm(mix(0.3, [noiseHit(0.22, 650, 1.6, 26, 11, 120), 0, 4], [pop(420, 140, 0.14, 0.7), 0]), 0.55)); out('cannon', R, norm(mix(0.4, [thump(260, 80, 0.25, 15, 0.4), 0], [noiseHit(0.25, 1300, 0.9, 20, 12), 0, 2.4]), 0.6));
out('hit', R, norm(mix(0.25, [thump(230, 110, 0.14, 30, 0.6), 0], [noiseHit(0.12, 2400, 1.5, 45, 13), 0, 3]), 0.65)); out('hit', R, norm(mix(0.25, [thump(200, 95, 0.14, 30, 0.6), 0], [noiseHit(0.12, 1900, 1.5, 40, 14), 0, 3]), 0.65));
out('ouch', R, norm(mix(0.5, [thump(320, 90, 0.3, 11, 0.5), 0], [hiss(0.25, 520, 260, 38, 0.2, 5), 0.02, 0.35]), 0.7)); out('spider', R, hiss(0.42, 760, 1150, 44, 0.35, 2)); out('spider', R, hiss(0.34, 900, 640, 52, 0.3, 3)); out('spiderdead', R, hiss(0.7, 900, 180, 30, 0.3, 4));
out('web', R, norm(mix(0.5, [noiseHit(0.4, 3200, 0.7, 12, 15, 30), 0, 2], [pop(900, 300, 0.2, 0.4), 0]), 0.45)); out('roar', R, roar()); out('slam', R, norm(mix(1.4, [thump(120, 34, 1.1, 4.5, 1), 0, 1.2], [rumble(), 0.03, 0.6]), 0.95)); out('charge', R, norm(noiseHit(0.9, 320, 0.8, 1.6, 16, 6), 0.6));
out('horn', R, norm(mix(1.5, ...[[196, 0], [196, 0.28], [294, 0.46]].map(([f, t]) => { const s = buf(t === 0.46 ? 0.95 : 0.24); let p = 0; const l = low(1500); for (let i = 0; i < s.length; i++) { const u = i / s.length; p += (f * (1 + 0.004 * sin((i / R) * 33))) / R; s[i] = l(tanh(((p % 1) * 2 - 1) * 1.8)) * min(1, u * 14) * (1 - u) ** 0.5; } return [s, t] as [Buf, number]; })), 0.6));
out('wings', R, norm((() => { const s = buf(0.5); for (let i = 0; i < s.length; i++) { const t = i / s.length; s[i] = tanh(3 * sin(TAU * 145 * (i / R))) * (0.5 + 0.5 * sin((i / R) * 140)) * sin(PI * t); } return s; })(), 0.3)); out('heart', R, norm(mix(0.7, [bell(1047), 0], [bell(1397), 0.09]), 0.3));
for (let i = 0; i < 6; i++) out('bird', M, bird(i));
// l'orchestre
const GTR: [number, number, number][] = [[240, 2, 1.4], [520, 3, 0.8], [1900, 2, 0.5]];
out('i:guitar', M, pluck(196, 1.4, 0.992, 5200, GTR, 1)); out('i:guitarHi', M, pluck(440, 1.3, 0.994, 7600, GTR, 2)); out('i:chop', M, pluck(196, 0.16, 0.955, 4300, GTR, 3));
out('i:bass', M, pluck(65.4, 1.5, 0.994, 900, [[95, 1.5, 2], [210, 2, 0.6]], 4)); out('i:pizz', M, pluck(330, 0.5, 0.972, 2600, [[420, 1.4, 1.2], [900, 2, 0.6]], 5));
out('i:clar', M, reed(293.66, 2.2, [1, 0.03, 0.55, 0.04, 0.32, 0.03, 0.14, 0.02, 0.07], 0.045, 0.05)); out('i:accord', M, reed(293.66, 2.6, [0.8, 0.55, 0.42, 0.36, 0.24, 0.18, 0.12, 0.1, 0.07, 0.05], 0.09, 0.02));
out('i:marimba', M, mallet(261.63, 0.9, [[1, 1, 7], [3.93, 0.3, 22], [9.5, 0.08, 60]], 0.1)); out('i:kalimba', M, mallet(392, 1.8, [[1, 1, 3.2], [2.01, 0.18, 6], [5.8, 0.16, 16], [6.3, 0.06, 20]], 0.05)); out('i:celesta', M, mallet(1046.5, 1.6, [[1, 1, 4], [3.98, 0.2, 11], [2, 0.12, 7]], 0.01));
out('i:kick', R, norm(thump(135, 46, 0.35, 11, 0.3), 0.8)); out('i:tom', R, norm(thump(210, 92, 0.5, 9, 0.2), 0.7)); out('i:snare', R, norm(mix(0.25, [noiseHit(0.22, 2600, 0.5, 20, 21), 0, 2.4], [thump(260, 180, 0.1, 34), 0, 0.6]), 0.5));
out('i:brush', R, norm(noiseHit(0.2, 4800, 0.5, 20, 22, 60), 0.3)); out('i:shaker', R, norm(noiseHit(0.09, 7200, 0.9, 48, 23, 90), 0.3)); out('i:rim', R, norm(wood(1700, 9), 0.4)); out('i:crash', R, norm(noiseHit(1.8, 6000, 0.35, 2.4, 24, 500), 0.4));
out('cave', M, ...cave()); out('crickets', M, ...crickets()); out('machine', M, ...machine());
out('end', R, new Float32Array(1));
