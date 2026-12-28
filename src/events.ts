// Réactions du jeu aux événements de la simulation : sons, éclats, messages.
import { LAYERS, STUN_ME, THEMES, UPGRADES, type ItemType } from './core/cfg';
import { F, P, T, fmt } from './core/lang';
import { play, playAt } from './core/audio';
import { crazy } from './core/crazy';
import { clamp, dist3, type V3 } from './core/math';
import { tint } from './render/ants';
import { layerColor } from './render/effects';
import { COMBO } from './sim/game';
import { HAT, HATS } from './sim/hats';
import { ACHIEVEMENTS } from './sim/meta';
import { buzz } from './ui/touch';
import type { App } from './app';

const GOLD = tint('#ffd34d'), CREAM = tint('#fff0d0'), CHOC = tint('#ffb070'), ALMOND = tint('#ffe0a8'), SAND = tint('#d8c2a0'), DUST = tint('#e8d8b8'), SILK = tint('#eef2ff'), BLOOD = tint('#b7e34a'), PINK = tint('#ff8fb2');
const up = (p: V3, y: number): V3 => ({ x: p.x, y: p.y + y, z: p.z });
const SWEET: Record<string, [string, typeof GOLD, number]> = { cerise: ['Cerise confite', PINK, -4], noisette: ['Noisette pralinée', GOLD, 0], etoile: ['Étoile en sucre', GOLD, 3] }, CROCS = ['Croc !', 'Miam !', 'Scrontch !'];
let bagT = -9, beltT = -9, seen = new Set<string>();
// conseil donné une seule fois par session
const once = (k: string) => (seen.has(k) ? false : (seen.add(k), true));

