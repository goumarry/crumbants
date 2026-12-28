// ─────────────────────────────────────────────────────────────
// Assemblage du jeu : chargement, boucle (simulation à 20 Hz, image à
// la fréquence de l'écran), sauvegarde, adaptation à la machine.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { BEES, BEE_TALK_R, FEVE_R, MANAGER, MANAGER_TALK_R, TICK } from './core/cfg';
import { F, P, T } from './core/lang';
import { isMuted, play, setMuted, unlockAudio, updateAudio } from './core/audio';
import { keyName, moveKeys } from './core/lang';
import { crazy, store } from './core/crazy';
import { Breaks } from './breaks';
import { saveSettings, settings } from './core/settings';
import { handleEvents } from './events';
import { Input, type Action } from './input';
import { BuildController, type Mode } from './player/build';
import { CameraRig } from './player/camera';
import { Physics } from './player/physics';
import { PlayerController } from './player/player';
import { AntSwarm, WorkersView } from './render/ants';
import { BattleView } from './render/battle';
import { BuildingsView } from './render/buildings';
import { ChunksView } from './render/chunks';
import { LifeView } from './render/life';
import { MatesView } from './render/mates';
import { TaxiView } from './render/taxi';
import { Zones } from './render/zones';
import { tint } from './render/ants';
import { CakeView, mesherIdle, startMesher } from './render/cakeview';
import { Effects } from './render/effects';
import { Engine, U, markShadows, setDusk, setQuality, type Quality } from './render/gfx';
import { MANAGER_HINT, ManagerView } from './render/manager';
import { loadModels } from './render/models';
import { buildProps } from './render/props';
import { buildSky } from './render/sky';
import { SweetsView } from './render/sweets';
import { Toppings } from './render/toppings';
import { World } from './render/world';
import { BUILD_ORDER, CAKE_R } from './core/cfg';
import { GameState } from './sim/game';
import { Hud, fitUi, type SideId } from './ui/hud';
import { Menus } from './ui/menus';
import { Touch, buzz, goFull, isTouch } from './ui/touch';
import { clamp, dist3, type V3 } from './core/math';
import { MOODS, guide } from './sim/meta';
import { iconUrl } from './ui/dom';
import type { NetError, Session } from './net/link';

const SAVE = 'crumbants.save', MODES: Mode[] = ['harvest', ...BUILD_ORDER, 'demolish'];
const idle = () => new Promise<void>(r => setTimeout(r));

export class App {
  readonly game = new GameState();
  readonly world: World; readonly cakes: CakeView[]; readonly toppings: Toppings[]; readonly swarm: AntSwarm; readonly workers: WorkersView; readonly buildings: BuildingsView; readonly fx: Effects; readonly manager: ManagerView;
  readonly battle: BattleView; readonly chunks: ChunksView; readonly life: LifeView; readonly mates: MatesView; readonly sweets: SweetsView;
  readonly taxi: TaxiView; readonly zones: Zones; readonly breaks: Breaks;
  net: Session | null = null;
  readonly touch: Touch; private pinT = 0;
  readonly input: Input; readonly phys: Physics; readonly player: PlayerController; readonly cam: CameraRig; readonly build: BuildController; readonly hud: Hud; readonly menus: Menus;
  time = 0; cpu = 0; frame = 0; simSpeed = 1; paused = false; collapseSeen = false;
  onFrame: (() => void) | null = null; intro = 0;
  private acc = 0; private last = 0; private saveT = 0; private titleT = 0; private padHeld = false; private wantLock = false; private dusk = 0; private endT = 0; private dayT = 0; private fireT = 0;

