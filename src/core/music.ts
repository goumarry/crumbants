// ─────────────────────────────────────────────────────────────
// L'orchestre du pique-nique : jamais deux fois le même morceau.
// À chaque air, on tire une grille d'accords, un tempo, un motif de
// deux mesures et des solistes ; le motif revient varié (A A' B A').
// Entre deux airs, la nature reste seule un moment. L'ambiance change
// à la mesure suivante : prairie, galeries, alerte, Arachna, final.
// ─────────────────────────────────────────────────────────────
export type Mood = 'title' | 'meadow' | 'cave' | 'danger' | 'boss' | 'ending';
export type Note = (inst: string, midi: number, when: number, vel: number, pan?: number, dur?: number) => void;

type Chord = [number, number[]]; // fondamentale (demi-tons), notes de l'accord
const maj6 = [0, 4, 7, 9], min6 = [0, 3, 7, 9], dom = [0, 4, 7, 10], maj7 = [0, 4, 7, 11], min7 = [0, 3, 7, 10], dim = [0, 3, 6, 9], min = [0, 3, 7, 12];
const c = (r: number, q: number[]): Chord => [r, q];
// grilles de 8 mesures : swing manouche, valse, ballade ; en majeur (0 = tonique)
const SWING: Chord[][] = [
  [c(0, maj6), c(0, maj6), c(2, dom), c(2, dom), c(7, dom), c(7, dom), c(0, maj6), c(7, dom)],
  [c(0, maj6), c(9, dom), c(2, min7), c(7, dom), c(0, maj6), c(9, dom), c(2, min7), c(7, dom)],
  [c(0, maj7), c(4, dom), c(9, min6), c(9, min6), c(2, dom), c(2, dom), c(7, dom), c(7, dom)],
  [c(5, maj6), c(6, dim), c(0, maj6), c(9, dom), c(2, min7), c(7, dom), c(0, maj6), c(0, maj6)],
];
const WALTZ: Chord[][] = [
  [c(9, min6), c(9, min6), c(2, min6), c(2, min6), c(4, dom), c(4, dom), c(9, min6), c(4, dom)],
  [c(0, maj6), c(0, maj6), c(7, dom), c(7, dom), c(2, min7), c(7, dom), c(0, maj6), c(0, maj6)],
  [c(9, min6), c(7, dom), c(0, maj6), c(5, maj6), c(2, min6), c(4, dom), c(9, min6), c(9, min6)],
];
const CAVE: Chord[][] = [[c(0, maj7), c(0, maj7), c(5, maj7), c(5, maj7), c(9, min7), c(9, min7), c(5, maj7), c(7, dom)], [c(9, min7), c(9, min7), c(5, maj7), c(5, maj7), c(2, min7), c(2, min7), c(4, min7), c(7, dom)]];
const DANGER: Chord[][] = [[c(9, min), c(9, min), c(10, maj6), c(9, min), c(5, maj6), c(4, dom), c(9, min), c(4, dom)], [c(9, min), c(2, min6), c(9, min), c(4, dom), c(9, min), c(2, min6), c(10, dim), c(4, dom)]];
const BOSS: Chord[][] = [[c(9, min), c(9, min), c(10, maj6), c(10, maj6), c(5, maj6), c(7, dom), c(4, dom), c(4, dom)], [c(2, min6), c(9, min), c(4, dom), c(9, min), c(5, maj6), c(0, maj6), c(11, dim), c(4, dom)]];
const SCALE = [0, 2, 4, 5, 7, 9, 11];

interface Hit { s: number; d: number; len: number; v: number } // demi-temps, degré relatif, durée, force
interface Song { mood: Mood; bpm: number; beats: number; key: number; A: Chord[]; B: Chord[]; m1: Hit[]; m2: Hit[]; lead: string; second: string; comp: number; swing: number; form: string }
const R = Math.random, pick = <X>(l: X[]) => l[Math.floor(R() * l.length)];

// un motif : quelques notes groupées, une cellule rythmique qu'on reconnaît
function motif(beats: number, dense: number): Hit[] {
  const n = beats * 4, l: Hit[] = []; let d = pick([0, 2, 4]), s = R() < 0.35 ? 1 : 0, dir = R() < 0.5 ? 1 : -1;
  while (s < n - 1) {
    const len = R() < dense ? 1 : R() < 0.7 ? 2 : 3;
    if (R() < 0.84) l.push({ s, d, len, v: s % 2 ? 0.75 : 1 });
    s += len; if (R() < 0.25) dir = -dir; if (d > 8) dir = -1; if (d < -2) dir = 1;
    d += dir * (R() < 0.72 ? 1 : R() < 0.7 ? 2 : 3);
    if (R() < 0.12) s += 1;
  }
  return l;
}

