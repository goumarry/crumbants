// Réactions du jeu aux événements de la simulation : sons, éclats, messages.
import { STUN_ME, THEMES, type ItemType } from './core/cfg';
import { F, T, fmt } from './core/lang';
import { play } from './core/audio';
import { crazy } from './core/crazy';
import { clamp, dist3, type V3 } from './core/math';
import { tint } from './render/ants';
import { layerColor } from './render/effects';
import type { App } from './app';

const GOLD = tint('#ffd34d'), CREAM = tint('#fff0d0'), CHOC = tint('#ffb070'), ALMOND = tint('#ffe0a8'), SAND = tint('#d8c2a0'), DUST = tint('#e8d8b8');
const up = (p: V3, y: number): V3 => ({ x: p.x, y: p.y + y, z: p.z });
let bagT = -9, beltT = -9;

export function handleEvents(a: App) {
  const { game: g, hud, fx, cam } = a, me = g.player.pos, now = performance.now() / 1000;
  for (let i = 0; i < g.events.length; i++) {
    const e = g.events[i], p = e.pos ?? me, n = e.n ?? 0, k = e.cake ?? 0, v = e.value ?? 0;
    switch (e.type) {
      case 'bite': fx.burst(p, layerColor(g.cakes[k], n + 0.5), 12); play('crunch', -4); break;
      case 'drop': {
        const nut = e.text === 'amande';
        play('find'); fx.sparkle(p, nut ? ALMOND : CHOC, nut ? 60 : 25, 1.2); fx.text(`${T(nut ? 'Amande' : 'Pépite')} +${fmt(v)}`, p, nut ? 'big' : 'choc');
        if (nut) hud.feed(F('Amande entière : +{0}', fmt(v)), '#ffe0a8', 'amande');
        break;
      }
      case 'sold': play('coin'); fx.text(`+${fmt(v)}`, up(p, 1.2), 'gold big'); fx.sparkle({ x: 0.5, y: 2.6, z: 55.5 }, GOLD, 24); break;
      case 'bagFull': if (now - bagT > 2.5) { bagT = now; play('full'); hud.feed(T('Sac plein ! Va vendre à la fourmilière'), '#ffcf9a', 'bag'); } break;
      case 'feveReveal':
        play('fanfare'); fx.sparkle(p, tint('#ffd66b'), 60, 1.5);
        hud.banner(T(e.who === 'worker' ? 'Une ouvrière a déterré la fève !' : e.who === 'harv' ? 'Une grue a déterré la fève !' : 'Tu as déterré la fève !'), T(e.who === 'me' ? 'Ramasse-la (E) et rapporte-la au nid' : 'Va la ramasser (E) et rapporte-la au nid'), 3.5, 'feve_found');
        break;
      case 'feveCrumbs': play('coin', -6, 1.2); fx.text(`${T('Fève')} +${fmt(v)}`, p); break;
      case 'fevePickup': play('pickup'); hud.feed(T('Tu portes la fève ! Rapporte-la à la fourmilière'), '#ffe39a', 'feve_found'); break;
      case 'feveFound':
        play('fanfare'); fx.sparkle(up(p, 1), tint('#ffd66b'), 80, 2); crazy.happy();
        hud.banner(F('Fève n°{0} trouvée !', k + 1), `+${fmt(v)} · ${T('une couronne pour la colonie')}`, 4);
        if (n >= 0 && e.n !== undefined) { hud.feed(F('Nouveau gâteau débloqué : {0}', T(THEMES[n].name)), '#ffe39a', 'cake'); a.world.liftCloche(n); }
        a.save();
        break;
      case 'trophy':
        play('fanfare'); crazy.happy();
        hud.banner(F('Trophée : {0} !', T(THEMES[k].name)), F('Gâteau {0} mangé à 100 % · +10 % sur tous les gains (total +{1} %)', k + 1, n * 10), 4.5, 'trophy');
        hud.feed(F('Trophée du gâteau {0} : +10 % sur tous les gains', k + 1), '#ffe39a', 'trophy');
        break;
      case 'enraged': hud.feed(F("Gâteau {0} : plus de galerie sûre, ses ouvrières sont ENRAGÉES ! Elles l'attaquent par le dessus jusqu'à la dernière miette.", k + 1), '#ffb09a', 'warn'); break;
      case 'victory': hud.banner(T('Les six fèves sont à toi !'), T('La colonie est royale. Tu peux continuer à jouer.'), 6); break;
      case 'collapse': {
        const d = dist3(p, me);
        cam.shake(clamp(1.6 - d / 25, 0, 1.4)); play('rumble', clamp(-d / 4, -24, 0));
        if (!a.collapseSeen && d < 40) { a.collapseSeen = true; hud.banner(T("Ça s'effondre !"), T('Mange par le dessus, ou garde des piliers'), 2.5, 'warn'); }
        break;
      }
      case 'land': if (dist3(p, me) < 40) fx.burst(up(p, 0.2), SAND, 4, 0.6); break;
      case 'crush': if (e.who === 'me') { a.player.stunT = STUN_ME; hud.feed(F('Écrasée par un éboulis ! -{0} miettes', fmt(n)), '#ffb0a0', 'warn'); } break;
      case 'feveHint': play('find'); hud.banner(T('Une ouvrière a trouvé la fève !'), F('Gâteau {0} : suis le halo doré et déterre-la', k + 1), 3.5, 'feve_hunt'); break;
      case 'info': hud.feed(e.text!, '#fff', 'ant_worker'); break;
      case 'workerBite': if (dist3(p, me) < 25) fx.burst(p, layerColor(g.cakes[k], n + 0.5), 5, 0.6); break;
      case 'deposit': play('coin', -8, 0.8); fx.text(F('{0} au stock', fmt(n)), p, 'white'); break;
      case 'built': fx.burst(up(p, 0.3), DUST, 10, 0.8); break;
      case 'beltSold':
        a.buildings.deliver(p, e.text as ItemType, k);
        if (now - beltT > 0.35 && dist3(p, me) < 40) { beltT = now; fx.text(`+${fmt(v)}`, up(p, 1.5), 'gold'); play('coin', -10); }
        break;
      case 'portIn': a.buildings.portIn(n, p, e.text as ItemType, k); break;
      case 'produced': if (dist3(p, me) < 30) fx.sparkle(p, e.text === 'royal' ? GOLD : CREAM, 12, 0.6); break;
      case 'buy': hud.feed(F('Achat : {0}', e.text!), '#fff', 'cart'); break;
    }
  }
  g.events.length = 0;
}
