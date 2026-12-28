// ─────────────────────────────────────────────────────────────
// Panneau d'essai (F9), en développement seulement : argent, gâteaux,
// raids, Arachna, voyages, vitesse… Chargé par dev.ts, donc absent du
// jeu publié. Le jeu continue derrière. En français uniquement.
// La partie est mise de côté avant le premier essai : on peut y revenir.
// ─────────────────────────────────────────────────────────────
import type { App } from './app';
import { AREA, BURROWS, CAKE_R, CAVE, LAYERS, MANAGER, UPG, UPGRADES } from './core/cfg';
import { fmt } from './core/lang';
import { play } from './core/audio';
import { saveSettings, settings } from './core/settings';
import { TAU, v3 } from './core/math';
import { store } from './core/crazy';
import { BOOST_TIME, GOALS, MOODS, PERKS } from './sim/meta';
import { el, set } from './ui/dom';

const KEEP = 'crumbants.essai', CSS = `
.adm { position: fixed; left: 1rem; top: 1rem; bottom: 1rem; z-index: 15; width: 35rem; display: flex; flex-direction: column; background: #241a14f0; color: #fff4dc; border: .2rem solid #ffc93c; border-radius: 1.2rem; font: 500 1.4rem/1.25 Fredoka, sans-serif; pointer-events: auto; user-select: none; }
.adm[hidden] { display: none; } .adm header { display: flex; align-items: center; gap: .8rem; padding: .8rem 1.2rem; border-bottom: .1rem solid #ffffff2e; } .adm header b { flex: 1; font-size: 1.7rem; color: #ffc93c; }
.adm .st { padding: .6rem 1.2rem; font-size: 1.3rem; color: #d9c7a6; white-space: pre-line; border-bottom: .1rem solid #ffffff2e; } .adm .in { flex: 1; overflow-y: auto; padding: .2rem 1.2rem 1.2rem; scrollbar-width: thin; }
.adm .say { padding: .6rem 1.2rem; background: #ffc93c; color: #2a1a10; } .adm .say[hidden] { display: none; }
.adm h5 { margin: 1.2rem 0 .5rem; font: 700 1.4rem/1 Fredoka, sans-serif; color: #ffc93c; } .adm .r { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .5rem; }
.adm button, .adm select { font: inherit; color: inherit; background: #4a372a; border: .1rem solid #ffffff2e; border-radius: .7rem; padding: .5rem .9rem; min-height: 3rem; cursor: pointer; } .adm select { flex: 1; min-width: 0; }
.adm button:hover { background: #6a5040; } .adm button:active { background: #ffc93c; color: #2a1a10; } .adm button.on { background: #2f9a55; } .adm button.bad { background: #7e2f2a; }`;

