// ─────────────────────────────────────────────────────────────
// CRUMBANTS : équilibrage et constantes (cf. GAME_DESIGN.md).
// Si un chiffre change ici, mettre aussi à jour ce document.
// 1 unité ≈ 2 mm.
// ─────────────────────────────────────────────────────────────
import { clamp } from './math';

export const CLEAR_CZ = 12, CLEAR_R = 60;     // clairière d'herbe rase autour du nid
export const CAKE_R = 38, LAYERS = 12;
export const CW = 78, OFF = 39, AREA = CW * CW, BLOCKS = AREA * LAYERS;
export const NEST = { x: 0.5, z: 55.5 };
// Guichets de livraison : seuls points où les tapis déposent (case, direction vers l'extérieur)
export const NEST_DOCKS = [
  { x: 0, z: 48, ox: 0, oz: -1 }, { x: 7, z: 55, ox: 1, oz: 0 }, { x: -7, z: 55, ox: -1, oz: 0 },
];
// Terriers des araignées, au pied des hautes herbes : elles en sortent et y rentrent
export const BURROWS = [{ x: -37, z: 54 }, { x: 38, z: 53 }];
export const BURROW_KEEP_R = 5.8; // on n'y bâtit pas
// La grotte d'Arachna, derrière la fourmilière (centre de la butte ; l'entrée regarde le nid)
export const CAVE = { x: 0.5, z: 98 };
export const GLADE = { x: 0.5, z: 82, r: 17 }; // la clairière devant elle, ouverte sur celle du nid
export const NEST_KEEP_R = 6.6, NEST_SELL_R = 4.8;
export const SPAWN = { x: 2.6, z: 43.4 };
export const BLANKET = { x0: -222, x1: 201, z0: -320, z1: CAKE_R + 4.6 };
export const CLOCHE_R = CAKE_R + 5;
export const CAKE_POS = [
  { x: 0, z: -3 }, { x: 119, z: -43 }, { x: 106, z: -175 }, { x: -29, z: -162 }, { x: -134, z: -77 }, { x: -140, z: -239 },
];
export const NB_CAKES = CAKE_POS.length;
// Les bourdons, un par gâteau, tournés vers le large. Celui du nid (0), devant à gauche, sert aussi la galette, juste à côté.
export const BEES = [{ x: -7.5, z: 48.5, yaw: Math.PI }, ...CAKE_POS.slice(1).map(c => {
  const dx = NEST.x - c.x, dz = NEST.z - c.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, r = CLOCHE_R + 4, s = 8;
  return { x: c.x + ux * r + uz * s, z: c.z + uz * r - ux * s, yaw: Math.atan2(ux, uz) };
})];
export const BEE_TALK_R = 3.6;

export const cpvOf = (n: number) => 60 * 2 ** Math.min(n - 1, 22);   // miettes par bloc
export const valueMultOf = (n: number) => 2 ** (n - 1);               // valeur d'une miette

// Fourmi joueuse
export const REACH = 3.4, ANT_R = 0.28, ANT_H = 0.55;
export const GRAVITY = 22, MAX_FALL = 20, JUMP = 6.5, CLIMB = 0.7;
export const EYE_H = 0.3, FP_FOV = 72;

export const TICK = 1 / 20;

// Effondrements
export const SUPPORT = 4, RUBBLE_KEEP = 0.5, FALL_G = 32, STUN_ME = 1.6, STUN_WORKER = 3;
export const RAGE_AT = 0.5, RAGE_LOOSE = 0.12; // part mangée qui enrage les ouvrières ; ce qu'un éboulis éparpille alors

// Trouvailles rares (seulement en croquant à la main)
export interface Drop { id: string; name: string; p: number; value: number }
export const DROPS: Drop[] = [
  { id: 'pepite', name: 'Pépite de chocolat', p: 1 / 300, value: 50 },
  { id: 'amande', name: 'Amande entière', p: 1 / 1500, value: 300 },
];
export const TROPHY_BONUS = 0.1, PUB_STEP = 0.05;
// part du gâteau mangée qui finit par trahir la fève : personne ne cherche pour rien
export const SCENT = [0.08, 0.06, 0.15, 0.28, 0.36, 0.45];

// Couleur des miettes de chaque gâteau : elle les suit partout
export const CRUMB_COLORS = ['#e09a32', '#5b3020', '#f2768c', '#7fb84e', '#f4e04a', '#7a58c8'];
export const crumbColor = (cake: number) => CRUMB_COLORS[clamp(cake, 0, CRUMB_COLORS.length - 1)];

// ── Améliorations ──
export interface Upgrade { id: string; name: string; desc: string; base: number; growth: number; max: number; req?: string; reqText?: string }
const U = (id: string, name: string, desc: string, base: number, growth: number, max: number, req?: string, reqText?: string): Upgrade =>
  ({ id, name, desc, base, growth, max, req, reqText });
