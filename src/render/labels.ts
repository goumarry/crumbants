// Étiquettes imprimées de la bouteille et du pot : dessinées au vol, dans la langue du jeu.
import * as THREE from 'three';
import { T, onLang } from '../core/lang';
import { surf } from './gfx';

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
const paper: Draw = (g, w, h) => {
  g.fillStyle = '#f4e8cc'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${i % 2 ? '120,84,40' : '255,250,235'},${0.03 + 0.05 * ((i * 7) % 10) / 10})`; const x = (i * 97.3) % w, y = (i * 53.7) % h; g.fillRect(x, y, 8 + (i % 23), 1 + (i % 3)); }
};
const fit = (g: CanvasRenderingContext2D, s: string, x: number, y: number, max: number, size: number, font: string, weight = 700) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${weight} ${size}px ${font}, sans-serif`; const m = g.measureText(s).width; if (m > max) g.font = `${weight} ${(size * max) / m}px ${font}, sans-serif`; g.fillText(s, x, y); };
const leaf = (g: CanvasRenderingContext2D, x: number, y: number, a: number, l: number, c: string) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -l * 0.42, l, 0); g.quadraticCurveTo(l * 0.45, l * 0.42, 0, 0); g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(l * 0.1, 0); g.lineTo(l * 0.85, 0); g.stroke(); g.restore(); };
const ball = (g: CanvasRenderingContext2D, x: number, y: number, r: number, a: string, b: string) => { const q = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; };
const frame = (g: CanvasRenderingContext2D, w: number, h: number, c: string) => { g.strokeStyle = c; g.lineWidth = 9; g.strokeRect(26, 26, w - 52, h - 52); g.lineWidth = 3; g.strokeRect(42, 42, w - 84, h - 84); g.fillStyle = c; for (const x of [42, w - 42]) for (const y of [42, h - 42]) { g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); } };

const CIDER: Draw = (g, w, h) => {
  paper(g, w, h); frame(g, w, h, '#2f6b3a');
  // branche de pommier
  g.strokeStyle = '#6a4527'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * 0.24, h * 0.2); g.quadraticCurveTo(w * 0.5, h * 0.05, w * 0.76, h * 0.19); g.stroke();
  for (const [x, y, a, l] of [[0.3, 0.16, -2.4, 74], [0.36, 0.13, 0.9, 66], [0.62, 0.115, -0.7, 78], [0.7, 0.16, 0.8, 70], [0.52, 0.1, -1.4, 60]]) leaf(g, w * x, h * y, a, l, '#4e8d32');
  for (const [x, y, r] of [[0.43, 0.25, 62], [0.58, 0.245, 68]]) { ball(g, w * x, h * y, r, '#ff9a6a', '#b81f24'); g.beginPath(); g.ellipse(w * x - r * 0.33, h * y, r * 0.72, r * 0.9, 0.12, 0, 7); g.ellipse(w * x + r * 0.33, h * y, r * 0.72, r * 0.9, -0.12, 0, 7); g.fill(); g.strokeStyle = '#5a3a20'; g.lineWidth = 7; g.beginPath(); g.moveTo(w * x, h * y - r * 0.7); g.quadraticCurveTo(w * x + 4, h * y - r * 1.1, w * x + 14, h * y - r * 1.35); g.stroke(); }
  g.fillStyle = '#23502c'; fit(g, T('Cidre doux'), w / 2, h * 0.52, w * 0.84, 168, 'Pacifico', 400);
  g.fillStyle = '#2f6b3a'; g.beginPath(); g.moveTo(w * 0.1, h * 0.65); g.lineTo(w * 0.9, h * 0.65); g.lineTo(w * 0.87, h * 0.705); g.lineTo(w * 0.9, h * 0.76); g.lineTo(w * 0.1, h * 0.76); g.lineTo(w * 0.13, h * 0.705); g.fill();
  g.fillStyle = '#fdf3d8'; fit(g, T('Cuvée de la Reine'), w / 2, h * 0.708, w * 0.68, 60, 'Fredoka');
  g.fillStyle = '#7a5a2a'; fit(g, '★  1899  ★', w / 2, h * 0.85, w * 0.6, 58, 'Fredoka');
};
const JAM: Draw = (g, w, h) => {
  paper(g, w, h); frame(g, w, h, '#b92536');
  for (const [x, s] of [[0.13, 1], [0.87, 0.9]]) {
    const cx = w * x, cy = h * 0.55, r = 70 * s; ball(g, cx, cy, r * 1.3, '#ff6a5a', '#a5101f'); g.beginPath(); g.moveTo(cx, cy + r * 1.35); g.bezierCurveTo(cx - r * 1.7, cy + r * 0.1, cx - r * 0.9, cy - r * 1.05, cx, cy - r * 0.7); g.bezierCurveTo(cx + r * 0.9, cy - r * 1.05, cx + r * 1.7, cy + r * 0.1, cx, cy + r * 1.35); g.fill();
    g.fillStyle = '#ffd98a'; for (let i = 0; i < 16; i++) { const v = -0.35 + (i % 4) * 0.36, u = (((i / 4) | 0) - 1.5 + (i % 2) * 0.5) * 0.42 * (1.1 - v * 0.5); g.beginPath(); g.ellipse(cx + u * r, cy + v * r, 4.5, 7, 0, 0, 7); g.fill(); }
    for (let i = 0; i < 6; i++) leaf(g, cx, cy - r * 0.72, i * 1.05 + 0.3, 44 * s, '#3f8a34');
  }
  g.fillStyle = '#9b1626'; fit(g, T('Confiture'), w / 2, h * 0.4, w * 0.52, 150, 'Pacifico', 400);
  g.fillStyle = '#6a4527'; fit(g, T('de fraises des bois'), w / 2, h * 0.72, w * 0.5, 66, 'Fredoka');
};
// étiquettes : rayon, bas, haut, ouverture (rad), centre (rad)
const LABELS: Record<string, { r: number; y0: number; y1: number; arc: number; mid: number; w: number; h: number; draw: Draw }> = {
  bottle: { r: 17.86, y0: 25.8, y1: 62.2, arc: 2.6, mid: 0.35, w: 1024, h: 806, draw: CIDER },
  jar: { r: 15.66, y0: 7, y1: 21, arc: 2.7, mid: 0.9, w: 1280, h: 432, draw: JAM },
};
export function addLabel(scene: THREE.Scene, name: string, matrix: THREE.Matrix4) {
  const L = LABELS[name]; if (!L) return;
  const c = document.createElement('canvas'); c.width = L.w; c.height = L.h; const g = c.getContext('2d')!, t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const draw = () => { L.draw(g, L.w, L.h); t.needsUpdate = true; }; draw(); onLang(draw); void document.fonts?.ready.then(draw);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(L.r, L.r, L.y1 - L.y0, 64, 1, true, L.mid - L.arc / 2, L.arc), surf({ cut: true,
    offset: -3, uniforms: { tMap: { value: t } }, decl: 'VARY vec2 vUv2;', vert: 'vUv2 = uv;', fdecl: 'uniform sampler2D tMap;',
    frag: 's.col = texture(tMap, vUv2).rgb * (.95 + .08 * vn(W * 9.)); s.rough = .7; s.spec = .4; ink = .4;',
  }));
  m.applyMatrix4(new THREE.Matrix4().multiplyMatrices(matrix, new THREE.Matrix4().makeTranslation(0, (L.y0 + L.y1) / 2, 0))); scene.add(m);
}
