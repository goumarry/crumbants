// ─────────────────────────────────────────────────────────────
// Lecture des sons (WebAudio). Rien ne joue avant le premier geste :
// les navigateurs l'exigent. Le son se coupe quand l'onglet est caché.
// Les bruits du monde sont placés à gauche ou à droite, s'éloignent, et
// résonnent dans les galeries.
// ─────────────────────────────────────────────────────────────
import { clamp, type V3 } from './math';
import { Band, type Mood } from './music';
import { settings } from './settings';
import type { Sound } from './synth.worker';

export type SoundName = 'crunch' | 'munch' | 'step' | 'coin' | 'jump' | 'hover' | 'click' | 'loose' | 'full' | 'buy' | 'find' | 'fanfare' | 'rumble' | 'error' | 'pickup' | 'build' | 'smash' | 'squish' | 'cannon' | 'hit' | 'ouch' | 'spider' | 'spiderdead' | 'web' | 'roar' | 'slam' | 'charge' | 'horn' | 'wings' | 'heart' | 'bird';
const bank = new Map<string, Sound[]>(), buffers = new Map<Sound, AudioBuffer>(), lastPick = new Map<string, number>(), lastAt = new Map<string, number>();
let ctx: AudioContext | null = null, master: GainNode, music: GainNode, fx: GainNode, room: GainNode, songWet: GainNode;
let muted = false, platformMute = false, under = 0, birdT = 3, hidden = false, duck = 0, ready = false, voices = 0;
const ears = { x: 0, y: 0, z: 0, rx: 1, rz: 0 }, amb: Record<string, { g: GainNode; v: number }> = {};
// note de référence de chaque instrument
const REF: Record<string, number> = { guitar: 55, guitarHi: 69, chop: 55, bass: 36, pizz: 64, clar: 62, accord: 62, marimba: 60, kalimba: 67, celesta: 84 };

const band = new Band((inst, midi, when, vel, pan = 0, dur) => {
  const s = bank.get('i:' + inst)?.[0];
  if (!ctx || !s) return;
  const src = ctx.createBufferSource(), g = ctx.createGain(), t = Math.max(when, ctx.currentTime);
  src.buffer = bufferOf(s); src.playbackRate.value = 2 ** ((midi - (REF[inst] ?? 60)) / 12);
  g.gain.setValueAtTime(vel, t); src.start(t);
  if (dur) { g.gain.setValueAtTime(vel, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.07); src.stop(t + dur + 0.1); }
  if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; src.connect(g).connect(p).connect(music); } else src.connect(g).connect(music);
});