export class Band {
  mood: Mood = 'title'; busy = 0;                 // busy : activité de l'usine (ajoute des percussions)
  private song: Song | null = null; private bar = 0; private at = 0; private restT = 0; private lastLead = ''; private n = 0;
  constructor(private readonly note: Note) {}
  get playing() { return !!this.song; }
  // à appeler souvent : écrit les mesures un peu à l'avance
  update(now: number, ahead = 0.35) {
    const loud = this.mood === 'danger' || this.mood === 'boss' || this.mood === 'ending';
    if (this.song && this.song.mood !== this.mood && (loud || this.song.mood === 'danger' || this.song.mood === 'boss')) { this.song = null; this.restT = loud ? now : now + 2.5; }
    if (!this.song) { if (now < this.restT) return; this.song = this.compose(this.mood); this.bar = 0; this.at = Math.max(now + 0.06, this.at); }
    if (this.at < now - 0.2) this.at = now + 0.06; // onglet endormi : on reprend au présent
    while (this.song && this.at < now + ahead) {
      const S: Song = this.song, len = (60 / S.bpm) * S.beats, total = S.form.length * 8;
      this.play(S, this.bar, this.at, this.bar === total - 1 && S.mood !== 'boss' && S.mood !== 'danger');
      this.at += len; this.bar++;
      if (this.bar >= total) { this.song = null; this.restT = S.mood === 'meadow' ? this.at + 14 + 26 * R() : S.mood === 'cave' ? this.at + 8 + 14 * R() : S.mood === 'title' ? this.at + 3 : 0; }
    }
  }
  private compose(mood: Mood): Song {
    this.n++;
    const key = pick([-5, -3, -2, 0, 2, 3, 5]), waltz = mood === 'title' ? this.n % 2 === 1 : mood === 'ending' || R() < 0.38;
    let lead = pick(['clar', 'guitarHi', 'accord', 'marimba'].filter(i => i !== this.lastLead)); this.lastLead = lead;
    const second = pick(['celesta', 'pizz', 'marimba', 'accord'].filter(i => i !== lead));
    switch (mood) {
      case 'cave': return { mood, bpm: 66 + 14 * R(), beats: 4, key, A: pick(CAVE), B: pick(CAVE), m1: motif(4, 0.15), m2: motif(4, 0.1), lead: 'kalimba', second: 'celesta', comp: 3, swing: 0.5, form: 'ABA' };
      case 'danger': return { mood, bpm: 132 + 12 * R(), beats: 4, key, A: DANGER[0], B: DANGER[1], m1: motif(4, 0.5), m2: motif(4, 0.6), lead: 'pizz', second: 'clar', comp: 4, swing: 0.5, form: 'ABAB' };
      case 'boss': lead = 'accord'; return { mood, bpm: 158, beats: 4, key: -2, A: BOSS[0], B: BOSS[1], m1: motif(4, 0.7), m2: motif(4, 0.75), lead, second: 'clar', comp: 5, swing: 0.5, form: 'AABAB' };
      default: {
        const g = waltz ? WALTZ : SWING, bpm = mood === 'title' ? (waltz ? 138 : 104) : mood === 'ending' ? 168 : waltz ? 132 + 34 * R() : 96 + 52 * R();
        return { mood, bpm, beats: waltz ? 3 : 4, key, A: pick(g), B: pick(g), m1: motif(waltz ? 3 : 4, 0.35), m2: motif(waltz ? 3 : 4, 0.45), lead: mood === 'ending' ? 'accord' : lead, second, comp: waltz ? 1 : bpm > 118 ? 0 : 2, swing: waltz ? 0.52 : 0.62, form: pick(['AABA', 'ABA', 'AABAB']) };
      }
    }
  }
  private play(S: Song, bar: number, t0: number, last: boolean) {
    const part = Math.floor(bar / 8), b = bar % 8, isB = S.form[part] === 'B', [root, q] = (isB ? S.B : S.A)[b], beat = 60 / S.bpm, N = this.note, key = S.key;
    const T = (h: number) => t0 + beat * (Math.floor(h / 2) + (h % 2 ? S.swing : 0)) + (R() - 0.5) * 0.012; // demi-temps → instant (swing, légère humanité)
    const r = root > 7 ? root - 12 : root, bass = 43 + key + r, voic = q.map(i => { let m = 55 + key + root + i; while (m > 67) m -= 12; return m; }).sort((x, y) => x - y);
    const strum = (h: number, v: number, inst = 'chop') => voic.forEach((m, i) => N(inst, m, T(h) + i * 0.007, v * (0.8 + 0.2 * R()), -0.35));
    if (last) { voic.forEach((m, i) => N('guitar', m, t0 + i * 0.04, 0.4, -0.3)); N('bass', bass, t0, 0.8); N('celesta', 84 + key, t0 + beat, 0.25, 0.4); N('celesta', 91 + key, t0 + beat * 1.5, 0.2, 0.4); return; }
    // accompagnement
    const full = part > 0 || b >= 4, fill = b === 7;
    if (S.comp === 0) { for (const h of [0, 4]) strum(h, 0.2, 'chop'); for (const h of [2, 6]) strum(h, 0.42); if (R() < 0.3) strum(7, 0.2); N('bass', bass, T(0), 0.85); N('bass', bass + (q[2] === 6 ? 6 : 7) - (bass > 45 ? 12 : 0), T(4), 0.75); if (full) for (const h of [2, 6]) N('brush', 60, T(h), 0.5, 0.2); }
    else if (S.comp === 1) { N('bass', b % 2 ? bass + 7 - (bass > 45 ? 12 : 0) : bass, T(0), 0.85); strum(2, 0.33); strum(4, 0.28); if (full) { N('brush', 60, T(2), 0.35, 0.2); N('brush', 60, T(4), 0.3, 0.2); } }
    else if (S.comp === 2) { [0, 3, 4, 6].forEach((h, i) => N('guitar', voic[(i * 2 + b) % voic.length] + (i === 3 ? 12 : 0), T(h), 0.33, -0.35)); N('bass', bass, T(0), 0.8); if (b % 2) N('bass', bass + 7 - 12 * +(bass > 45), T(5), 0.6); if (full) { N('rim', 60, T(4), 0.3, 0.25); for (const h of [1, 3, 5, 7]) N('shaker', 60, T(h), 0.22, 0.3); } }
    else if (S.comp === 3) { if (b % 2 === 0) { N('bass', bass, T(0), 0.5); voic.forEach((m, i) => N('kalimba', m + (i % 2 ? 12 : 0), T(i * 2 + (i > 1 ? 1 : 0)), 0.22, (i - 1.5) * 0.4)); } }
    else {
      const bs = S.comp === 5; // course : basse obstinée, percussions, cordes piquées
      for (let h = 0; h < 8; h++) { N('bass', bass + (h === 3 || h === 6 ? 12 : 0), T(h), h % 2 ? 0.5 : 0.8); if (h % 2 || bs) N('pizz', voic[h % voic.length], T(h), 0.32, -0.4); }
      N('kick', 60, T(0), 0.8); N('kick', 60, T(bs ? 4 : 5), 0.7); if (bs) { N('kick', 60, T(2), 0.45); N('snare', 60, T(2), 0.55); N('snare', 60, T(6), 0.6); } N('tom', 60 + (b % 2 ? -3 : 0), T(6), 0.6, 0.3); N('tom', 55, T(7), 0.6, -0.3);
      if (fill) for (let k = 0; k < 4; k++) N('snare', 60, T(6) + (beat / 4) * k, 0.35 + 0.12 * k); if (b === 0 && bs) N('crash', 60, T(0), 0.5, 0.3);
    }
    if (this.busy > 0.15 && S.mood === 'meadow') for (const h of [1, 5]) N('rim', h === 1 ? 60 : 64, T(h), 0.2 * this.busy, 0.5);
    // mélodie : motif, réponse transposée ou variée ; le deuxième soliste prend le pont
    const inst = isB ? S.second : S.lead, base = { clar: 67, accord: 67, guitarHi: 69, marimba: 72, celesta: 84, pizz: 67, kalimba: 74 }[inst] ?? 70, m = b % 4 < 2 ? S.m1 : S.m2, half = b % 2, HB = S.beats * 2;
    if (S.mood === 'cave' ? R() < 0.25 : part === 0 && b < 2 && S.mood === 'meadow') return; // quelques mesures d'introduction
    const pitch = (d: number, strong: boolean) => {
      const o = Math.floor(d / 7), sc = SCALE[((d % 7) + 7) % 7]; let p = sc + 12 * o;
      if (strong) { let best = p, bd = 99; for (let k = -1; k < 3; k++) for (const i of q) { const x = ((root + i) % 12) + 12 * k; if (Math.abs(x - p) < bd) { bd = Math.abs(x - p); best = x; } } p = best; } // les temps forts tombent sur l'accord
      return base + key + p - (key > 2 ? 12 : 0);
    };
    const var2 = b >= 4 && !isB, vol = { clar: 0.3, accord: 0.24, guitarHi: 0.5, marimba: 0.48, celesta: 0.24, pizz: 0.5, kalimba: 0.42 }[inst] ?? 0.4;
    for (const x of m) {
      if (Math.floor(x.s / HB) !== half) continue;
      const h = x.s % HB; if (var2 && R() < 0.18) continue;
      const d = x.d + (var2 && R() < 0.3 ? pick([-1, 1, 2]) : 0), p = pitch(d, h % 2 === 0), t = T(h);
      if (!isB && inst !== 'accord' && R() < 0.1) N(inst, p - 1, t - 0.055, vol * 0.5, 0.2, 0.06); // appoggiature
      N(inst, p, t, vol * x.v * (0.85 + 0.25 * R()), 0.2, x.len * beat * 0.5 * 0.92);
      if (S.mood === 'boss' || S.mood === 'ending') N('clar', p - (R() < 0.7 ? 3 : 4), t, 0.13, -0.2, x.len * beat * 0.45);
    }
  }
}
