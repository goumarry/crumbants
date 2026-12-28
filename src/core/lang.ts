// ─────────────────────────────────────────────────────────────
// Langues : français (langue source), anglais, espagnol, allemand.
// Les textes sont écrits en français dans le code : la clé de
// traduction EST le texte français (strings.ts).
// ─────────────────────────────────────────────────────────────
import { TABLE } from './strings';

export type LangCode = 'fr' | 'en' | 'es' | 'de';
export const CODES: LangCode[] = ['fr', 'en', 'es', 'de'];
export const NAMES = ['Français', 'English', 'Español', 'Deutsch'];

let code: LangCode = 'fr';
let dict: Map<string, string> | null = null;
const listeners: (() => void)[] = [];

export const lang = () => code;
export const onLang = (f: () => void) => { listeners.push(f); };

// langue du site qui nous héberge, sinon celle du navigateur ; anglais par défaut
export function defaultLang(site = ''): LangCode {
  const l = (site || (globalThis.navigator?.language ?? 'en')).slice(0, 2).toLowerCase();
  return (CODES as string[]).includes(l) ? (l as LangCode) : 'en';
}

export function setLang(c: string) {
  const next = (CODES as string[]).includes(c) ? (c as LangCode) : 'en';
  const changed = next !== code;
  code = next;
  const col = CODES.indexOf(next);
  dict = null;
  if (col > 0) {
    dict = new Map();
    for (const line of TABLE.split('\n')) {
      if (!line || line[0] === '#') continue;
      const p = line.split(' | ');
      if (p[col]) dict.set(p[0].trim(), p[col].trim());
    }
  }
  if (globalThis.document) document.documentElement.lang = next;
  if (changed) for (const f of listeners) f();
}

const missing = new Set<string>();
export function T(fr: string): string {
  if (!fr || !dict) return fr;
  const t = dict.get(fr);
  if (t === undefined && import.meta.env?.DEV && !missing.has(fr)) { missing.add(fr); console.warn('[i18n] manque :', fr); }
  return t ?? fr;
}
export const F = (fr: string, ...a: (string | number)[]) => T(fr).replace(/\{(\d)\}/g, (_, i) => String(a[+i] ?? ''));
// « 1 ouvrière » / « 3 ouvrières »
export const P = (n: number, one: string, many: string) => F(n === 1 ? one : many, n);

const dec = () => (code === 'en' ? '.' : ',');
export const num = (v: number, digits: number, trim = false) => {
  let s = v.toFixed(digits);
  if (trim && s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s.replace('.', dec());
};
const billion = () => ({ en: 'B', es: ' mil M', de: 'Mrd', fr: 'Md' })[code];
const SUF = ['', 'k', 'M', '', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
export function fmt(n: number): string {
  if (!isFinite(n)) return '∞';
  const neg = n < 0;
  n = Math.abs(n);
  let s: string;
  if (n < 1000) s = n < 10 && n % 1 > 1e-9 ? num(n, 1, true) : String(Math.floor(n));
  else {
    let i = 0;
    while (n >= 999.5 && i < SUF.length - 1) { n /= 1000; i++; }
    s = num(n, n < 10 ? 2 : n < 100 ? 1 : 0, true) + (i === 3 ? billion() : SUF[i]);
  }
  return (neg ? '-' : '') + s;
}

// Nom affiché d'une touche PHYSIQUE selon la disposition du clavier (« A » sur la touche Q en AZERTY)
const keymap = new Map<string, string>();
export async function initKeyboard() {
  try {
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard;
    const m = await kb?.getLayoutMap();
    m?.forEach((v, k) => keymap.set(k, v));
  } catch { /* refusé dans certaines iframes : repli ci-dessous */ }
}
// dès qu'une touche est frappée on connaît son vrai caractère (repli pour Firefox et Safari)
export function learnKey(e: KeyboardEvent) {
  if (!/^(Key|Comma|Semicolon)/.test(e.code) || e.key.length !== 1 || e.ctrlKey || e.altKey) return false;
  const k = e.key.toLowerCase();
  if (keymap.get(e.code) === k) return false;
  keymap.set(e.code, k);
  return true;
}
export function keyName(c: string): string {
  if (c === 'KeyM') return 'M'; // cette commande suit la lettre, pas la place de la touche
  const k = keymap.get(c);
  if (k) return k.toUpperCase();
  const base = c.replace('Key', '');
  if (defaultLang() === 'fr') return ({ W: 'Z', A: 'Q' } as Record<string, string>)[base] ?? base;
  return base;
}
export const moveKeys = () => ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(keyName).join('');
