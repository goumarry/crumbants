// Tous les sons du jeu sont calculés au démarrage, hors du fil principal : aucun fichier audio à télécharger.
import { mulberry } from './math';
const R = 44100, M = 22050, { sin, exp, floor, min, max, sign, PI } = Math;
export interface Sound { name: string; rate: number; ch: Float32Array<ArrayBuffer>[] }

function crunch(seed: number) {
  const r = mulberry(seed * 77 + 5), s = new Float32Array(floor(R * 0.11)); let a = 0, b = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / R; let x = r() * 2 - 1; if (r() < 0.02) x *= 4;
    a += (x - a) * 0.35; b += (a - b) * 0.5; s[i] = (a - b * 0.6) * exp(-t * 38) * (1 - exp(-t * 900)) * 0.9;
  }
  return s;
}
function notes(f: number[], step: number, tail: number, vol: number, square = false) {
  const s = new Float32Array(floor(R * (step * f.length + tail)));
  f.forEach((hz, k) => {
    for (let i = floor(R * step * k), i0 = i; i < s.length; i++) {
      const t = (i - i0) / R, p = 2 * PI * hz * t, w = square ? sign(sin(p)) * 0.35 + sin(p) * 0.5 : sin(p) + 0.3 * sin(p * 2.01);
      s[i] += w * exp(-t * 7) * (1 - exp(-t * 400)) * vol * 0.6;
    }
  });
  return s;
}
function sweep(f0: number, f1: number, dur: number, vol: number) {
  const s = new Float32Array(floor(R * dur)); let p = 0;
  for (let i = 0; i < s.length; i++) { const t = i / s.length; p += (2 * PI * (f0 + (f1 - f0) * t)) / R; s[i] = sin(p) * (1 - t) * vol; }
  return s;
}
function rumble() {
  const r = mulberry(9), s = new Float32Array(floor(R * 1.2)); let a = 0, b = 0;
  for (let i = 0; i < s.length; i++) { const t = i / R; a += (r() * 2 - 1 - a) * 0.02; b += (a - b) * 0.05; s[i] = b * 9 * exp(-t * 2.5) * (1 - exp(-t * 30)); }
  return s;
}
// boucle douce : 4 accords × 2 mesures à 84 bpm (nappes, marimba en arpèges, balai)
function music() {
  const beat = 60 / 84, bars = 8, n = floor(M * beat * 4 * bars), L = new Float32Array(n), Rr = new Float32Array(n), rnd = mulberry(5), midi = (k: number) => 440 * 2 ** ((k - 69) / 12);
  const chords = [[48, 55, 59, 64], [45, 52, 55, 60], [41, 48, 52, 57], [43, 50, 52, 59]], scale = [60, 62, 64, 67, 69, 72, 74, 76, 79];
  for (let b = 0; b < bars; b++) {
    const s0 = floor(M * beat * 4 * b), len = beat * 4;
    for (const note of chords[(b >> 1) % 4]) {
      const f = midi(note), ph = rnd(), l = note % 2 ? 0.9 : 1.1;
      for (let i = s0, e = min(n, s0 + floor(M * (len + 0.5))); i < e; i++) {
        const t = (i - s0) / M, a = (sin(2 * PI * (f * t + ph)) * 0.6 + sin(2 * PI * (f * 2.003 * t + ph)) * 0.15) * min(1, t / 0.6) * min(1, max(0, (len + 0.5 - t) / 0.6)) * 0.035;
        L[i] += a * l; Rr[i] += a * (2 - l);
      }
    }
  }
  for (let k = 0; k < bars * 8; k++) {
    if (rnd() < 0.28) continue;
    const ch = chords[(k >> 4) % 4], f = midi(rnd() < 0.6 ? ch[floor(rnd() * 4)] + 12 : scale[floor(rnd() * 9)]), s0 = floor((M * beat * k) / 2), pan = rnd();
    for (let i = s0, e = min(n, s0 + M); i < e; i++) { const t = (i - s0) / M, a = (sin(2 * PI * f * t) + 0.25 * sin(8 * PI * f * t) * exp(-t * 20)) * exp(-t * 6) * (1 - exp(-t * 300)) * 0.09; L[i] += a * (1.2 - pan * 0.4); Rr[i] += a * (0.8 + pan * 0.4); }
  }
  for (let k = 1; k < bars * 4; k += 2) for (let i = floor(M * beat * k), s0 = i, e = min(n, s0 + M / 6); i < e; i++) { const a = (rnd() * 2 - 1) * exp((-(i - s0) / M) * 35) * 0.025; L[i] += a; Rr[i] += a; }
  return [L, Rr];
}
function wind() {
  const n = M * 12, L = new Float32Array(n), Rr = new Float32Array(n), r = mulberry(2); let a = 0, b = 0, c = 0, d = 0;
  for (let i = 0; i < n; i++) {
    const t = i / M, g = 6 * (0.3 + 0.7 * (0.5 + 0.5 * sin((2 * PI * t) / 12) * sin((2 * PI * t) / 4 + 1)));
    a += (r() * 2 - 1 - a) * 0.02; b += (a - b) * 0.05; c += (r() * 2 - 1 - c) * 0.02; d += (c - d) * 0.05; L[i] = b * g; Rr[i] = d * g;
  }
  const f = M / 2; for (let i = 0; i < f; i++) { const k = i / f; for (const s of [L, Rr]) s[n - f + i] = s[n - f + i] * (1 - k) + s[i] * k; } // boucle sans clic
  return [L, Rr];
}
function bird(kind: number) {
  const r = mulberry(kind * 13 + 1), k = 3 + floor(r() * 5), s = new Float32Array(floor(M * (0.12 * k + 0.3))); let p = 0;
  for (let q = 0; q < k; q++) {
    const s0 = floor(M * 0.12 * q), f0 = 2600 + r() * 1500, f1 = f0 + (r() - 0.3) * 1800, len = M * 0.09;
    for (let i = s0; i < s0 + len && i < s.length; i++) { const t = (i - s0) / len; p += (2 * PI * (f0 + (f1 - f0) * t)) / M; s[i] = sin(p) * sin(PI * t) * 0.45; }
  }
  return s;
}
const out = (name: string, rate: number, ...ch: Float32Array<ArrayBuffer>[]) => (postMessage as (m: Sound, t: Transferable[]) => void)({ name, rate, ch }, ch.map(c => c.buffer));
for (let i = 0; i < 4; i++) out('crunch', R, crunch(i));
out('coin', R, notes([1318.5, 1975.5], 0.07, 0.35, 0.5));
out('jump', R, sweep(320, 640, 0.09, 0.25));
out('full', R, notes([220, 196], 0.12, 0.25, 0.4, true));
out('buy', R, notes([784, 988, 1175, 1568], 0.06, 0.3, 0.45));
out('find', R, notes([1568, 2093, 2637, 3136], 0.05, 0.5, 0.35));
out('fanfare', R, notes([523.3, 659.3, 784, 1046.5, 784, 1046.5], 0.13, 0.9, 0.45, true));
out('rumble', R, rumble());
out('error', R, notes([180], 0.15, 0.1, 0.35, true));
out('pickup', R, sweep(500, 1400, 0.18, 0.35));
for (let i = 0; i < 3; i++) out('bird', M, bird(i));
out('music', M, ...music());
out('wind', M, ...wind());
