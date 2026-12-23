// ─────────────────────────────────────────────────────────────
// Assemblage du jeu : chargement, boucle (simulation à 20 Hz, image à
// la fréquence de l'écran), sauvegarde, adaptation à la machine.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { FEVE_R, MANAGER, MANAGER_TALK_R, TICK } from './core/cfg';
import { F, P, T } from './core/lang';
import { isMuted, play, setMuted, unlockAudio, updateAudio } from './core/audio';
import { crazy, store } from './core/crazy';
import { saveSettings, settings } from './core/settings';
import { handleEvents } from './events';
import { Input, type Action } from './input';
import { BuildController, type Mode } from './player/build';
import { CameraRig } from './player/camera';
import { Physics } from './player/physics';
import { PlayerController } from './player/player';
import { AntSwarm, WorkersView } from './render/ants';
import { BuildingsView } from './render/buildings';
import { CakeView, mesherIdle, startMesher } from './render/cakeview';
import { Effects } from './render/effects';
import { Engine, U, markShadows, setQuality, type Quality } from './render/gfx';
import { MANAGER_HINT, ManagerView } from './render/manager';
import { loadModels } from './render/models';
import { buildProps } from './render/props';
import { buildSky } from './render/sky';
import { Toppings } from './render/toppings';
import { World } from './render/world';
import { BUILD_ORDER } from './core/cfg';
import { GameState } from './sim/game';
import { Hud, fitUi, type SideId } from './ui/hud';
import { Menus } from './ui/menus';
import { dist3, type V3 } from './core/math';

const SAVE = 'crumbants.save', MODES: Mode[] = ['harvest', ...BUILD_ORDER, 'demolish'];
const idle = () => new Promise<void>(r => setTimeout(r));

