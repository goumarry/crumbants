// Tout ce qui s'applique d'un pique-nique à l'autre, en clair : une ligne par bonus, avec son effet total.
import { UPG } from '../core/cfg';
import { F, P, T, fmt, num } from '../core/lang';
import type { GameState } from '../sim/game';
import { MOODS, PERKS, type PerkId } from '../sim/meta';
import { el, icon } from './dom';

export interface Bonus { icon: string; name: string; text: string; note?: string }
const PLANS = ['eng', 'planComp', 'planOven', 'planDeco'];
const TOTAL: Record<PerkId, (l: number, g: GameState) => string> = {
  gourmet: l => F('Tous les gains : +{0} %', 20 * l),
  croc: l => F('Morsure et sac : +{0} % · combat : +{1} %', 25 * l, 15 * l),
  gelee: l => F('Vitesse et force des ouvrières : +{0} %', 10 * l),
  soldat: l => F('Vie et force des guerrières : +{0} %', 20 * l),
  heritage: (l, g) => F('Au départ : {0} pièces', fmt(200 * 7 ** l * g.meta.costMul)),
  escorte: l => F('Au départ : {0} ouvrières', 2 * l),
  plans: l => F('Au départ : {0}', PLANS.slice(0, l).map(id => T(UPG[id].name)).join(', ')),
  flair: l => F('Pépites et amandes : +{0} %', 50 * l),
  nuit: l => F('Pendant ton absence : +{0} % de rendement, +{1} h', 10 * l, 2 * l),
};
export function bonuses(g: GameState): Bonus[] {
  const M = g.meta, out: Bonus[] = [], mood = MOODS.find(m => m.id === M.mood);
  if (M.picnic) out.push({ icon: 'picnic', name: P(M.picnic, '{0} pique-nique terminé', '{0} pique-niques terminés'), text: F('Tous les gains : ×{0}', num(2.5 ** M.picnic, M.picnic > 3 ? 0 : 2, true)), note: T('pour toujours') });
  if (mood) out.push({ icon: mood.icon, name: T(mood.name), text: T(mood.desc), note: T('ce pique-nique seulement') });
  for (const p of PERKS) if (M.perks[p.id]) out.push({ icon: p.icon, name: T(p.name), text: TOTAL[p.id](M.perks[p.id], g), note: F('niv {0}', M.perks[p.id]) });
  if (M.got.size && (M.picnic || out.length)) out.push({ icon: 'star', name: F('Succès obtenus : {0}', M.got.size), text: F('Tous les gains : +{0} %', M.got.size), note: T('pour toujours') });
  return out;
}
export const bonusSig = (g: GameState) => [g.meta.picnic, g.meta.mood, Object.values(g.meta.perks), g.meta.got.size].join();
export const bonusRows = (g: GameState, size = 38) => bonuses(g).map(b => el('.bon', el('.tile', icon(b.icon, size)), el('.grow', el('b', b.name), el('p', b.text)), b.note ? el('small', b.note) : null));