export function admin(app: App) {
  const g = app.game, W = g.war, M = g.meta, feed = (s: string) => { set(says, s); says.hidden = !s; };
  let k = 0, up = UPGRADES[0].id, immortal = false, calm = false, bare = false;
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  const says = el('.say'), state = el('.st'), body = el('.in'), root = el('.adm'); root.hidden = says.hidden = true;

  // ───── Boutons ─────
  const keep = () => { store.set(KEEP, JSON.stringify({ at: Date.now(), s: g.serialize() })); };
  const kept = () => { try { return JSON.parse(store.get(KEEP) ?? 'null') as { at: number; s: string } | null; } catch { return null; } };
  const run = (f: () => void | string, touches = true) => {
    if (touches && app.net?.guest) { feed('Essais impossibles chez quelqu’un d’autre : héberge la partie'); return; }
    if (touches && !kept()) keep();
    play('click', -5); feed(f() || ''); refresh();
  };
  const B = (label: string, f: () => void | string, cls = '', touches = true) => {
    const b = el<'button'>(`button${cls && '.' + cls}`, label); b.type = 'button'; b.addEventListener('click', () => { b.blur(); run(f, touches); }); return b;
  };
  // interrupteur : vert quand il est actif
  const marks: (() => void)[] = [];
  const onOff = (label: string, get: () => boolean, flip: () => void | string, touches = true) => { const b = B(label, flip, '', touches); marks.push(() => b.classList.toggle('on', get())); return b; };
  // à cliquer deux fois
  const sure = (label: string, f: () => void | string) => { const b = el<'button'>('button.bad', label); let t = 0; b.type = 'button'; b.addEventListener('click', () => { b.blur(); if (performance.now() - t > 3000) { t = performance.now(); b.textContent = 'Sûr ? Reclique'; setTimeout(() => { b.textContent = label; }, 3000); return; } t = 0; b.textContent = label; run(f, false); }); return b; };
  const pick = (opts: [string, string][], f: (v: string) => void) => { const s = el<'select'>('select', ...opts.map(([v, t]) => Object.assign(document.createElement('option'), { value: v, textContent: t }))); s.addEventListener('change', () => { f(s.value); s.blur(); refresh(); }); return s; };
  const sec = (title: string, ...rows: HTMLElement[][]) => body.append(el('h5', title), ...rows.map(r => el('.r', ...r)));

  // ───── Mécaniques ─────
  const cake = () => g.cakes[k];
  // comme si la fève venait d'être rapportée au nid : couronne, prime, cloche suivante qui s'envole
  const bring = (i: number) => { const K = g.cakes[i]; if (K.found) return; if (g.feveObj?.cake === i) g.feveObj = null; const o = g.feveObj; K.feve = -1; g['feveFound'](K); g.feveObj = o; };
  const open = (i: number) => { for (let j = 0; j < i; j++) bring(j); };
  const need = (f: () => void | string) => () => (cake().unlocked ? f() : 'Ce gâteau est sous cloche : débloque-le d’abord');
  // croque par le dessus, couche après couche
  const eat = (part: number) => {
    const K = cake(); let n = Math.min(K.remaining, K.total * part);
    for (let y = LAYERS - 1; y >= 0 && n > 0; y--) for (let c = 0; c < AREA && n > 0; c++) n -= K.eat(c + y * AREA, n, 'me');
  };
  // sape le pied du gâteau, du côté de la fourmi : tout ce qui est au-dessus tombe
  const collapse = () => {
    const K = cake(), p = g.player.pos, l = Math.hypot(p.x - K.cx, p.z - K.cz) || 1, r = CAKE_R - 6, x = K.cx + ((p.x - K.cx) / l) * r, z = K.cz + ((p.z - K.cz) / l) * r;
    for (let y = 0; y < 3; y++) for (let c = 0; c < AREA; c++) { const w = K.wpos(c); if (Math.hypot(w.x - x, w.z - z) < 8.5) K.eat(c + y * AREA, 1e12, 'me'); }
  };
  const renew = () => {
    const K = cake(), C = g.colony, open = K.unlocked, found = K.found, alloc = [...C.alloc], to = C.recruitTo;
    if (g.feveObj?.cake === k) g.feveObj = null;
    K.reset(); K.unlocked = open; K.found = found; if (found) K.feve = -1; g.trophies[k] = false;
    C.clear(); C.alloc = alloc; C.recruitTo = to; C.sync(); app.cakes[k].rebuildAll(); app.toppings[k].reset();
    const p = g.player.pos; if (Math.hypot(p.x - K.cx, p.z - K.cz) < CAKE_R + 1) go(...at(g.landing(k)));
  };
  const at = (p: { x: number; z: number }): [number, number] => [p.x, p.z];
  const go = (x: number, z: number, y?: number) => { app.player.ride = null; app.player.stunT = 0; app.player.put(x, z, y); app.cam.snap(); };
  const foe = (kind: 'scout' | 'weaver' | 'brute') => () => { const b = W['pick'](); W['emerge'](kind, b, 0); app.zones.stir(W['mouth'](b), 5); };
  const raid = (as: number) => { const r = W.raids; W.from = W['pick'](); W.raids = Math.max(r, as); W.startRaid(); W.raids = r + 1; };
  const noBoss = () => { for (let i = W.foes.length - 1; i >= 0; i--) if (W.foes[i].kind === 'boss') W.foes.splice(i, 1); W.shots.length = 0; W.boss = 0; };
  const queen = (f: (q: NonNullable<typeof W.queen>) => void) => () => { const q = W.queen; if (!q) return 'Arachna n’est pas là : lance-la d’abord'; if (q.state === 'rise') return 'Attends qu’elle soit sortie de sa grotte'; f(q); };
  const levels = (f: (l: number, max: number) => number) => { for (const u of UPGRADES) g.upg[u.id] = Math.max(0, Math.min(u.max, f(g.upg[u.id], u.max))); g.colony.sync(); };
  const level = (l: number) => { g.upg[up] = Math.max(0, Math.min(UPG[up].max, l)); g.colony.sync(); };
  const restore = () => {
    const s = kept(); if (!s) return 'Aucune partie mise de côté';
    if (app.net) return 'Quitte d’abord la partie à plusieurs';
    const { name, color } = g.player; g.reset(name, color); if (!g.load(s.s)) return 'Partie mise de côté illisible';
    g.events.length = 0; g.savedAt = 0; app['refreshWorld'](); app.save(); store.set(KEEP, 'null'); return 'Partie d’avant les essais retrouvée';
  };

  // ───── Le panneau ─────
  sec('Argent', [B('+10 k', () => { g.money += 1e4; }), B('+1 M', () => { g.money += 1e6; }), B('+1 Md', () => { g.money += 1e9; }), B('+1000 Md', () => { g.money += 1e12; }), B('À zéro', () => { g.money = 0; })],
    [B('+10 gelées royales', () => { M.jelly += 10; }), B('Remplir le sac', () => { const p = g.player, n = g.stats().cap - p.bag, c = g.cakes[k]; if (n <= 0) return 'Sac déjà plein'; p.bag += n; p.bagV += n * c.vm; p.bagC[k] += n; })]);
  const lvl = el('span'); marks.push(() => set(lvl, `${g.upg[up]} / ${UPG[up].max}`));
  sec('Améliorations', [pick(UPGRADES.map(u => [u.id, u.name]), v => { up = v; }), lvl], [B('−1', () => level(g.upg[up] - 1)), B('+1', () => level(g.upg[up] + 1)), B('Au maximum', () => level(99)), B('Tout +3', () => levels(l => l + 3)), B('Tout au maximum', () => levels((_, m) => m)), B('Tout à zéro', () => levels(() => 0), 'bad')]);
  sec('Gâteau', [pick(g.cakes.map((K, i) => [String(i), `${i + 1} · ${K.theme.name}`]), v => { k = +v; })],
    [B('Débloquer', () => { if (cake().unlocked) return 'Déjà débloqué'; open(k); }), B('Tout débloquer', () => open(g.cakes.length - 1)), B('Rapporter sa fève', need(() => { if (cake().found) return 'Fève déjà rapportée'; open(k); bring(k); }))],
    [B('Signaler la fève', need(() => { const K = cake(); if (K.found || K.feve < 0) return 'Sa fève est déjà sortie'; K.feveHint = true; g.emit({ type: 'feveHint', cake: k, text: 'scent', pos: K.wpos(K.feve) }); })),
      B('Poser la fève devant moi', need(() => { const K = cake(), p = g.player.pos, a = app.player.yaw; if (K.found) return 'Fève déjà rapportée'; if (g.feveObj && g.feveObj.cake !== k) return 'Une autre fève est déjà sortie'; K.feve = -1; g.feveObj = { cake: k, pos: v3(p.x + Math.sin(a) * 1.6, p.y + 0.6, p.z + Math.cos(a) * 1.6), vy: 0, carried: false, by: 0 }; }))],
    [B('Croquer 10 %', need(() => eat(0.1))), B('Tout manger', need(() => eat(1))), B('Enrager', need(() => { if (cake().enraged) return 'Déjà enragées'; cake().rage(); })), B('Éboulement', need(collapse)), B('Remettre à neuf', renew)]);
  sec('Araignées', [B('Raid', () => raid(0)), B('Gros raid', () => raid(24)), B('Raid annoncé (14 s)', () => { if (!W.on) return 'Débloque d’abord le gâteau 2'; W.warned = false; W.next = 13.9; })],
    [B('Voleuse', foe('scout')), B('Tisseuse', foe('weaver')), B('Brute', foe('brute')), B('Tuer tout', () => { for (const f of [...W.foes]) if (f.kind !== 'boss' && f.alive) { if (f.out) W.hit(f, 1e15, 'guard'); else W.foes.splice(W.foes.indexOf(f), 1); } })],
    [onOff('Pas de raids', () => calm, () => { calm = !calm; }), B('Engluer mes machines', () => { const l = g.factory.list.filter(b => b.type !== 'belt').slice(0, 4); if (!l.length) return 'Aucune machine posée'; for (const b of l) { b.web = 30; g.emit({ type: 'webbed', n: b.id, pos: v3(b.cx, 1, b.cz) }); } })]);
  sec('Arachna', [B('Lancer le boss', () => { noBoss(); W.boss = 1; W.bossT = 4; g.emit({ type: 'bossWarn', n: 4 }); }), B('Vie à 30 % (rage)', queen(q => { q.hp = Math.min(q.hp, q.max * 0.29); })), B('L’essouffler', queen(q => { q.state = 'tired'; q.t = 0; })), B('La vaincre', queen(q => { W.hit(q, 1e15, 'me'); })), B('La renvoyer', noBoss)]);
  sec('Ma fourmi', [onOff('Vie infinie', () => immortal, () => { immortal = !immortal; }), B('Soigner', () => { const p = g.player; p.hp = p.maxHp; p.ko = p.slow = 0; }), B('−1 cœur', () => { W['strikePlayer'](Object.assign(g.player, { inv: 0 }), { ...g.player.pos, x: g.player.pos.x + 1 }, 1); }), B('Engluer', () => { g.player.slow = 5; })]);
  sec('Aller à', [B('Nid', () => go(...at(g.landing(-1)))), B('Gestionnaire', () => go(MANAGER.x, MANAGER.z - 2.8)), B('Terrier', () => go(BURROWS[1].x - 7, BURROWS[1].z)), B('Grotte', () => go(CAVE.x, CAVE.z - 13))],
    [B('Bourdon du gâteau', () => go(...at(g.landing(k)))), B('Dessus du gâteau', need(() => go(cake().cx, cake().cz, LAYERS + 1)))]);
  sec('Événements', [B('Coccinelle dorée', () => { M.spawnLady(); }), B('L’attraper', () => { if (!M.lady) return 'Pas de coccinelle en vol'; M.catchLady(); }), B('Frénésie ×3', () => { M.frenzy = 30; }), B('Goûter ×2', () => { M.boost = M.boost > 0 ? 0 : BOOST_TIME; })],
    [B('Objectif suivant', () => { const q = GOALS[M.goal]; if (!q) return 'Tous les objectifs sont passés'; M.goal++; g.money += q.reward * M.costMul; g.emit({ type: 'goal', text: q.text, value: q.reward * M.costMul }); }), B('Miettes au sol', () => { const p = g.player.pos; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.spill(v3(p.x + Math.sin(a) * 4, p.y + 2, p.z + Math.cos(a) * 4), 40, k, 5); } }), B('Retour d’absence', () => { app.hud.win.away = { v: Math.max(1000, g.passive * 3600), s: 3600, full: false }; app.hud.win.open('away'); }), B('Écran de fin', () => { app.epilogue(); })]);
  sec('Pique-niques', [B('Pique-nique suivant', () => { if (app.net) return 'Quitte d’abord la partie à plusieurs'; app.newPicnic(MOODS[M.picnic % MOODS.length].id); }), B('Bonus permanents +1', () => { for (const p of PERKS) M.perks[p.id] = Math.min(p.max, M.perks[p.id] + 1); }), B('Bonus à zéro', () => { for (const p of PERKS) M.perks[p.id] = 0; }, 'bad')]);
  sec('Jeu', [1, 2, 5, 20].map(n => onOff(`×${n}`, () => app.simSpeed === n, () => { app.simSpeed = n; }, false)).concat(onOff('Cacher l’interface', () => bare, () => { bare = !bare; document.getElementById('ui')!.style.visibility = bare ? 'hidden' : ''; }, false)),
    ['basse', 'moyenne', 'haute'].map((n, i) => onOff(`Qualité ${n}`, () => settings.quality === i, () => { settings.auto = false; settings.quality = i; saveSettings(); app['applyQuality'](); }, false)),
    [onOff('Images par seconde', () => !!settings.showFps, () => { app['action']('fps'); }, false), B('Fausses pubs (recharge)', () => { app.save(); location.search = '?fakesdk'; }, '', false)]);
  const back = el('span'); marks.push(() => { const s = kept(); set(back, s ? `Mise de côté le ${new Date(s.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Mise de côté au premier essai'); });
  sec('Ma partie', [back], [B('Mettre de côté maintenant', () => { keep(); return 'Partie mise de côté'; }, '', false), sure('Revenir à cette partie', restore)]);

  const close = el<'button'>('button', '✕'); close.type = 'button'; close.addEventListener('click', () => { close.blur(); show(false); });
  root.append(el('header', el('b', 'Essais · F9'), close), state, says, body);
  for (const n of ['wheel', 'pointerdown']) root.addEventListener(n, e => e.stopPropagation());
  document.body.append(root);

  function refresh() {
    if (root.hidden) return;
    const s = (t: number) => (t >= 60 ? `${Math.floor(t / 60)} min ${Math.floor(t % 60)} s` : `${Math.ceil(t)} s`), q = W.queen, n = W.foes.filter(f => f.alive && f.kind !== 'boss').length;
    set(state, [`${fmt(g.money)} pièces · ${fmt(g.income())}/s · ${M.jelly} gelée(s) · ${g.crowns} fève(s)`,
      `Raid : ${n ? `${n} araignée(s) dehors` : calm ? 'coupés' : W.boss === 1 ? 'suspendus par Arachna' : W.on ? `dans ${s(W.next)}` : 'pas avant le gâteau 2'}`,
      `Arachna : ${q ? `${Math.ceil((100 * q.hp) / q.max)} % de vie` : ['absente', `arrive dans ${s(Math.max(0, W.bossT))}`, 'vaincue'][W.boss]}`].join('\n'));
    for (const f of marks) f();
  }
  function show(on: boolean) { root.hidden = !on; if (on) { app.input.capture(false); app.player.biteHeld = false; refresh(); } }
  window.addEventListener('keydown', e => { if (e.code !== 'F9' || e.repeat) return; e.preventDefault(); if (root.hidden && !app.started) return; show(!!root.hidden); });
  setInterval(refresh, 250);
  // à chaque image : ce que les interrupteurs maintiennent
  return () => {
    if (!app.started && !root.hidden) show(false);
    if (immortal) { g.player.hp = g.player.maxHp; g.player.ko = 0; }
    if (calm) { W.next = Math.max(W.next, 60); W.loneT = Math.max(W.loneT, 60); }
  };
}
