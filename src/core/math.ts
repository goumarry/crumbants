// Petites fonctions partagées par la simulation et le rendu.
export interface V3 { x: number; y: number; z: number }
export interface V2 { x: number; y: number }
export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const clone = (p: V3): V3 => ({ x: p.x, y: p.y, z: p.z });
export const PI = Math.PI, TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const wrap = (v: number, a: number, b: number) => {
  const r = b - a;
  return v - r * Math.floor((v - a) / r);
};
export const wrapPi = (a: number) => wrap(a, -PI, PI);
export const lerpAngle = (a: number, b: number, t: number) => a + wrapPi(b - a) * t;
export const dist3 = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const len2 = (x: number, z: number) => Math.sqrt(x * x + z * z);

// Générateur reproductible (décor, sons, tests)
export function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