export function initAudio() {
  const w = new Worker(new URL('./synth.worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e: MessageEvent<Sound>) => { const s = e.data; if (s.name === 'end') { w.terminate(); ready = true; } else bank.set(s.name, [...(bank.get(s.name) ?? []), s]); startLoops(); };
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (!ctx) return; if (hidden) void ctx.suspend(); else void ctx.resume(); });
}
// à appeler dans un geste de la joueuse ou du joueur
export function unlockAudio() {
  if (!ctx) {
    try { ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 6; lim.connect(ctx.destination);
    const G = (to: AudioNode, v = 0) => { const g = ctx!.createGain(); g.gain.value = v; g.connect(to); return g; };
    master = G(lim); music = G(master); fx = G(master, 1);
    // réverbération : une seule, courte et boisée ; ouverte à fond sous terre
    const n = Math.floor(ctx.sampleRate * 1.1), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l += ((Math.random() * 2 - 1) - l) * (0.6 - 0.45 * (i / n)); d[i] = l * (1 - i / n) ** 3.2; } }
    const cv = ctx.createConvolver(); cv.buffer = ir; cv.connect(master); room = G(cv, 0.05); fx.connect(room); songWet = G(cv, 0.16); music.connect(songWet);
    for (const k of ['cave', 'crickets', 'machine']) amb[k] = { g: G(master), v: 0 };
    startLoops(); applyVolumes();
  }
  if (ctx.state === 'suspended' && !hidden) void ctx.resume();
}
const bufferOf = (s: Sound) => {
  let b = buffers.get(s);
  if (!b) { b = ctx!.createBuffer(s.ch.length, s.ch[0].length, s.rate); s.ch.forEach((c, i) => b!.copyToChannel(c, i)); buffers.set(s, b); }
  return b;
};
const loops = new Set<string>();
function startLoops() {
  if (!ctx) return;
  for (const n in amb) {
    const s = bank.get(n)?.[0];
    if (!s || loops.has(n)) continue;
    loops.add(n); const src = ctx.createBufferSource(); src.buffer = bufferOf(s); src.loop = true; src.connect(amb[n].g); src.start();
  }
}
export function applyVolumes() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(muted || platformMute ? 0 : settings.master, t, 0.03);
  music.gain.setTargetAtTime(settings.music * 0.8 * (1 - 0.6 * duck), t, 0.12);
}
const canPlay = () => !!ctx && ctx.state === 'running' && !muted && !platformMute && settings.effects > 0;
function shoot(name: string, gain: number, pitch: number, pan: number, cut = 0) {
  const l = bank.get(name);
  if (!l || voices > 28) return;
  // jamais deux fois de suite la même variante
  let i = Math.floor(Math.random() * l.length); if (l.length > 1 && i === lastPick.get(name)) i = (i + 1) % l.length; lastPick.set(name, i);
  const s = ctx!.createBufferSource(), g = ctx!.createGain(); let end: AudioNode = g;
  s.buffer = bufferOf(l[i]); s.playbackRate.value = clamp(pitch * (0.95 + 0.1 * Math.random()), 0.1, 4); g.gain.value = gain * settings.effects; s.connect(g);
  if (cut) { const f = ctx!.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; end.connect(f); end = f; }
  if (Math.abs(pan) > 0.05) { const p = ctx!.createStereoPanner(); p.pan.value = pan; end.connect(p); end = p; }
  end.connect(fx); voices++; s.onended = () => { voices--; }; s.start();
}
export function play(name: SoundName, db = 0, pitch = 1) {
  if (!canPlay()) return;
  if (name === 'fanfare') { fanfare(); return; }
  shoot(name, 10 ** (db / 20), pitch, 0);
}
// bruit venu d'un point du monde : de plus en plus faible et sourd avec la distance
export function playAt(name: SoundName, p: V3, db = 0, pitch = 1, range = 40, gap = 0) {
  if (!canPlay()) return;
  const dx = p.x - ears.x, dy = p.y - ears.y, dz = p.z - ears.z, d = Math.hypot(dx, dy, dz), t = ctx!.currentTime;
  if (d > range || (gap && t - (lastAt.get(name) ?? -9) < gap)) return;
  lastAt.set(name, t);
  const k = 1 / (1 + (d / 9) ** 2) * (1 - d / range);
  if (k > 0.004) shoot(name, 10 ** (db / 20) * Math.min(1, k * 1.25), pitch, clamp((dx * ears.rx + dz * ears.rz) / (d + 6), -0.85, 0.85), d > 14 ? 9000 - 7000 * Math.min(1, d / range) : 0);
}
// petite fanfare jouée par l'orchestre ; la musique s'efface un instant
function fanfare() {
  const t = ctx!.currentTime + 0.02, n = (i: string, m: number, d: number, v: number, l = 0.3, p = 0) => { const s = bank.get('i:' + i)?.[0]; if (!s) return; const b = ctx!.createBufferSource(), g = ctx!.createGain(), o = ctx!.createStereoPanner(); b.buffer = bufferOf(s); b.playbackRate.value = 2 ** ((m - (REF[i] ?? 60)) / 12); o.pan.value = p; g.gain.setValueAtTime(v * settings.effects, t + d); g.gain.linearRampToValueAtTime(0, t + d + l + 0.25); b.connect(g).connect(o).connect(fx); b.start(t + d); b.stop(t + d + l + 0.3); };
  duck = 1; applyVolumes();
  [[67, 0], [67, 0.13], [67, 0.26], [72, 0.4], [76, 0.62], [74, 0.78], [79, 0.94]].forEach(([m, d], i) => { const l = i === 6 ? 1 : 0.12; n('accord', m, d, 0.34, l, -0.2); n('clar', m - (i === 6 ? 7 : 5), d, 0.22, l, 0.25); n('celesta', m + 12, d, 0.2, l, 0.3); });
  for (const [m, d] of [[48, 0], [48, 0.4], [55, 0.62], [48, 0.94]]) n('bass', m, d, 0.6, 0.4);
  for (const d of [0, 0.4, 0.94]) n('kick', 60, d, 0.5); n('crash', 60, 0.94, 0.4, 1.4);
}
export const isMuted = () => muted;
export function setMuted(on: boolean) { muted = on; applyVolumes(); }
// coupé par le site, ou le temps d'une publicité : deux raisons indépendantes
const quiet = new Set<string>();
export function setPlatformMute(on: boolean, why = 'site') { if (on) quiet.add(why); else quiet.delete(why); platformMute = quiet.size > 0; applyVolumes(); }

export interface Scene { underground: boolean; mood: Mood; busy: number; dusk: number; x: number; y: number; z: number; rx: number; rz: number } // oreilles et leur côté droit
export function updateAudio(dt: number, s: Scene) {
  Object.assign(ears, { x: s.x, y: s.y, z: s.z, rx: s.rx, rz: s.rz });
  under += ((s.underground ? 1 : 0) - under) * Math.min(1, dt * 2);
  if (duck > 0) { duck = Math.max(0, duck - dt * 0.45); applyVolumes(); }
  if (!ctx || ctx.state !== 'running') return;
  const want: Record<string, number> = { cave: 0.3 * under, crickets: (0.05 + 0.35 * s.dusk) * (1 - under), machine: 0.3 * s.busy * (1 - 0.6 * under) };
  for (const k in amb) { const v = want[k] * settings.effects; if (Math.abs(v - amb[k].v) > 0.004) { amb[k].v = v; amb[k].g.gain.setTargetAtTime(v, ctx.currentTime, 0.4); } }
  room.gain.value = 0.05 + 0.5 * under; songWet.gain.value = 0.14 + 0.3 * under;
  if (ready && settings.music > 0 && !muted) { band.mood = s.mood; band.busy = s.busy; band.update(ctx.currentTime); }
  if ((birdT -= dt) <= 0) { birdT = 2.5 + Math.random() * 9; if (under < 0.5 && s.mood !== 'boss' && canPlay()) { const k = Math.random(); shoot('bird', 0.1 + 0.16 * k, 0.85 + 0.35 * Math.random(), Math.random() * 1.6 - 0.8, 3000 + 6000 * k); } }
}
export const audioDebug = () => ({ ctx, band, bank, voices, master, music });