export const UPGRADES: Upgrade[] = [
  U('mand', 'Mandibules affûtées', 'Miettes par morsure', 15, 1.75, 40),
  U('sac', 'Sac à dos', 'Capacité du sac', 10, 1.8, 40),
  U('mach', 'Mâchoire nerveuse', 'Morsures plus rapides', 25, 1.9, 12),
  U('pattes', 'Pattes de sprinteuse', 'Vitesse de course', 30, 2.0, 10),
  U('recruit', 'Recruter une ouvrière', '+1 ouvrière', 60, 1.3, 60),
  U('train', 'Entraîner les ouvrières', 'Ouvrières plus fortes', 300, 2.15, 20, 'recruit', '1 ouvrière'),
  U('eng', 'Ingénierie fourmi', 'Débloque tapis, grues, entrepôts et roues à fourmi', 400, 1, 1),
  U('turbo', 'Grues turbo', '+50 % de cadence des grues, +1 de portée', 2500, 2.25, 15, 'eng', 'Ingénierie'),
  U('oil', 'Tapis huilés', '+30 % de vitesse des tapis', 3000, 2.4, 8, 'eng', 'Ingénierie'),
  U('planComp', 'Plan : Compacteur', 'Débloque le compacteur', 4000, 1, 1, 'eng', 'Ingénierie'),
  U('planOven', 'Plan : Four', 'Débloque le four', 30000, 1, 1, 'planComp', 'Compacteur'),
  U('planDeco', 'Plan : Décorateur', 'Débloque le décorateur', 250000, 1, 1, 'planOven', 'Four'),
  U('chefs', 'Chefs pâtissiers', '+40 % de vitesse des usines', 20000, 2.5, 10, 'planComp', 'Compacteur'),
  U('guard', 'Recruter une guerrière', '+1 guerrière', 150000, 1.9, 20, 'cake2', 'Gâteau 2'),
  U('fang', 'Dressage de combat', 'Guerrières et canons plus forts', 350000, 2.4, 12, 'cake2', 'Gâteau 2'),
  U('planCream', 'Plan : Canon à chantilly', 'Débloque le canon à chantilly', 500000, 1, 1, 'cake2', 'Gâteau 2'),
  U('soin', 'Infirmerie', '+10 % de chances de survivre à un coup fatal', 3e6, 2.5, 6, 'cake3', 'Gâteau 3'),
  U('piment', 'Chantilly pimentée', 'Canons plus rapides et de plus longue portée', 4e7, 2.4, 6, 'cake4', 'Gâteau 4'),
  U('armure', 'Armure de sucre', '+1 cœur', 3e7, 4, 3, 'cake4', 'Gâteau 4'),
  U('taxi', 'Taxi bourdon', 'Parle à un bourdon pour voler d’un gâteau à l’autre', 400000, 1, 1, 'cake2', 'Gâteau 2'),
  U('miel', 'Sirop de miel', 'Coccinelles dorées plus fréquentes, frénésie plus longue', 6e6, 2.6, 8, 'cake3', 'Gâteau 3'),
  U('geant', 'Gelée de croissance', 'Morsure et sac +50 %', 5e8, 3.2, 6, 'cake5', 'Gâteau 5'),
  U('pub', 'Pub à la télé fourmi', '+5 % sur tous les prix', 2500, 2.6, 20),
];
export const UPG: Record<string, Upgrade> = Object.fromEntries(UPGRADES.map(u => [u.id, u]));
export const upgCost = (id: string, l: number) => Math.round(UPG[id].base * UPG[id].growth ** l);

// ── Effets des améliorations ──
export const FX = {
  bite: (l: number) => Math.round((1 + l) * 1.2 ** l),
  cap: (l: number) => Math.round((3 + 3 * l) * 1.25 ** l),
  cooldown: (l: number) => 0.45 * 0.9 ** l,
  speed: (l: number) => 4.5 * 1.1 ** l,
  wLoad: (l: number) => Math.round(4 * 1.6 ** l),
  wRate: (l: number) => 1.5 * 1.5 ** l,
  wSpeed: (l: number) => 3 + 0.3 * l,
  hRate: (l: number) => 3 * 1.5 ** l,
  hRange: (l: number) => 5 + l,
  belt: (l: number) => 2 * 1.3 ** l,
  factory: (l: number) => 1.4 ** l,
};

// ── Objets ──
export type ItemType = 'crumb' | 'ball' | 'small' | 'royal';
export const ITEM_TYPES: ItemType[] = ['crumb', 'ball', 'small', 'royal'];
export const ITEMS: Record<ItemType, { name: string; value: number; crumbs: number }> = {
  crumb: { name: 'Miette', value: 1, crumbs: 1 },
  ball: { name: 'Boulette de pâte', value: 40, crumbs: 25 },
  small: { name: 'Petit gâteau', value: 260, crumbs: 100 },
  royal: { name: 'Gâteau royal', value: 1500, crumbs: 300 },
};

