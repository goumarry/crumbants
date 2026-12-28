// ─────────────────────────────────────────────────────────────
// La garde-robe : des chapeaux gagnés en jouant, gardés pour toujours
// et portés par la fourmi (visibles aussi par les amies en coop). Ils ne
// changent rien aux gains : juste le plaisir de se reconnaître.
// ─────────────────────────────────────────────────────────────
import type { Counter } from './meta';

// c, n : compteur de carrière à atteindre ; gift : numéro du cadeau du jour qui le contient
export interface Hat { id: string; name: string; how: string; c?: Counter; n: number; gift?: number }
const H = (id: string, name: string, how: string, c: Counter, n: number): Hat => ({ id, name, how, c, n });
export const HATS: Hat[] = [
  H('cerise', 'Cerise confite', 'Déniche {0} friandises dans la pâte', 'sweets', 3),
  H('noeud', 'Grand nœud', 'Rapporte ta première fève', 'feves', 1),
  { id: 'fete', name: 'Chapeau de fête', how: 'Dans le cadeau du jour n°{0}', n: 3, gift: 3 },
  H('marguerite', 'Marguerite', 'Attrape {0} coccinelles dorées', 'lady', 5),
  H('mineuse', 'Casque de mineuse', 'Croque {0} miettes toi-même', 'hand', 20000),
  H('champignon', 'Champignon', 'Provoque {0} éboulements', 'collapse', 60),
  H('viking', 'Casque viking', 'Bats {0} araignées', 'kills', 25),
  H('paille', 'Chapeau de paille', 'Pose {0} bâtiments', 'built', 120),
  { id: 'hautforme', name: 'Haut-de-forme', how: 'Dans le cadeau du jour n°{0}', n: 7, gift: 7 },
  H('toque', 'Toque de cheffe', 'Fabrique {0} gâteaux royaux', 'royal', 50),
  H('chantilly', 'Chantilly', 'Mange un gâteau entier', 'trophies', 1),
  H('couronne', 'Couronne d’Arachna', 'Bats Arachna', 'boss', 1),
];
export const HAT = Object.fromEntries(HATS.map(h => [h.id, h])) as Record<string, Hat>;
// en coop, un chapeau voyage par son numéro (0 : tête nue)
export const hatNo = (id: string) => HATS.findIndex(h => h.id === id) + 1;
export const hatOf = (n: unknown) => HATS[(typeof n === 'number' ? Math.floor(n) : 0) - 1]?.id ?? '';

// Cadeaux du jour : sept cases, puis on recommence. Une case par jour de jeu ; sauter un jour ne fait rien perdre.
export type GiftKind = 'coins' | 'jelly' | 'snack' | 'hat';
export const GIFTS: { k: GiftKind; n: number; icon: string; hat?: string }[] = [
  { k: 'coins', n: 1, icon: 'coin' }, { k: 'jelly', n: 1, icon: 'jelly' }, { k: 'hat', n: 2, icon: 'hat_fete', hat: 'fete' }, { k: 'snack', n: 1, icon: 'gouter' },
  { k: 'coins', n: 3, icon: 'coin' }, { k: 'jelly', n: 3, icon: 'jelly' }, { k: 'hat', n: 5, icon: 'hat_hautforme', hat: 'hautforme' },
];
