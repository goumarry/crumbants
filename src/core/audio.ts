// ─────────────────────────────────────────────────────────────
// Lecture des sons (WebAudio). Rien ne joue avant le premier geste :
// les navigateurs l'exigent. Le son se coupe quand l'onglet est caché.
// ─────────────────────────────────────────────────────────────
import { clamp } from './math';
import { settings } from './settings';
import type { Sound } from './synth.worker';

export type SoundName = 'crunch' | 'coin' | 'jump' | 'full' | 'buy' | 'find' | 'fanfare' | 'rumble' | 'error' | 'pickup' | 'bird';
const bank = new Map<string, Sound[]>(), buffers = new Map<Sound, AudioBuffer>();
let ctx: AudioContext | null = null, master: GainNode, music: GainNode, wind: GainNode;
let muted = false, platformMute = false, under = 0, birdT = 4, hidden = false;
const loops = new Set<string>();

export function initAudio() {
  const w = new Worker(new URL('./synth.worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e: MessageEvent<Sound>) => { const s = e.data; bank.set(s.name, [...(bank.get(s.name) ?? []), s]); if (s.name === 'wind') w.terminate(); startLoops(); };
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (!ctx) return; if (hidden) void ctx.suspend(); else void ctx.resume(); });
}
// à appeler dans un geste de la joueuse ou du joueur
export function unlockAudio() {
  if (!ctx) {
    try { ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 8; lim.connect(ctx.destination);
    master = ctx.createGain(); music = ctx.createGain(); wind = ctx.createGain(); music.gain.value = wind.gain.value = 0;
    master.connect(lim); music.connect(master); wind.connect(master);
    startLoops(); applyVolumes();
  }
  if (ctx.state === 'suspended' && !hidden) void ctx.resume();
}
const bufferOf = (s: Sound) => {
  let b = buffers.get(s);
  if (!b) { b = ctx!.createBuffer(s.ch.length, s.ch[0].length, s.rate); s.ch.forEach((c, i) => b!.copyToChannel(c, i)); buffers.set(s, b); }
  return b;
};
function startLoops() {
  if (!ctx) return;
  for (const [n, g] of [['music', music], ['wind', wind]] as const) {
    const s = bank.get(n)?.[0];
    if (!s || loops.has(n)) continue;
    loops.add(n); const src = ctx.createBufferSource(); src.buffer = bufferOf(s); src.loop = true; src.connect(g); src.start();
  }
}
export function applyVolumes() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(muted || platformMute ? 0 : settings.master, t, 0.03);
  music.gain.setTargetAtTime(settings.music * 0.55, t, 0.1);
  wind.gain.setTargetAtTime(settings.effects * 0.22 * (1 - 0.7 * under), t, 0.1);
}
export function play(name: SoundName, db = 0, pitch = 1) {
  const l = bank.get(name);
  if (!ctx || ctx.state !== 'running' || muted || platformMute || !l || settings.effects <= 0) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = bufferOf(l[Math.floor(Math.random() * l.length)]); s.playbackRate.value = clamp(pitch * (0.94 + 0.12 * Math.random()), 0.1, 4);
  g.gain.value = 10 ** (db / 20) * settings.effects; s.connect(g).connect(master); s.start();
}
export const isMuted = () => muted;
export function setMuted(on: boolean) { muted = on; applyVolumes(); }
export function setPlatformMute(on: boolean) { platformMute = on; applyVolumes(); }
// sous terre, la nature s'étouffe
export function updateAudio(dt: number, underground: boolean) {
  const u = under + ((underground ? 1 : 0) - under) * Math.min(1, dt * 2);
  if (Math.abs(u - under) > 0.002) { under = u; applyVolumes(); }
  if ((birdT -= dt) <= 0) { birdT = 5 + Math.random() * 9; if (under < 0.5) play('bird', -12, 0.9 + 0.25 * Math.random()); }
}