// ── Thèmes (un par gâteau) ──
export interface CakeTheme { name: string; crust: string; glaze: string; fill: string; accent: string; chunk: string }
const Th = (name: string, crust: string, glaze: string, fill: string, accent: string, chunk: string): CakeTheme => ({ name, crust, glaze, fill, accent, chunk });
export const THEMES: CakeTheme[] = [
  Th('Galette frangipane', '#d9a03c', '#e0a640', '#f0d48c', '#f6c93c', '#b9783e'),
  Th('Forêt-noire', '#3e2418', '#2c160e', '#5d3424', '#f6f0e6', '#9a1830'),
  Th('Fraisier', '#e6c387', '#f7dfe2', '#f7d8db', '#e23e58', '#c4203c'),
  Th('Matcha impérial', '#d3af72', '#8fb45e', '#9cc06a', '#f4eed4', '#55823a'),
  Th('Citron meringué', '#d6aa64', '#f6ecd2', '#f2df58', '#fdfaf2', '#e4c244'),
  Th('Myrtille cosmique', '#5a3a8c', '#4a2e7a', '#7b5cb6', '#c8b5ee', '#1c1f50'),
];

export const ANT_COLORS = ['#c0392b', '#2c3e50', '#8e44ad', '#27ae60', '#e67e22', '#2980b9', '#d35400', '#16a085', '#e84393', '#f1c40f'];

// ── Bâtiments ──
export type BuildType = 'belt' | 'harv' | 'store' | 'wheel' | 'comp' | 'oven' | 'deco' | 'cream';
export const BUILD_ORDER: BuildType[] = ['belt', 'harv', 'store', 'wheel', 'comp', 'oven', 'deco', 'cream']; // l'ordre sert aussi aux sauvegardes
export const BUILDINGS: Record<BuildType, { name: string; desc: string; cost: number; growth: number; req: string }> = {
  belt: { name: 'Tapis roulant', desc: 'Transporte 1 objet par case (électrique)', cost: 5, growth: 1, req: 'eng' },
  harv: { name: 'Grue', desc: 'Grue pilotée par une fourmi (2 × 2 cases) : grignote le gâteau par le dessus et dépose les miettes sur son tapis de sortie (électrique)', cost: 250, growth: 1.24, req: 'eng' },
  store: { name: 'Entrepôt', desc: "Les ouvrières y déposent leurs miettes s'il est plus près que le nid ; une magasinière les renvoie par le tapis de sortie (électrique)", cost: 400, growth: 1.35, req: 'eng' },
  wheel: { name: 'Roue à fourmi', desc: 'Une fourmi court dans la roue (2 × 2 cases) : électricité pour les grues, tapis et usines à moins de 9 cases', cost: 300, growth: 1.3, req: 'eng' },
  comp: { name: 'Compacteur', desc: '25 miettes → 1 boulette (électrique)', cost: 2000, growth: 1.3, req: 'planComp' },
  oven: { name: 'Four', desc: '4 boulettes → 1 petit gâteau (électrique)', cost: 15000, growth: 1.3, req: 'planOven' },
  deco: { name: 'Décorateur', desc: '3 petits gâteaux → 1 gâteau royal (électrique)', cost: 120000, growth: 1.3, req: 'planDeco' },
  cream: { name: 'Canon à chantilly', desc: 'Tire de la crème sur les araignées à moins de 18 cases : dégâts, et elles ralentissent (électrique, 2 × 2 cases)', cost: 200000, growth: 1.45, req: 'planCream' },
};
export const RECIPES: Partial<Record<BuildType, { inp: ItemType; need: number; outp: ItemType; time: number; max: number }>> = {
  comp: { inp: 'crumb', need: 25, outp: 'ball', time: 1, max: 1250 },
  oven: { inp: 'ball', need: 4, outp: 'small', time: 2, max: 200 },
  deco: { inp: 'small', need: 3, outp: 'royal', time: 3, max: 150 },
};
export const BATCH = 50, HARV_PACKETS = 1.5, POWER_R = 9, CRANE_MIN_GAP = 10;
export const STORE_MAX = 20000, STORE_RATE = 3, STORE_PACK_MIN = 10, STORE_PACK_FRAC = 0.08;

// Bureau de la gestionnaire
export const MANAGER = { x: 8.6, z: 48, s: 0.66 }, MANAGER_TALK_R = 3.6; // devant le nid, à droite ; s : taille du bureau
export const FEVE_R = 1.9; // distance pour ramasser la fève

// ── Défense ──
export const WAR = { first: 150, scout: 1500, lone: [170, 260], every: [240, 380], warn: 14, webTime: 30, bossWait: 45, slamR: 7.5 };
export const CREAM = { range: 18, period: 1.1 };