export class App {
  readonly game = new GameState();
  readonly world: World; readonly cakes: CakeView[]; readonly toppings: Toppings[]; readonly swarm: AntSwarm; readonly workers: WorkersView; readonly buildings: BuildingsView; readonly fx: Effects; readonly manager: ManagerView;
  readonly input: Input; readonly phys: Physics; readonly player: PlayerController; readonly cam: CameraRig; readonly build: BuildController; readonly hud: Hud; readonly menus: Menus;
  time = 0; cpu = 0; frame = 0; simSpeed = 1; paused = false; collapseSeen = false;
  onFrame: (() => void) | null = null;
  private acc = 0; private last = 0; private saveT = 0; private titleT = 0; private padHeld = false; private wantLock = false;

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
    await e.renderer.compileAsync(e.scene, e.camera); progress(0.9);
    const t0 = performance.now(); while (!mesherIdle() && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 15));
    a.menus.show('title');
    for (let i = 0; i < 3; i++) { a.step(1 / 60); await idle(); }
    progress(1);
    a.last = performance.now(); requestAnimationFrame(a.loop);
    return a;
  }

  private constructor(readonly engine: Engine) {
    const e = engine, g = this.game, ui = document.getElementById('ui')!;
    const hasSave = this.load();
    buildSky(e.renderer, e.scene);
    this.world = new World(e.scene, g); this.world.update();
    this.swarm = new AntSwarm(e.scene); this.workers = new WorkersView(g, this.swarm); this.buildings = new BuildingsView(g, e.scene, this.world, this.swarm); this.manager = new ManagerView(e.scene);
    this.fx = new Effects(g, e.scene, ui);
    this.toppings = g.cakes.map(K => new Toppings(K, e.scene, (p, c) => { this.fx.burst(p, c, 18, 1.2); play('crunch', -6); }));
    this.cakes = g.cakes.map(K => new CakeView(K, e.scene));
    this.input = new Input(e.renderer.domElement); this.phys = new Physics(g, this.cakes);
    this.player = new PlayerController(g, this.phys, this.input);
    this.cam = new CameraRig(e.camera, g, this.player, this.phys, this.input, e.scene); this.cam.sensitivity = settings.sensitivity;
    this.build = new BuildController(g, e.scene, e.camera);
    this.hud = new Hud(g, ui); this.menus = new Menus(g, ui, hasSave);
    this.wire();
  }

  private wire() {
    const { input, hud, menus, build, cam, engine } = this;
    input.onAction = a => this.action(a); input.onGesture = unlockAudio;
    input.onKeysLearnt = () => { hud.refreshKeys(); menus.refreshKeys(); };
    this.player.onJump = () => play('jump', -4);
    build.onMessage = s => hud.feed(s, '#ffcf9a', 'warn');
    hud.onTool = m => this.setMode(m); hud.onSide = s => this.sideAction(s);
    hud.win.onChange = open => { if (open) { this.wantLock = input.captured; input.capture(false); this.player.biteHeld = false; build.release(); } else if (this.wantLock && cam.fp) input.capture(true); };
    menus.onStart = (fresh, name, color) => this.start(fresh, name, color);
    menus.onPause = on => { this.paused = on; if (on) { input.capture(false); this.save(); } this.player.biteHeld = false; };
    menus.onTitle = () => { this.save(); menus.hasSave = true; this.paused = false; hud.win.close(); cam.setView('near'); build.mode = 'harvest'; hud.clearMessages(); menus.show('title'); };
    menus.onQuality = () => this.applyQuality();
    const resize = () => { fitUi(); engine.resize(); };
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); this.last = performance.now(); });
    addEventListener('pagehide', () => this.save());
    const c = engine.renderer.domElement;
    c.addEventListener('webglcontextrestored', () => { engine.applyQuality(); markShadows(); });
  }
  get awake() { return this.game.cakes[1].unlocked; }
  get nearManager() { const p = this.game.player.pos; return Math.hypot(p.x - MANAGER.x, p.z - MANAGER.z) <= MANAGER_TALK_R; }
  private applyQuality() { setQuality(settings.quality as Quality); this.engine.scale = 1; this.engine.applyQuality(); this.world.rebuildGrass(); }

  // ───── Commandes ─────
  setMode(m: Mode) { if (this.cam.fp && m !== 'harvest') this.cam.setView('near'); this.build.setMode(m); }
  private sideAction(s: SideId) {
    if (s === 'xray') { this.hud.feed(T(this.fx.cycleXray()), '#fff', 'eye'); this.hud.setSide('xray', this.fx.xray !== 0); }
    else if (s === 'sound') { setMuted(!isMuted()); this.hud.setSide('sound', false, isMuted() ? 'mute' : 'sound'); this.hud.feed(T(isMuted() ? 'Son coupé' : 'Son activé'), '#fff', isMuted() ? 'mute' : 'sound'); }
    else this.hud.win.toggle(s);
  }
  private action(a: Action) {
    const { hud, menus, build, cam, player, input } = this;
    if (a === 'release') { player.biteHeld = false; if (build.dragging && !input.overUi) build.update(input.mx, input.my, true); build.release(); return; }
    if (a === 'fps') { settings.showFps = !settings.showFps; saveSettings(); menus.syncFps(); return; }
    if (a === 'cancel') {
      if (menus.open) menus.escape();
      else if (hud.panelOpen) hud.win.close();
      else if (build.building) build.setMode('harvest');
      else if (input.captured) input.capture(false);
      else if (!input.justReleased) menus.escape();
      return;
    }
    if (menus.open) return;
    switch (a) {
      case 'bite':
        if (hud.panelOpen) return;
        if (cam.fp && !input.captured) { input.capture(true); return; }
        if (build.building && !cam.fp) build.press(); else player.biteHeld = true;
        break;
      case 'shop': case 'prices': case 'help': this.sideAction(a); break;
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
    if (hud.win.tab === 'manager') { hud.win.close(); return; }
    if (hud.panelOpen) return;
    if (this.nearManager && !(game.feveObj && !game.feveObj.carried)) {
      if (this.awake) hud.win.open('manager'); else hud.feed(T('Elle dort profondément… Rapporte la fève du gâteau 1 pour la réveiller.'), '#e9e4ff', 'manager');
      return;
    }
    const o = game.feveObj;
    if (o && !o.carried && dist3(o.pos, game.player.pos) <= FEVE_R) game.pickupFeve();
  }

  // ───── Partie ─────
  private load() {
    let best: string | null = null, bt = -1;
    // la plus avancée des deux : ce navigateur ou le nuage CrazyGames
    for (const s of [store.local(SAVE), store.cloud(SAVE)]) { const t = s ? +(/"time":([\d.]+)/.exec(s)?.[1] ?? -1) : -1; if (s && t > bt) { best = s; bt = t; } }
    if (!best) return false;
    if (this.game.load(best)) return true;
    try { localStorage.setItem(SAVE + '.illisible', best); } catch { /* stockage plein */ } // gardée au cas où
    return false;
  }
  save() { if (!this.started) return; this.saveT = 0; store.set(SAVE, this.game.serialize()); }
  private started = false;
  start(fresh: boolean, name: string, color: number) {
    const g = this.game, { hud } = this;
    if (fresh && (g.crumbsEaten > 0 || g.earned > 0 || g.factory.machines || g.crowns > 0 || this.menus.hasSave)) {
      g.reset(name, color);
      this.world.syncCloches(); for (const t of this.toppings) t.reset(); for (const c of this.cakes) c.rebuildAll();
      this.player.teleport(g.player.pos);
    }
    g.player.name = name; g.player.color = color;
    this.started = true; this.paused = false; this.collapseSeen = false;
    this.cam.override = null; this.cam.setView('near'); this.cam.snap();
    const who = name === 'Fourmi' ? T('Fourmi') : name;
    hud.banner('Crumbants', !fresh ? `${F('Bon retour, {0} !', who)} ${P(g.crowns, '{0} fève trouvée', '{0} fèves trouvées')}` : F('Bienvenue, {0} ! Croque le gâteau, vends au nid, trouve la fève', who), 4);
    if (!g.crowns && g.earned < 1) hud.feed(T('Clic gauche maintenu sur le gâteau pour croquer, puis rapporte ton sac à la fourmilière.'), '#fff0c8', 'harvest');
    this.save();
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
    this.frame++;
    if (!this.paused) { this.time += dt; this.acc = Math.min(this.acc + dt * this.simSpeed, 0.5 * this.simSpeed); while (this.acc >= TICK) { g.tick(TICK); this.acc -= TICK; } }
    const alpha = this.acc / TICK, idt = this.paused ? 0 : dt;
    input.poll(dt);
    const active = !menus.open && !hud.panelOpen;
    crazy.gameplay(!menus.open);
    player.locked = !active; cam.sensitivity = settings.sensitivity;
    if (input.padBite && active) { player.biteHeld = true; this.padHeld = true; } else if (this.padHeld) { player.biteHeld = false; this.padHeld = false; }
    if (menus.screen === 'title' || (menus.open && !this.started)) {
      // plan de cinéma : on tourne lentement autour de la galette
      this.titleT += dt; const a = 0.45 + 0.85 * Math.sin(this.titleT * 0.045), y = 25 + 4 * Math.sin(this.titleT * 0.06);
      cam.override = { pos: new THREE.Vector3(Math.sin(a) * 68, y, Math.cos(a) * 68), look: new THREE.Vector3(Math.sin(a + 0.5) * 8, 5, Math.cos(a + 0.5) * 8) };
    }
    if (idt) player.update(dt);
    cam.update(this.paused ? 0.0001 : dt);
    U.uTime.value = this.time; U.uPlayer.value.copy(player.disp);
    e.camera.updateMatrixWorld();
    const cp = e.camera.position;
    for (const t of this.toppings) t.update(dt, g.player.pos, cp);
    if (active && this.started) { player.updateAim(); player.harvest(dt); }
    handleEvents(this);
    for (const c of this.cakes) c.update();
    const view = !cam.fp && active && this.started;
    build.update(input.mx, input.my, view && !input.overUi && !input.right);
    this.buildings.showArrows = build.building && active;
    fx.setAim(view && !build.building && !input.overUi ? player.aim : null);
    this.world.update(idt, cp);
    this.swarm.begin(e.camera); this.swarm.xray = fx.xrayAnts;
    this.workers.update(idt || 0.0001, alpha, this.time); this.buildings.update(idt, alpha, this.time, cp); player.draw(this.swarm); this.manager.update(this.swarm, g.player.pos, this.time, this.awake);
    this.swarm.end();
    fx.update(idt, this.time, e.camera, player.underground && !cam.override);
    e.render(cam.override ? cam.override.look : player.disp, this.time);
    // interface
    document.getElementById('ui')!.classList.toggle('in-menu', menus.open);
    if (!menus.open || menus.screen === 'pause') {
      hud.toolbar(build.mode);
      hud.setTip(view && !input.overUi ? build.tip() : null, input.mx, input.my);
      hud.setCross((cam.fp || input.padAim > 0) && active, !!player.aim?.ok);
      this.hints(active); hud.update(dt);
    }
    updateAudio(dt, player.underground && !menus.open);
    if ((this.saveT += dt) > 30 && !menus.open) this.save();
    this.onFrame?.();
  }

  private readonly V = new THREE.Vector3();
  private screen(p: V3) {
    const v = this.V.set(p.x, p.y, p.z).project(this.engine.camera), back = v.z > 1;
    let x = ((v.x + 1) * innerWidth) / 2, y = ((1 - v.y) * innerHeight) / 2;
    if (back) { x = innerWidth - x; y = innerHeight - y; }
    return { x, y, on: !back && x > 0 && y > 0 && x < innerWidth && y < innerHeight };
  }
  private hints(active: boolean) {
    const { game: g, hud } = this, o = g.feveObj, me = g.player.pos, d3 = (p: V3) => Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z), ground = o && !o.carried;
    if (active && this.nearManager && !ground) { const s = this.screen(MANAGER_HINT); hud.worldHint(T(this.awake ? 'Parler à la gestionnaire' : 'Elle dort · rapporte la fève n°1'), s.on ? s : null); }
    else if (active && ground && d3(o.pos) <= FEVE_R) { const s = this.screen({ x: o.pos.x, y: o.pos.y + 1.7, z: o.pos.z }); hud.worldHint(T('Ramasser la fève'), s.on ? s : null); }
    else hud.worldHint('', null);
    let target: V3 | null = null, label = '';
    if (ground) { if (d3(o.pos) > FEVE_R) { target = { x: o.pos.x, y: o.pos.y + 1, z: o.pos.z }; label = `${d3(o.pos).toFixed(0)} m`; } }
    else if (o) { target = { x: 0.5, y: 3, z: 55.5 }; label = F('Au nid : {0} m', Math.hypot(0.5 - me.x, 55.5 - me.z).toFixed(0)); }
    else { const K = g.feveCake(); if (K?.feveHint && K.feve >= 0) { target = K.wpos(K.feve); target.y += 0.5; label = F('Fève signalée · {0} m', d3(target).toFixed(0)); } }
    if (target && active) { const s = this.screen(target); hud.feveIndicator(label, s, s.on); } else hud.feveIndicator('', null, false);
    hud.setHint(o?.carried && !this.nearManager ? T('Rapporte la fève à la fourmilière !') : '');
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

function guessQuality(r: THREE.WebGLRenderer): number {
  const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return /swiftshader|llvmpipe|basic render|intel.*(hd|uhd) graphics|mali|adreno|powervr/i.test(name) ? 0 : 1;
}