export function handleEvents(a: App) {
  const { game: g, hud, fx, cam } = a, me = g.player.pos, id = g.player.id, now = performance.now() / 1000;
  for (let i = 0; i < g.events.length; i++) {
    const e = g.events[i], p = e.pos ?? me, n = e.n ?? 0, k = e.cake ?? 0, v = e.value ?? 0, mine = e.pid === undefined || e.pid === id, d = dist3(p, me);
    switch (e.type) {
      case 'bite': {
        // la note monte à chaque bouchée enchaînée ; la huitième est une grosse bouchée
        const beat = v && mine ? v % COMBO : 1, big = v > 1 && !beat;
        fx.burst(p, layerColor(g.cakes[k], n + 0.5), big ? 34 : mine ? 14 : 7, big ? 1.35 : 1); playAt(n >= LAYERS - 3 ? 'crunch' : 'munch', p, big ? 2 : mine ? -3 : -8, big ? 0.72 : 0.94 + 0.045 * beat, 30);
        if (big) { playAt('crunch', p, -2, 0.62, 30); cam.shake(0.26); buzz(14); fx.text(T(CROCS[Math.floor(Math.random() * CROCS.length)]), up(p, 0.5), 'choc'); }
        break;
      }
      case 'drop': {
        const sw = SWEET[e.text!];
        if (sw) {
          const [name, color, db] = sw; playAt('find', p, 2, e.text === 'etoile' ? 1.35 : 1.15); playAt('coin', p, db); fx.sparkle(p, color, e.text === 'etoile' ? 90 : 45, 1.4); fx.text(`${T(name)} +${fmt(v)}`, p, 'gold big');
          if (mine) { cam.shake(0.2); buzz([12, 30, 18]); if (e.text === 'etoile') { play('pickup', 2); hud.banner(T(name), F('Tous les gains ×3 pendant {0} secondes', 12), 2.2, 'sweet_etoile'); } else if (once('sweet')) hud.feed(T('Une friandise ! Il y en a d’autres cachées dans la pâte : creuse pour les dénicher'), '#ffe39a', 'sweet_' + e.text); }
          break;
        }
        const nut = e.text === 'amande';
        playAt('find', p, 0, nut ? 0.85 : 1.1); fx.sparkle(p, nut ? ALMOND : CHOC, nut ? 60 : 25, 1.2); fx.text(`${T(nut ? 'Amande' : 'Pépite')} +${fmt(v)}`, p, nut ? 'big' : 'choc');
        if (nut && mine) hud.feed(F('Amande entière : +{0}', fmt(v)), '#ffe0a8', 'amande');
        break;
      }
      case 'loose': if (n === id) play('loose', -9, 0.9 + 0.5 * Math.random()); fx.burst(p, layerColor(g.cakes[k], 5), 3, 0.5); break;
      case 'sold': playAt('coin', p); if (mine) hud.pay(a.screen(up(p, 0.8)), Math.min(12, 4 + Math.floor(Math.log10(1 + v)))); fx.text(`+${fmt(v)}`, up(p, 1.2), mine ? 'gold big' : 'gold'); fx.sparkle({ x: 0.5, y: 2.6, z: 55.5 }, GOLD, 24); break;
      case 'bagFull': if (now - bagT > 2.5) { bagT = now; play('full', -4); if (!hud.coached) hud.feed(T('Sac plein ! Va vendre à la fourmilière'), '#ffcf9a', 'bag'); } break;
      case 'feveReveal':
        play('fanfare'); fx.sparkle(p, tint('#ffd66b'), 60, 1.5);
        hud.banner(T(e.who === 'worker' ? 'Une ouvrière a déterré la fève !' : e.who === 'harv' ? 'Une grue a déterré la fève !' : mine ? 'Tu as déterré la fève !' : 'La fève est déterrée !'), T(e.who === 'me' && mine ? 'Ramasse-la (E) et rapporte-la au nid' : 'Va la ramasser (E) et rapporte-la au nid'), 3.5, 'feve_found');
        break;
      case 'feveCrumbs': playAt('coin', p, -6, 1.2); fx.text(`${T('Fève')} +${fmt(v)}`, p); break;
      case 'fevePickup': play('pickup'); hud.feed(T(mine ? 'Tu portes la fève ! Rapporte-la à la fourmilière' : 'Une amie porte la fève : escorte-la !'), '#ffe39a', 'feve_found'); break;
      case 'feveFound':
        play('fanfare'); fx.sparkle(up(p, 1), tint('#ffd66b'), 80, 2); crazy.happy();
        hud.banner(F('Fève n°{0} trouvée !', k + 1), `+${fmt(v)} · ${T('une couronne pour la colonie')}`, 4);
        if (n >= 0 && e.n !== undefined) { hud.feed(F('Nouveau gâteau débloqué : {0}', T(THEMES[n].name)), '#ffe39a', 'cake'); a.world.liftCloche(n); if (n === 1) hud.feed(T('Des araignées ont senti le sucre… Recrute des guerrières à la boutique !'), '#ffb09a', 'guard');
          const news = UPGRADES.filter(u => u.req === `cake${n + 1}`).map(u => T(u.name)); if (news.length) hud.feed(F('Nouveau à la boutique : {0}', news.join(', ')), '#c9f7d3', 'cart'); }
        a.save(); a.breaks.pause(5.5);
        break;
      case 'trophy':
        play('fanfare'); crazy.happy();
        hud.banner(F('Trophée : {0} !', T(THEMES[k].name)), F('Gâteau {0} mangé à 100 % · +10 % sur tous les gains (total +{1} %)', k + 1, n * 10), 4.5, 'trophy');
        a.breaks.pause(6);
        break;
      case 'enraged': hud.feed(F("Gâteau {0} : déjà à moitié mangé, ses ouvrières sont ENRAGÉES ! Elles l'attaquent par le dessus jusqu'à la dernière miette.", k + 1), '#ffb09a', 'warn'); break;
      case 'victory': hud.banner(T('Les six fèves sont à toi !'), T('La colonie est royale… mais tout ce sucre a réveillé quelque chose.'), 6); break;
      case 'collapse':
        cam.shake(clamp(1.6 - d / 25, 0, 1.4)); playAt('rumble', p, 3, clamp(1.25 - n / 160, 0.75, 1.2), 90);
        if (!a.collapseSeen && d < 40) { a.collapseSeen = true; hud.banner(T("Ça s'effondre !"), T('Mange par le dessus, ou garde des piliers'), 2.5, 'warn'); }
        break;
      case 'land': if (d < 40) { fx.burst(up(p, 0.2), SAND, 3, 0.7); playAt('smash', p, -12, 1.3 + 0.4 * Math.random(), 30, 0.06); } break;
      case 'crush': if (k === id) { a.player.stunT = STUN_ME; play('ouch'); play('smash', -4); cam.shake(0.9); hud.feed(F('Écrasée par un éboulis ! -{0} miettes', fmt(n)), '#ffb0a0', 'warn'); } break;
      case 'feveHint': play('find'); hud.banner(T(e.text ? 'Ça sent la fève !' : 'Une ouvrière a trouvé la fève !'), F('Gâteau {0} : suis le halo doré et déterre-la', k + 1), 3.5, 'feve_hunt'); break;
      case 'info': hud.feed(e.text!, '#fff', 'ant_worker'); break;
      case 'workerBite': if (d < 25) fx.burst(p, layerColor(g.cakes[k], n + 0.5), 5, 0.6); playAt('munch', p, -12, 1.35, 16, 0.12); break;
      case 'help': fx.sparkle(p, PINK, 8, 0.4); playAt('heart', p, -8, 1.2, 25); break;
      case 'deposit': playAt('loose', p, -3, 0.8); fx.text(F('{0} au stock', fmt(n)), p, 'white'); break;
      case 'built': fx.burst(up(p, 0.3), DUST, 10, 0.8); playAt('build', p, e.text === 'belt' ? -10 : -2, e.text === 'belt' ? 1.35 : 1, 45, 0.05); break;
      case 'demolished': fx.burst(up(p, 0.4), DUST, 14, 1); playAt('smash', p, -6, 1, 45, 0.05); break;
      case 'beltSold':
        a.buildings.deliver(p, e.text as ItemType, k);
        if (now - beltT > 0.45 && d < 40) { beltT = now; fx.text(`+${fmt(v)}`, up(p, 1.5), 'gold'); playAt('coin', p, -13, 0.9 + 0.3 * Math.random(), 22); }
        break;
      case 'portIn': a.buildings.portIn(n, p, e.text as ItemType, k); break;
      case 'produced': if (d < 30) fx.sparkle(p, e.text === 'royal' ? GOLD : CREAM, 12, 0.6); playAt('squish', p, -14, e.text === 'royal' ? 1.4 : 1, 14, 0.4); break;
      case 'buy': hud.feed(F('Achat : {0}', e.text!), '#fff', 'cart'); break;

      // ───── Araignées ─────
      case 'raidWarn': a.zones.stir(p, n + 4); play('horn'); hud.banner(T('Des araignées approchent !'), T(g.upg.guard ? 'Guerrières, à vos postes !' : 'Défends le nid à coups de mandibules'), 3, 'spider'); break;
      case 'raid': a.zones.stir(p, 6); playAt('spider', p, 2, 1, 90); break;
      case 'prowl': a.zones.stir(p, 7); play('horn', -4, 1.3); if (once('prowl')) hud.banner(T('Une voleuse !'), T(a.touch.on ? 'Une araignée en veut à tes pièces : approche et garde Croquer enfoncé' : 'Une araignée en veut à tes pièces : approche et garde le clic enfoncé'), 3.6, 'spider'); else hud.feed(T('Une araignée rôde près du nid…'), '#ffb0a0', 'spider'); break;
      case 'raidOver': if (g.war.on) hud.feed(v ? P(v, 'Raid terminé : une guerrière est tombée', 'Raid terminé : {0} guerrières sont tombées') : T('Raid repoussé sans aucune perte !'), v ? '#ffcf9a' : '#c9f7d3', v ? 'fallen' : 'guard'); play('buy', -2); break;
      case 'foeHit': {
        const me_ = e.who === 'me';
        fx.burst(p, e.who === 'cream' ? CREAM : BLOOD, me_ ? 8 : 3, 0.9);
        if (me_ && k === id) { fx.text(fmt(v), up(p, 0.5), 'white'); play('hit', -3); cam.shake(0.18); } else playAt('hit', p, -11, 1.2, 28, 0.09);
        break;
      }
      case 'foeDead': playAt('spiderdead', p, 0, e.text === 'brute' ? 0.7 : 1, 60); fx.burst(p, BLOOD, 18, 1.2); fx.text(`+${fmt(v)}`, up(p, 1), 'gold big'); fx.sparkle(p, GOLD, 16); break;
      case 'foeBite': playAt('hit', p, -6, 0.8, 35, 0.1); break;
      case 'steal': playAt('error', p, 2); fx.text(`-${fmt(v)}`, up(p, 1), 'red big'); if (once('steal')) hud.banner(T('Au voleur !'), T('Rattrape l’araignée avant qu’elle ne quitte la nappe : elle rendra tout'), 3.2, 'spider'); break;
      case 'stolen': hud.feed(F('Une araignée s’est enfuie avec {0} pièces', fmt(v)), '#ffb0a0', 'spider'); break;
      case 'lootBack': play('coin', 2); fx.text(F('Butin repris : +{0}', fmt(v)), up(p, 1.8), 'gold big'); break;
      case 'webbed': playAt('web', p); fx.sparkle(p, SILK, 24, 0.7); if (once('web')) hud.feed(F('Machine engluée ! Approche-toi et appuie sur {0} pour arracher la toile', 'E'), '#e6dcff', 'spider'); break;
      case 'unwebbed': playAt('web', p, -4, 1.4); fx.sparkle(p, SILK, 14, 0.7); break;
      case 'cream': playAt('cannon', p, -6, 1, 55, 0.05); break;
      case 'creamLand': playAt('squish', p, -7, 1, 45, 0.05); fx.burst(p, CREAM, 10, 1); a.battle.mark(3, p.x, p.z, v || 2, 3.5, Math.random() * 6); break;
      case 'spit': playAt('web', p, 0, 0.7, 60, 0.05); break;
      case 'webLand': playAt('squish', p, -3, 0.7, 50); fx.sparkle(p, SILK, 14, 0.8); a.battle.mark(2, p.x, p.z, v || 2.3, 4, Math.random() * 6); break;
      case 'guardKo': playAt('ouch', p, -9, 1.5, 40); break;
      case 'guardDead': playAt('ouch', p, -3, 1.25, 60); a.battle.fall(p.x, p.z, v); a.life.bloom(p.x, p.z); fx.burst(up(p, 0.3), SAND, 12, 0.9); if (!n) hud.banner(T('Plus une seule guerrière !'), T('Recrutes-en à la boutique, le nid est sans défense'), 3, 'fallen'); else hud.feed(P(n, 'Une guerrière est morte au combat. Il n’en reste qu’une', 'Une guerrière est morte au combat. Il en reste {0}'), '#ffb0a0', 'fallen', 'fallen'); break;
      case 'hurt': if (k === id) { play('ouch'); cam.shake(0.8); a.player.knock(p, n); hud.hurt(); } break;
      case 'ko': if (k === id) { hud.banner(T('Assommée !'), T('Tes sœurs te ramènent au nid. La moitié du sac est perdue'), 2.8, 'heart_empty'); play('slam', -6); } break;
      case 'revive': if (k === id) { a.player.put(0.5, 47); cam.snap(); fx.sparkle(up(me, 0.6), PINK, 24, 0.8); play('heart'); } break;

      // ───── Arachna ─────
      case 'bossWarn': play('horn', 0, 0.7); hud.banner(T('Le ciel s’assombrit…'), F('Arachna, la Veuve du pique-nique, arrive dans {0} s. Rassemble tes troupes !', n), 5.5, 'boss'); break;
      case 'bossRise': play('charge', 0, 0.6); cam.shake(0.7); hud.feed(T('Elle sort de sa grotte !'), '#ffb0a0', 'boss'); break;
      case 'bossLand': playAt('slam', p, 6, 0.8, 120); play('roar'); cam.shake(1.5); a.battle.mark(4, p.x, p.z, 11, 0.8); fx.burst(p, SAND, 40, 2.4); hud.banner('Arachna', T('la Veuve du pique-nique'), 2.6, 'boss'); break;
      case 'bossRoar': play('roar'); cam.shake(1.1); hud.feed(T('Arachna appelle sa portée !'), '#ffb0a0', 'spider'); break;
      case 'bossWind':
        playAt('charge', p, 0, e.text === 'slam' ? 0.8 : 1.1, 90);
        if (once('w' + e.text)) hud.feed(T(e.text === 'slam' ? 'Elle va frapper le sol : éloigne-toi, ou saute au bon moment !' : e.text === 'charge' ? 'Elle va charger : sors du couloir rouge !' : 'Elle crache ses toiles : évite les cibles rouges !'), '#ffe39a', 'warn');
        break;
      case 'bossSlam': playAt('slam', p, 4, 1, 110); cam.shake(clamp(1.7 - d / 22, 0.2, 1.6)); a.battle.mark(4, p.x, p.z, v + 2, 0.7); fx.burst(p, SAND, 30, 2.6); break;
      case 'bossBump': playAt('slam', p, 2, 1.3, 90); cam.shake(0.9); hud.feed(T('Elle s’est cognée ! C’est le moment de mordre'), '#c9f7d3', 'boss'); break;
      case 'bossDead': playAt('spiderdead', p, 6, 0.5, 150); play('roar', -4, 0.7); cam.shake(1.6); fx.sparkle(up(p, 2), GOLD, 120, 2.6); fx.burst(up(p, 1), BLOOD, 60, 2.4); crazy.happy(); a.epilogue(); break;

      // ───── Objectifs, récompenses ─────
      case 'goal': play('buy', 2); hud.goalDone(T(e.text!), v); fx.text(`+${fmt(v)}`, up(me, 1.4), 'gold big'); break;
      case 'achievement': { const A = ACHIEVEMENTS.find(o => o.id === e.text); if (A) { play('find', 2, 0.9); hud.toast(T('Succès'), T(A.name), '+1 %', A.icon); } break; }
      case 'dailyDone': play('find', 2); hud.toast(T('Défi du jour réussi'), F(e.text!, fmt(n)), '+1', 'jelly'); break;
      case 'streak': hud.toast(P(n, '{0} jour d’affilée', '{0} jours d’affilée'), T('Gelée royale offerte'), '+' + v, 'jelly'); break;
      case 'hat': { const H = HAT[e.text!]; if (H) { play('fanfare'); hud.toast(T('Nouveau chapeau'), T(H.name), `${g.meta.hats.size} / ${HATS.length}`, 'hat_' + H.id); fx.sparkle(up(me, 0.7), GOLD, 40, 1); crazy.happy(); } break; }
      case 'gift': if (e.text !== 'hat') { play('pickup', 2); play('coin'); hud.toast(T('Cadeau du jour'), T(e.text === 'coins' ? 'Des pièces !' : e.text === 'jelly' ? 'Gelée royale' : 'Le goûter de la reine'), e.text === 'snack' ? '×2' : '+' + fmt(v), e.text === 'coins' ? 'coin' : e.text === 'jelly' ? 'jelly' : 'gouter'); } a.save(); break;
      case 'lady': playAt('wings', p, 4, 1, 80); hud.feed(T('Une coccinelle dorée ! Attrape-la avant qu’elle ne s’envole'), '#ffe39a', 'ladybug'); break;
      case 'ladyGot':
        play('pickup', 2); fx.sparkle(p, GOLD, 60, 1.6);
        if (e.text === 'frenzy') hud.banner(T('Frénésie !'), F('Tous les gains ×3 pendant {0} secondes', v), 2.6, 'ladybug');
        else if (e.text === 'jelly') hud.toast(T('Trouvaille rare'), T('Gelée royale'), '+1', 'jelly');
        else { play('coin', 2); fx.text(`+${fmt(v)}`, up(p, 0.8), 'gold big'); }
        break;
    }
  }
  g.events.length = 0;
}