  static async create(canvas: HTMLCanvasElement, sdk: Promise<void>, progress: (f: number) => void) {
    const e = new Engine(canvas);
    if (settings.auto) settings.quality = guessQuality(e.renderer);
    setQuality(settings.quality as Quality); e.applyQuality();
    await Promise.all([loadModels(f => progress(f * 0.5)), startMesher(), sdk]);
    progress(0.55); await idle();
    buildProps(); progress(0.65); await idle();
    const a = new App(e);
    progress(0.75); await idle();
    // les programmes de la carte graphique sont préparés avant la première image : pas d'à-coup en jeu
    await e.renderer.compileAsync(e.scene, e.camera); e.post.warm(e.renderer); progress(0.9);
    const t0 = performance.now(); while (!mesherIdle() && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 15));
    // une nouvelle venue est en jeu tout de suite ; une habituée retrouve sa colonie à l'écran titre
    if (crazy.invited || a.menus.hasSave) a.menus.show('title'); else { a.menus.show(null); a.start(true, crazy.user?.username ?? 'Fourmi', 0); }
    for (let i = 0; i < 3; i++) { a.step(1 / 60); await idle(); }
    progress(1); crazy.loadingStop();
    a.last = performance.now(); requestAnimationFrame(a.loop); a.arrive();
    return a;
  }

  private constructor(readonly engine: Engine) {
    const e = engine, g = this.game, ui = document.getElementById('ui')!;
    const hasSave = this.load();
    buildSky(e.renderer, e.scene);
    this.world = new World(e.scene, g); this.world.update();
    this.swarm = new AntSwarm(e.scene); this.workers = new WorkersView(g, this.swarm); this.buildings = new BuildingsView(g, e.scene, this.world, this.swarm); this.manager = new ManagerView(e.scene);
    this.fx = new Effects(g, e.scene, ui); this.battle = new BattleView(g, e.scene, this.swarm); this.chunks = new ChunksView(g, e.scene); this.life = new LifeView(e.scene); this.sweets = new SweetsView(g, e.scene, (p, k) => this.fx.sparkle(p, tint(k === 1 ? '#ff9db0' : '#ffe08a'), k === 3 ? 7 : 3, 0.35)); this.mates = new MatesView(g, this.swarm, ui); this.taxi = new TaxiView(e.scene, g); this.zones = new Zones(e.scene, (p, n) => this.fx.burst(p, tint('#6b4a33'), n, 0.9));
    this.fx.carrier = id => (id === g.player.id ? { p: this.player.disp, q: this.player.orient } : this.mates.pose(id));
    this.toppings = g.cakes.map(K => new Toppings(K, e.scene, (p, c) => { this.fx.burst(p, c, 18, 1.2); play('munch', -2); }));
    this.cakes = g.cakes.map(K => new CakeView(K, e.scene));
    this.input = new Input(e.renderer.domElement); this.phys = new Physics(g, this.cakes);
    this.player = new PlayerController(g, this.phys, this.input);
    this.cam = new CameraRig(e.camera, g, this.player, this.phys, this.input, e.scene); this.cam.sensitivity = settings.sensitivity;
    this.build = new BuildController(g, e.scene, e.camera);
    this.hud = new Hud(g, ui); this.menus = new Menus(g, ui, hasSave);
    const { build, hud, cam, player } = this, small = () => build.mode === 'belt' || build.mode === 'demolish';
    this.touch = new Touch(this.input, hud.root, hud.root, e.renderer.domElement, {
      playing: () => this.started && !this.menus.open && !hud.panelOpen, mode: () => build.mode, fp: () => cam.fp,
      look: (dx, dy) => cam.touchLook(dx, dy), zoom: k => cam.zoom(k), bite: on => { player.biteHeld = on; }, act: a => this.action(a),
      tap: (x, y) => { const c = build.cellAt(x, y), b = c && g.factory.at(c.x, c.z); if (b) { build.pin = c; this.pinT = 4; } else { this.pinT = 0; player.tap(x, y); } },
      buildStart: (x, y) => { build.pin = build.cellAt(x, y); if (small()) { build.update(x, y, true); build.press(); buzz(6); } },
      buildMove: (x, y) => { build.pin = build.cellAt(x, y); if (small()) build.update(x, y, true); },
      buildEnd: () => { if (build.dragging) build.release(); }, buildOk: () => { const n = g.factory.version; build.update(0, 0, true); build.press(); build.release(); if (g.factory.version !== n) buzz([10, 30, 14]); },
      stopBuild: () => { this.setMode('harvest'); this.touch.openTools(false); },
    });
    this.breaks = new Breaks(this); this.wire();
  }

  private wire() {
    const { input, hud, menus, build, cam, engine, game: g } = this;
    input.onAction = a => this.action(a); input.onGesture = unlockAudio;
    input.onKeysLearnt = () => { hud.refreshKeys(); menus.refreshKeys(); };
    this.player.onJump = () => play('jump', -9); this.player.onStep = () => play('step', this.player.underground ? -17 : -20); this.player.onLand = v => play('step', -14 + Math.min(8, v / 2), 0.7);
    build.onMessage = s => hud.feed(s, '#ffcf9a', 'warn');
    hud.onTool = m => this.setMode(m); hud.onSide = s => this.sideAction(s);
    hud.win.onChange = open => { if (open) { this.wantLock = input.captured; input.capture(false); this.player.biteHeld = false; build.release(); } else if (this.wantLock && cam.fp) input.capture(true); };
    menus.onStart = (fresh, name, color) => this.start(fresh, name, color);
    menus.onPause = on => { this.paused = on && !this.net; if (on) { input.capture(false); this.save(); } this.player.biteHeld = false; };
    menus.onTitle = () => { this.save(); this.leaveCoop(); menus.hasSave = true; this.paused = false; hud.win.close(); cam.setView('near'); build.mode = 'harvest'; hud.clearMessages(); menus.show('title'); };
    menus.onQuality = () => this.applyQuality();
    menus.net = () => this.net; menus.onHost = () => this.hostCoop(); menus.onJoin = (code, name, color) => this.joinCoop(code, name, color); menus.onLeave = () => { const guest = !!this.net?.guest; this.leaveCoop(); if (guest) this.backHome(T('Tu as quitté la partie')); };
    menus.onEnding = royal => { cam.override = null; menus.show(null); cam.snap(); if (royal) hud.win.open('royal'); };
    hud.win.onPicnic = m => this.newPicnic(m); hud.win.isGuest = () => !!this.net?.guest;
    hud.win.onFly = k => this.fly(k); hud.win.onReward = w => this.breaks.reward(w); menus.onHelp = () => hud.win.open('help');
    this.player.onRide = end => { if (end) { play('step', -4, 0.7); cam.shake(0.25); this.fx.burst({ ...g.player.pos }, SAND, 14, 1); } else play('wings', 6); };
    crazy.onUser = u => { if (u && g.player.name === 'Fourmi' && !this.net) g.player.name = u.username; if (menus.screen === 'title') menus.show('title'); };
    crazy.onJoinRoom(code => { void this.accept(code); });
    hud.onPause = () => this.action('cancel'); hud.onUse = () => this.action('interact');
    const resize = () => { fitUi(); engine.resize(); this.touch.resized(); };
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); this.last = performance.now(); });
    addEventListener('pagehide', () => this.save());
    const c = engine.renderer.domElement;
    c.addEventListener('webglcontextrestored', () => { engine.applyQuality(); markShadows(); });
  }
  get awake() { return this.game.cakes[1].unlocked; }
  get nearManager() { const p = this.game.player.pos; return Math.hypot(p.x - MANAGER.x, p.z - MANAGER.z) <= MANAGER_TALK_R; }
  // le bourdon à qui l'on peut parler (0 : celui du nid), ou -1
  get nearBee() { const p = this.game.player.pos; return this.player.ride || p.y > 3 || p.y < -0.5 ? -1 : BEES.findIndex(b => Math.hypot(p.x - b.x, p.z - b.z) <= BEE_TALK_R); }
  private applyQuality() { setQuality(settings.quality as Quality); this.engine.scale = 1; this.engine.applyQuality(); this.world.rebuildGrass(); }

  // ───── Commandes ─────
  setMode(m: Mode) {
    const { build, cam } = this; if (cam.fp && m !== 'harvest') cam.setView('near'); build.setMode(m); this.pinT = 0;
    if (!this.touch.on) return;
    // au doigt : vue de haut pour bâtir, le bâtiment apparaît devant la fourmi
    if (build.building) { if (cam.view === 'near') cam.setView('wide'); const p = this.game.player.pos, y = cam.moveYaw; build.pin ??= { x: Math.floor(p.x - Math.sin(y) * 5), z: Math.floor(p.z - Math.cos(y) * 5) }; } else { build.pin = null; if (cam.view === 'wide') cam.setView('near'); }
  }
  private sideAction(s: SideId) {
    if (s === 'xray') { this.hud.feed(T(this.fx.cycleXray()), '#fff', 'eye'); this.hud.setSide('xray', this.fx.xray !== 0); }
    else if (s === 'sound') { setMuted(!isMuted()); this.hud.feed(T(isMuted() ? 'Son coupé' : 'Son activé'), '#fff', isMuted() ? 'mute' : 'sound'); }
    else if (s === 'menu') this.action('cancel');
    else if (s === 'cakes' && !this.awake) this.hud.feed(T('Rapporte d’abord la fève de ce gâteau : les autres sont sous cloche'), '#ffe39a', 'feve_hunt');
    else if (s === 'coop') { if (crazy.offline) return; this.hud.win.close(); this.player.biteHeld = false; this.input.capture(false); this.menus.openCoop('game'); }
    else this.hud.win.toggle(s);
  }
  // le taxi bourdon : -1 pour le nid
  private fly(k: number) { const g = this.game; if (!g.upg.taxi || this.player.ride || g.player.ko > 0 || (g.feveObj?.carried && g.feveObj.by === g.player.id)) return; if (this.build.building) this.setMode('harvest'); if (this.cam.fp) this.cam.setView('near'); if (!this.player.fly(g.landing(k))) { play('error'); this.hud.feed(T('Le bourdon ne peut pas décoller d’ici : sors à l’air libre'), '#ffcf9a', 'taxi'); } }
  private action(a: Action) {
    const { hud, menus, build, cam, player, input } = this;
    if (a === 'release') { player.biteHeld = false; if (build.dragging && !input.overUi) build.update(input.mx, input.my, true); build.release(); return; }
    if (a === 'fps') { settings.showFps = !settings.showFps; saveSettings(); menus.syncFps(); return; }
    if (a === 'cancel') {
      if (this.breaks.busy || !this.started && menus.screen !== 'coop' && menus.screen !== 'options') return;
      if (menus.open) menus.escape();
      else if (hud.panelOpen) hud.win.close();
      else if (build.building) build.setMode('harvest');
      else if (input.captured) input.capture(false);
      else if (!input.justReleased) menus.escape();
      return;
    }
    if (menus.open || this.breaks.busy || (player.ride && a !== 'mute')) return;
    switch (a) {
      case 'bite':
        if (hud.panelOpen) return;
        if (cam.fp && !input.captured) { input.capture(true); return; }
        if (build.building && !cam.fp) build.press(); else player.biteHeld = true;
        break;
      case 'shop': case 'prices': case 'help': case 'goals': case 'cakes': case 'royal': case 'coop': this.sideAction(a); break;
      case 'xray': this.sideAction('xray'); break;
      case 'mute': this.sideAction('sound'); break;
      case 'view': if (!hud.panelOpen) cam.cycle(); break;
      case 'interact': this.interact(); break;
      case 'rotate': { if (hud.panelOpen || cam.fp) break; const id = build.rotate(); if (id !== null) this.buildings.flashArrows(id); break; }
      default: if (a.startsWith('tool') && !hud.panelOpen) this.setMode(MODES[+a.slice(4) - 1]);
    }
  }
  private interact() {
    const { hud, game } = this;
    if (hud.win.tab === 'cakes' || hud.win.tab === 'taxi') { hud.win.close(); return; }
    if (hud.panelOpen) return;
    if (this.nearManager && !(game.feveObj && !game.feveObj.carried)) {
      if (this.awake) hud.win.open('cakes'); else hud.feed(T('Elle dort profondément… Rapporte la fève du gâteau 1 pour la réveiller.'), '#e9e4ff', 'manager');
      return;
    }
    const bee = this.nearBee;
    if (bee >= 0 && !(game.feveObj && !game.feveObj.carried)) {
      if (!this.awake) hud.feed(T('Il dort… Rapporte la fève du gâteau 1 pour le réveiller.'), '#fff0b8', 'taxi');
      else if (!game.cakes[bee].unlocked) hud.feed(T('Il dort tant que son gâteau est sous cloche.'), '#fff0b8', 'taxi');
      else { play('wings', 2); hud.win.stand = bee; hud.win.open('taxi'); }
      return;
    }
    const web = this.nearWeb(); if (web) { game.factory.tear(web); player_bite(this.player); play('web', -4, 1.3); this.fx.sparkle({ x: web.cx, y: 1.2, z: web.cz }, SILK, 14, 0.7); return; }
    const o = game.feveObj;
    if (o && !o.carried && dist3(o.pos, game.player.pos) <= FEVE_R) game.pickupFeve();
  }

  private nearWeb() { const p = this.game.player.pos; return this.game.factory.webbed(p, 4.5); }

  // ───── Partie ─────
  private load() {
    const best = store.get(SAVE);
    if (!best) return false;
    if (this.game.load(best)) return true;
    store.set(SAVE + '.illisible', best); // gardée au cas où
    return false;
  }
  save() { if (!this.started || this.net?.guest) return; this.saveT = 0; store.set(SAVE, this.game.serialize()); }
  started = false;
  // invitation, partie à plusieurs immédiate : ce que le site a demandé en ouvrant le jeu
  private arrive() { if (crazy.invited) void this.accept(crazy.invited); else if (crazy.instant && !crazy.offline) { if (!this.started) this.start(false, this.game.player.name, this.game.player.color); void this.hostCoop().catch(() => {}); } }
  private async accept(code: string) {
    const p = this.game.player; if (this.net?.code === code || crazy.offline) return; if (this.net) { const guest = !!this.net.guest; this.leaveCoop(); if (guest) this.backHome(''); }
    this.hud.win.close(); this.menus.wait(T('Tu rejoins la colonie de ton amie…'));
    try { await this.joinCoop(code, crazy.user?.username ?? p.name, p.color); } catch (e) { this.menus.notice = T(NET_MSG[(e as Error).message as NetError] ?? NET_MSG.network); if (this.started) { this.menus.show(null); this.hud.feed(this.menus.notice, '#ffb0a0', 'warn'); this.menus.notice = ''; } else this.menus.show('title'); }
  }
  start(fresh: boolean, name: string, color: number) {
    const g = this.game, { hud } = this; goFull();
    if (fresh && (g.crumbsEaten > 0 || g.earned > 0 || g.factory.machines || g.crowns > 0 || this.menus.hasSave)) {
      g.reset(name, color);
      this.refreshWorld();
    }
    g.player.name = name; g.player.color = color;
    this.started = true; this.paused = false; this.collapseSeen = false;
    this.cam.override = null; this.cam.setView('near'); this.cam.snap(); hud.restart(); this.walked = 0; this.from = { ...g.player.pos };
    const novice = !g.crowns && g.earned < 1 && !g.meta.picnic; this.intro = novice ? 3.2 : 0;
    const who = name === 'Fourmi' ? T('Fourmi') : name;
    if (novice) hud.banner('Crumbants', T('Une fève se cache dans ce gâteau. À table !'), 3); else hud.banner('Crumbants', !fresh ? `${F('Bon retour, {0} !', who)} ${P(g.crowns, '{0} fève trouvée', '{0} fèves trouvées')}` : F('Bienvenue, {0} ! Croque le gâteau, vends au nid, trouve la fève', who), 4);
    // pendant l'absence, la colonie a continué au ralenti
    if (!fresh && g.savedAt) { const w = g.meta.away((Date.now() - g.savedAt) / 1000); if (w) { g.money += w.v; hud.win.away = w; hud.win.open('away'); } }
    const back = g.factory.refunded.length; if (back) { hud.feed(P(back, 'Le décor a changé : {0} bâtiment remboursé', 'Le décor a changé : {0} bâtiments remboursés'), '#ffe39a', 'coin'); g.factory.refunded.length = 0; }
    g.savedAt = 0; g.meta.checkDay();
    this.save(); this.breaks.reset();
  }
  private walked = 0; private from: V3 = { x: 0, y: 0, z: 0 };
  // la partie a changé d'un coup (nouvelle, chargée, reçue) : les vues repartent de son état
  private refreshWorld() {
    this.world.syncCloches(); for (const t of this.toppings) t.reset(); for (const c of this.cakes) c.rebuildAll();
    this.player.teleport(this.game.player.pos); this.player.stunT = 0; this.player.ride = null; this.zones.clear(); this.cam.snap(); this.build.mode = 'harvest'; this.hud.restart();
  }
  epilogue() { this.endT = 4.5; this.build.setMode('harvest'); this.hud.win.close(); this.save(); }
  newPicnic(mood: string) {
    const g = this.game, j = g.nextPicnic(mood), m = MOODS.find(o => o.id === mood);
    this.net?.host?.resync(); this.refreshWorld(); this.hud.win.close(); this.collapseSeen = false;
    play('fanfare'); this.hud.banner(F('Pique-nique n°{0}', g.meta.picnic + 1), `${m ? T(m.name) + ' · ' : ''}${F('+{0} gelée royale', j)}`, 5, m?.icon ?? 'picnic');
    this.save(); this.breaks.pause(6);
  }

  // ───── Coop ─────
  private async hostCoop() {
    const { Session } = await import('./net/link');
    if (this.net) return;
    const s = await Session.create(this.game); this.net = s; this.paused = false;
    const h = s.host!, room = () => crazy.room(s.code, h.seats.size < 3); room(); h.onJoin = p => { room(); play('pickup'); this.hud.toast(T('Coop'), F('{0} arrive !', p.name === 'Fourmi' ? T('Fourmi') : p.name), '', 'coop'); this.menus.syncCoop(); };
    h.onLeave = p => { room(); this.hud.feed(F('{0} est partie', p.name === 'Fourmi' ? T('Fourmi') : p.name), '#ffcf9a', 'coop'); this.menus.syncCoop(); };
    if (!this.started) this.start(!this.menus.hasSave, this.game.player.name, this.game.player.color);
  }
  private async joinCoop(code: string, name: string, color: number) {
    const { Session } = await import('./net/link');
    this.save(); const g = this.game; g.player.name = name; g.player.color = color;
    const s = await Session.join(g, code); this.net = s; crazy.room(s.code, false);
    s.onEnd = why => { this.net = null; crazy.room('', false); this.backHome(T(NET_MSG[why])); }; s.onSync = () => { this.refreshWorld(); play('fanfare'); this.hud.banner(T('Nouveau pique-nique'), T('On remet la nappe !'), 4, 'picnic'); };
    this.started = true; this.paused = false; this.cam.override = null; this.cam.setView('near'); this.refreshWorld(); this.menus.show(null);
    this.hud.banner(T('Bienvenue dans la colonie !'), T('Vous partagez les pièces, les gâteaux et les ennuis'), 4, 'coop');
  }
  private leaveCoop() { const s = this.net; this.net = null; s?.close(); if (s) crazy.room('', false); this.menus.syncCoop(); }
  // fin d'une partie chez quelqu'un d'autre : on retrouve la sienne
  private backHome(why: string) {
    const g = this.game, { name, color } = g.player; this.started = false;
    g.reset(name, color); g.player.id = 0; const had = this.load(); g.events.length = 0;
    this.hud.win.close(); this.hud.clearMessages(); this.refreshWorld(); this.menus.hasSave = had; this.menus.notice = why; this.menus.show('title');
  }

  // ───── Boucle ─────
  private loop = (now: number) => {
    requestAnimationFrame(this.loop);
    const ms = now - this.last; this.last = now;
    const t0 = performance.now();
    this.step(Math.min(0.1, Math.max(0.0005, ms / 1000)));
    this.cpu += (performance.now() - t0 - this.cpu) * 0.05;
    this.adapt(ms);
  };
  step(dt: number) {
    const { game: g, engine: e, input, player, cam, build, hud, menus, fx } = this;
    const guest = this.net?.guest ?? null, W = g.war;
    this.frame++;
    const frozen = this.paused || (this.breaks.busy && !this.net);
    if (!frozen) { this.time += dt; this.acc = Math.min(this.acc + dt * this.simSpeed, 0.5 * this.simSpeed); while (this.acc >= TICK) { if (guest) guest.tick(TICK); else g.tick(TICK); this.acc -= TICK; } }
    const alpha = this.acc / TICK, seen = guest ? guest.alpha : alpha, idt = frozen ? 0 : dt;
    input.poll(dt);
    const active = !menus.open && !hud.panelOpen && !this.breaks.busy; this.breaks.update(dt);
    crazy.gameplay(this.started && !menus.open && !this.breaks.busy);
    player.locked = !active; cam.sensitivity = settings.sensitivity;
    if (input.padBite && active) { player.biteHeld = true; this.padHeld = true; } else if (this.padHeld) { player.biteHeld = false; this.padHeld = false; }
    if (menus.screen === 'title' || (menus.open && !this.started)) {
      // plan de cinéma : on tourne lentement autour de la galette
      this.titleT += dt; const a = 0.45 + 0.85 * Math.sin(this.titleT * 0.045), y = 25 + 4 * Math.sin(this.titleT * 0.06);
      cam.override = { pos: new THREE.Vector3(Math.sin(a) * 68, y, Math.cos(a) * 68), look: new THREE.Vector3(Math.sin(a + 0.5) * 8, 5, Math.cos(a + 0.5) * 8) };
    }
    if (menus.screen === 'ending') {
      // épilogue : la caméra tourne autour du nid en fête, entre le gâteau et la grotte
      this.titleT += dt; const a = this.titleT * 0.16; cam.override = { pos: new THREE.Vector3(0.5 + Math.sin(a) * 19, 8 + 2 * Math.sin(a * 0.7), 55.5 + Math.cos(a) * 11.5), look: new THREE.Vector3(0.5, 3.2, 55.5) };
      if ((this.fireT -= dt) <= 0) { this.fireT = 0.35 + 0.5 * Math.random(); const q = Math.random() * 6.3, l = 4 + 9 * Math.random(); fx.sparkle({ x: 0.5 + Math.sin(q) * l, y: 6 + 5 * Math.random(), z: 55.5 + Math.cos(q) * l }, FIRE[Math.floor(Math.random() * FIRE.length)], 46, 1.7); if (Math.random() < 0.3) play('loose', -12, 0.6 + Math.random()); }
    } else if (this.endT > 0 && (this.endT -= dt) <= 0) { input.capture(false); player.biteHeld = false; menus.show('ending'); }
    if (this.intro > 0) {
      // première seconde : on descend du ciel vers la fourmi, le gâteau géant dans le dos
      this.intro -= dt; const k = clamp(this.intro / 3.2, 0, 1), e2 = k * k * (3 - 2 * k), p = g.player.pos;
      cam.override = this.intro > 0 ? { pos: new THREE.Vector3(p.x + 3.7 + 27.5 * e2, p.y + 2.21 + 23.2 * e2, p.z + 5.18 + 24.1 * e2), look: new THREE.Vector3(p.x - 3 * e2, p.y + 0.5 + 2 * e2, p.z - 26 * e2) } : null;
      if (this.intro > 0 && (input.moveX || input.moveY || player.biteHeld)) this.intro = Math.min(this.intro, 0.35);
    }
    if (idt) player.update(dt);
    const want = menus.screen === 'ending' ? 0.42 : W.queen || (W.boss === 1 && W.bossT < 40) ? 1 : W.active ? 0.5 : 0.34 * clamp(Math.sin(this.time * 0.0105) * 2.2 - 0.9, 0, 1);
    this.dusk += (want - this.dusk) * Math.min(1, dt * 0.35); setDusk(this.dusk);
    const q = W.queen; cam.far = player.ride ? 13 : q && Math.hypot(q.pos.x - g.player.pos.x, q.pos.z - g.player.pos.z) < 34 ? 14 : 0;
    if (!active && !guest) g.player.inv = Math.max(g.player.inv, 0.4); // rien ne la touche pendant qu'elle fait ses achats
    cam.update(frozen ? 0.0001 : dt);
    U.uTime.value = this.time; U.uPlayer.value.copy(player.disp);
    e.camera.updateMatrixWorld();
    const cp = e.camera.position;
    for (const t of this.toppings) t.update(dt, g.player.pos, cp);
    if (active && this.started && !player.ride) { player.updateAim(); player.harvest(dt); }
    const host = this.net?.host; host?.capture(g.events); handleEvents(this);
    host?.me(player.orient, player.stunT, player.bites); host?.update(dt); guest?.update(dt, g.player.pos, player.orient, player.stunT);
    if (guest && guest.alive > 25) { this.leaveCoop(); this.backHome(T(NET_MSG.lost)); return; }
    if ((this.dayT += dt) > 60) { this.dayT = 0; if (this.started && !guest) g.meta.checkDay(); }
    for (const c of this.cakes) c.update();
    const view = !cam.fp && active && this.started && !player.ride, tact = this.touch.on; if (tact) input.overUi = false;
    if (tact && !build.building) { this.pinT -= dt; if (this.pinT <= 0) build.pin = null; } else if (!tact) build.pin = null;
    build.update(input.mx, input.my, view && !input.overUi && !input.right && (!tact || !!build.pin));
    this.buildings.showArrows = build.building && active;
    fx.setAim(view && !build.building && !input.overUi ? player.aim : null);
    this.world.update(idt, cp);
    this.swarm.begin(e.camera); this.swarm.xray = fx.xrayAnts;
    this.workers.update(idt || 0.0001, seen, this.time); this.battle.update(idt || 0.0001, seen, this.time, cp); this.mates.update(dt, this.time, e.camera); this.buildings.update(idt, alpha, this.time, cp); player.draw(this.swarm); this.manager.update(this.swarm, g.player.pos, this.time, this.awake);
    this.swarm.end();
    this.chunks.update(alpha, cp); this.life.update(idt, this.time, cp); this.sweets.update(idt, this.time, cp); this.taxi.update(idt, this.time, player, g.player.pos); this.zones.update(idt, W, g.player.pos);
    fx.update(idt, this.time, e.camera, player.underground && !cam.override);
    e.render(cam.override ? cam.override.look : player.disp, this.time);
    // interface
    document.getElementById('ui')!.classList.toggle('in-menu', menus.open); document.getElementById('ui')!.classList.toggle('fin', menus.screen === 'ending');
    if (!menus.open || menus.screen === 'pause') {
      hud.toolbar(build.mode);
      hud.setTip(view && !input.overUi ? build.tip() : null, input.mx, input.my);
      hud.setCross((cam.fp || input.padAim > 0) && active, !!player.aim?.ok || !!player.foe);
      this.hints(active); hud.update(dt);
      this.touch.update(dt, this.useIcon(active), !!player.foe, g.upg.eng > 0);
    }
    const M = e.camera.matrixWorld.elements, title = menus.screen === 'title' || !this.started;
    updateAudio(dt, { underground: player.underground && !cam.override, mood: title ? 'title' : menus.screen === 'ending' ? 'ending' : W.queen ? 'boss' : W.active ? 'danger' : player.underground ? 'cave' : 'meadow', busy: title ? 0 : Math.min(1, g.factory.list.length / 70), dusk: this.dusk, x: cp.x, y: cp.y, z: cp.z, rx: M[0], rz: M[2] });
    if ((this.saveT += dt) > 30 && !menus.open) this.save();
    this.onFrame?.();
  }

  // ce que ferait le bouton d'action, ici
  private useIcon(active: boolean): string {
    if (!active || this.build.building) return ''; const o = this.game.feveObj, ground = o && !o.carried;
    return this.nearManager && !ground ? iconUrl('manager') : this.nearBee >= 0 && !ground ? iconUrl('taxi') : ground && dist3(o.pos, this.game.player.pos) <= FEVE_R ? iconUrl('feve_found') : this.nearWeb() ? iconUrl('spider') : '';
  }
  private readonly V = new THREE.Vector3();
  screen(p: V3) {
    const v = this.V.set(p.x, p.y, p.z).project(this.engine.camera), back = v.z > 1;
    let x = ((v.x + 1) * innerWidth) / 2, y = ((1 - v.y) * innerHeight) / 2;
    if (back) { x = innerWidth - x; y = innerHeight - y; }
    return { x, y, on: !back && x > 0 && y > 0 && x < innerWidth && y < innerHeight };
  }
  // les tout premiers pas, en images : marcher, croquer, vendre, acheter
  private coach(active: boolean) {
    const g = this.game, { hud } = this, me = g.player.pos, K = g.cakes[0], d = Math.hypot(me.x - K.cx, me.z - K.cz) - CAKE_R, touch = this.touch.on;
    if (!active || g.crowns || g.meta.picnic || g.meta.goal > 3 || this.net?.guest || this.intro > 0) { hud.setCoach(''); return null; }
    this.walked = Math.max(this.walked, Math.hypot(me.x - this.from.x, me.z - this.from.z));
    const at = guide(g), nest = { target: { x: 0.5, y: 3, z: 55.5 }, label: T('La fourmilière'), ic: 'ant' }, edge = d > 3.2 ? { target: { x: K.cx + ((me.x - K.cx) / (d + CAKE_R)) * CAKE_R, y: 7, z: K.cz + ((me.z - K.cz) / (d + CAKE_R)) * CAKE_R }, label: T('Le gâteau'), ic: 'cake' } : null;
    if (at.startsWith('up:')) hud.setCoach('shop', F('Tu as assez de pièces : ouvre la boutique ({0})', touch ? T('Boutique') : keyName('KeyB')));
    else if (this.walked < 2.5) hud.setCoach('move', T(touch ? 'Pose ton pouce à gauche et glisse' : 'Marche vers le gâteau'), touch ? [] : [...moveKeys()]);
    else if (at === 'nest' || g.player.bag >= g.stats().cap) { hud.setCoach('sell', T('Sac plein ! Rapporte-le à la fourmilière')); return nest; }
    else if (g.meta.goal === 0 && d < 5) hud.setCoach('bite', T(touch ? 'Garde Croquer enfoncé' : 'Garde le clic enfoncé sur le gâteau'));
    else hud.setCoach('');
    return at.startsWith('up:') ? null : edge;
  }
  private hints(active: boolean) {
    const { game: g, hud } = this, o = g.feveObj, me = g.player.pos, web = active ? this.nearWeb() : null, silent = (this.net?.guest?.alive ?? 0) > 3, d3 = (p: V3) => Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z), ground = o && !o.carried;
    if (active && this.nearManager && !ground) { const s = this.screen(MANAGER_HINT); hud.worldHint(T(this.awake ? 'Parler à la gestionnaire' : 'Elle dort · rapporte la fève n°1'), s.on ? s : null); }
    else if (active && this.nearBee >= 0 && !ground) { const i = this.nearBee, s = this.screen({ x: BEES[i].x, y: 2.5, z: BEES[i].z }); hud.worldHint(T(!this.awake || !g.cakes[i].unlocked ? 'Le bourdon dort' : 'Parler au bourdon'), s.on ? s : null); }
    else if (active && ground && d3(o.pos) <= FEVE_R) { const s = this.screen({ x: o.pos.x, y: o.pos.y + 1.7, z: o.pos.z }); hud.worldHint(T('Ramasser la fève'), s.on ? s : null); }
    else if (web) { const s = this.screen({ x: web.cx, y: 2.8, z: web.cz }); hud.worldHint(T('Arracher la toile'), s.on ? s : null); }
    else hud.worldHint('', null);
    let target: V3 | null = null, label = '', ic = 'feve_found'; const step = this.coach(active && this.started);
    if (ground) { if (d3(o.pos) > FEVE_R) { target = { x: o.pos.x, y: o.pos.y + 1, z: o.pos.z }; label = `${d3(o.pos).toFixed(0)} m`; } }
    else if (o && o.by === g.player.id) { target = { x: 0.5, y: 3, z: 55.5 }; label = F('Au nid : {0} m', Math.hypot(0.5 - me.x, 55.5 - me.z).toFixed(0)); }
    else { const K = g.feveCake(); if (K?.feveHint && K.feve >= 0) { target = K.wpos(K.feve); target.y += 0.5; label = F('Fève signalée · {0} m', d3(target).toFixed(0)); } else if (this.zones.alert && !g.war.queen) { target = this.zones.alert; const den = g.war.boss === 1; label = T(den ? 'La grotte d’Arachna' : 'Elles sortent d’ici !'); ic = den ? 'boss' : 'spider'; } else if (step) { target = step.target; label = step.label; ic = step.ic; } }
    if (target && active) { const s = this.screen(target); hud.feveIndicator(label, s, s.on, ic); } else hud.feveIndicator('', null, false);
    hud.setHint(silent ? T('L’hôte ne répond plus…') : o?.carried && o.by === g.player.id && !this.nearManager ? T('Rapporte la fève à la fourmilière !') : '');
  }

  // ───── Résolution adaptée : on vise 60 images par seconde ─────
  private readonly slow = { sum: 0, n: 0, good: 0, need: 3, bad: 0 };
  private adapt(ms: number) {
    const s = this.slow, e = this.engine;
    if (ms > 250 || document.hidden) { s.sum = s.n = 0; return; }
    s.sum += ms; s.n++;
    if (s.sum < 1500) return;
    const avg = s.sum / s.n; s.sum = s.n = 0;
    if (avg > 20.5 && this.cpu < avg * 0.7) {
      if (e.scale > 0.56) { if (s.good < 0) s.need = Math.min(40, s.need * 2); s.good = 0; e.scale = Math.max(0.55, e.scale * (avg > 32 ? 0.75 : 0.87)); e.resize(); }
      else if (settings.auto && settings.quality > 0 && ++s.bad >= 2) { settings.quality--; s.bad = 0; this.applyQuality(); }
    } else if (avg < 17.5 && e.scale < 1 && ++s.good >= s.need) { s.good = -2; e.scale = Math.min(1, e.scale + 0.1); e.resize(); } // un ralentissement passager ne laisse pas l'image floue ; si remonter fait ramer, on attend de plus en plus longtemps
  }
}

const SILK = new THREE.Color('#eef2ff'), SAND = new THREE.Color('#d8c2a0'), FIRE = ['#ffd34d', '#ff6f91', '#7ad7ff', '#a6ff8a', '#c79bff', '#ff9b4a'].map(c => new THREE.Color(c));
const player_bite = (p: PlayerController) => { p.bite = 1; };
const NET_MSG: Record<NetError, string> = { network: 'Impossible de joindre le service de mise en relation. Vérifie ta connexion.', notfound: 'Aucune partie avec ce code. Vérifie-le avec ton hôte.', full: 'Cette colonie est complète (4 fourmis maximum).', version: 'Vos jeux n’ont pas la même version : rechargez la page tous les deux.', lost: 'Connexion perdue avec l’hôte.', bye: 'L’hôte a terminé la partie.' };
export { NET_MSG };

function guessQuality(r: THREE.WebGLRenderer): number {
  const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return /swiftshader|llvmpipe|basic render|intel.*(hd|uhd) graphics|mali|adreno|powervr/i.test(name) || isTouch() ? 0 : 1;
}
