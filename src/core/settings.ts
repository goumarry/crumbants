// Réglages de la joueuse ou du joueur, enregistrés séparément de la partie.
import { crazy, store } from './crazy';
import { defaultLang, setLang } from './lang';
import { clamp } from './math';

const KEY = 'crumbants.settings';
export const settings = { master: 0.8, music: 0.55, effects: 0.9, sensitivity: 1, quality: 1, auto: true, showFps: false, haptics: true, lefty: false, lang: '' }; // auto : la qualité s'adapte à la machine tant qu'on n'en choisit pas une
export function loadSettings() {
  try {
    const d = JSON.parse(store.get(KEY) ?? '{}'), S = settings as Record<string, unknown>;
    for (const k in settings) if (typeof d[k] === typeof S[k]) S[k] = d[k];
  } catch { /* réglages illisibles : valeurs par défaut */ }
  for (const k of ['master', 'music', 'effects'] as const) settings[k] = clamp(settings[k], 0, 1);
  settings.sensitivity = clamp(settings.sensitivity, 0.1, 2); settings.quality = clamp(Math.round(settings.quality), 0, 2);
  setLang(settings.lang || defaultLang(crazy.locale));
}
export const saveSettings = () => store.set(KEY, JSON.stringify(settings));
