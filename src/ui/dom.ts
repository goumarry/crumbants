// Petits outils d'interface : éléments, icônes, textes retraduits quand la langue change.
import { T, onLang } from '../core/lang';
import { play } from '../core/audio';

const svgs = import.meta.glob('../icons/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const urls = new Map<string, string>();
export const svgOf = (n: string) => svgs[`../icons/${n}.svg`] ?? '';
export function iconUrl(n: string) {
  let u = urls.get(n);
  if (!u) urls.set(n, (u = 'data:image/svg+xml,' + encodeURIComponent(svgOf(n))));
  return u;
}
export type Kid = Node | string | null | false | undefined;
export function el<K extends keyof HTMLElementTagNameMap = 'div'>(sel: string, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const [tag, ...cls] = sel.split('.'), e = document.createElement(tag || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const k of kids) if (k) e.append(k);
  return e as HTMLElementTagNameMap[K];
}
export function icon(n: string, size = 26): HTMLImageElement {
  const i = document.createElement('img');
  i.src = iconUrl(n); i.alt = ''; i.draggable = false; i.className = 'ico'; i.style.width = i.style.height = size / 10 + 'rem';
  return i;
}
// texte fixe : retraduit tout seul
export function tx(fr: string, sel = 'span'): HTMLElement { const e = el(sel); e.dataset.t = fr; e.textContent = T(fr); return e; }
export function tip<E extends HTMLElement>(e: E, fr: string): E { e.dataset.tip = fr; e.title = T(fr); return e; }
onLang(() => {
  for (const e of document.querySelectorAll<HTMLElement>('[data-t]')) e.textContent = T(e.dataset.t!);
  for (const e of document.querySelectorAll<HTMLElement>('[data-tip]')) e.title = T(e.dataset.tip!);
});
export function button(kind: 'gold' | 'green' | 'red' | 'cream', label: Kid, onClick: () => void, ico?: string, icoSize = 26): HTMLButtonElement {
  const b = el<'button'>(`button.btn.${kind}`, ico ? icon(ico, icoSize) : null, label);
  b.type = 'button';
  b.addEventListener('pointerenter', () => { if (!b.disabled) play('hover', -10); });
  b.addEventListener('click', () => { b.blur(); play('click', -5); onClick(); });
  return b;
}
// n'écrit dans la page que ce qui change
export function set(e: HTMLElement, s: string) { if (e.textContent !== s) e.textContent = s; }
export function meter(cls = ''): [HTMLElement, (v: number) => void] {
  const f = el('i'), m = el('.meter' + cls, f); let last = -1;
  return [m, v => { const q = Math.round(Math.min(1, Math.max(0, v)) * 1000) / 10; if (q !== last) { last = q; f.style.width = q + '%'; f.style.visibility = q <= 0 ? 'hidden' : ''; } }];
}
