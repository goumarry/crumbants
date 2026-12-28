import './ui/style.css';
import { T, initKeyboard } from './core/lang';
import { initAudio, setPlatformMute } from './core/audio';
import { crazy, initCrazy } from './core/crazy';
import { loadSettings } from './core/settings';
import { App } from './app';
import { fitUi } from './ui/hud';
import { isTouch } from './ui/touch';

const load = document.getElementById('load')!, bar = load.querySelector('i')!, note = load.querySelector('p')!;
const progress = (f: number) => { bar.style.width = 4 + 96 * f + '%'; };

async function boot() {
  if (isTouch()) document.documentElement.classList.add('touch');
  fitUi(); loadSettings();
  note.textContent = T('Chargement…');
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  if (!document.createElement('canvas').getContext('webgl2')) { note.textContent = T('Ton navigateur ne prend pas en charge la 3D (WebGL 2). Mets-le à jour ou essaie Chrome, Edge ou Firefox.'); bar.parentElement!.remove(); return; }
  const sdk = initCrazy(setPlatformMute).then(() => { crazy.loadingStart(); loadSettings(); note.textContent = T('Chargement…'); document.documentElement.classList.toggle('touch', isTouch()); fitUi(); });
  void initKeyboard(); initAudio();
  await document.fonts.load('700 20px Fredoka').catch(() => {});
  void document.fonts.load('400 20px Pacifico').catch(() => {});
  const app = await App.create(canvas, sdk, progress);
  load.classList.add('done'); setTimeout(() => load.remove(), 600);
  if (import.meta.env.DEV) void import('./dev').then(m => m.dev(app));
}
boot().catch(e => { console.error(e); note.textContent = String(e?.message ?? e); });
