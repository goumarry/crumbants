// ─────────────────────────────────────────────────────────────
// Mode construction : 1 = récolter, 2 à 9 = bâtiments, 0 = démolir.
// Fantôme vert/rouge, grille des cases libres, cercles de portée,
// tapis tirés à la souris, démolition en chaîne, infobulles.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { BUILDINGS, CRANE_MIN_GAP, CREAM, FX, ITEMS, POWER_R, RECIPES, STORE_MAX, UPG, type BuildType } from '../core/cfg';
import { F, T, fmt, keyName } from '../core/lang';
import { play } from '../core/audio';
import { arrowGeo, arrowMat, portArrows, portsOf, yawOf } from '../render/buildings';
import { BAG_UP, BAG_Y, cannonBag, cannonBase, cannonTop } from '../render/cannon';
import { surf } from '../render/gfx';
import { geo } from '../render/models';
import { Pool, at } from '../render/pool';
import { centerOff, type Building } from '../sim/factory';
import type { GameState } from '../sim/game';
import { groundAt } from '../sim/terrain';

export type Mode = 'harvest' | BuildType | 'demolish';
export interface Tip { title: string; body: string; state: string; kind: 'ok' | 'idle' | 'blocked' | 'nopower'; icon: string }
interface Cell { x: number; z: number }
const N = 25; // côté de la grille affichée
const BASES: Partial<Record<Mode, string[]>> = { harv: ['crane_base', 'crane_top'], wheel: ['wheel_base', 'wheel_rotor'], store: ['store_base'], comp: ['comp_base'], oven: ['oven_base'], deco: ['deco_base'] };
const same = (a: Cell | null, b: Cell | null) => !!a && !!b && a.x === b.x && a.z === b.z;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export class BuildController {
  mode: Mode = 'harvest';
  dir = 0;
  hover: Cell | null = null;
  dragging = false;
  pin: Cell | null = null;        // écran tactile : case choisie du doigt, qui reste en place quand la vue bouge
  onMessage: (s: string) => void = () => {};
  private last: Cell | null = null;
  private ghost: THREE.Group | null = null; private ghostMode: Mode | '' = '';
  private readonly col = { value: new THREE.Color() };
  private readonly gmat: THREE.ShaderMaterial; private readonly arrows: Pool;
  private readonly grid: THREE.Mesh; private readonly cells = new Uint8Array(N * N); private readonly tex: THREE.DataTexture; private gridKey = '';
  private readonly rings: Record<'reach' | 'gap' | 'power', THREE.Mesh>;
  private chainN = 0; private chainV = 0;

  constructor(private readonly game: GameState, private readonly scene: THREE.Scene, private readonly camera: THREE.PerspectiveCamera) {
    this.gmat = surf({ transparent: true, unlit: true, depthWrite: true, uniforms: { gc: this.col }, fdecl: 'uniform vec3 gc;', frag: 's.col = gc * (.45 + .75 * max(dot(G, uSunDir), 0.)); alpha = .55;' });
    this.tex = new THREE.DataTexture(this.cells, N, N, THREE.RedFormat); this.tex.unpackAlignment = 1; this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter;
    this.grid = new THREE.Mesh(new THREE.PlaneGeometry(N, N).rotateX(-Math.PI / 2), surf({
      transparent: true, unlit: true, depthWrite: false, uniforms: { uCells: { value: this.tex } }, fdecl: 'uniform sampler2D uCells;', decl: 'VARY vec2 vP;', vert: 'vP = P.xz + 12.5;',
      frag: `vec2 f = fract(vP), w = fwidth(vP); float l = 1. - smoothstep(.02, .02 + max(w.x, w.y) * 1.2 + .03, min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)));
        s.col = vec3(.62, 1., .7); alpha = textureLod(uCells, (floor(vP) + .5) / 25., 0.).r * (1. - smoothstep(6., 12.5, length(vP - 12.5))) * (l * .75 + .1);`,
    }));
    this.grid.renderOrder = 4; this.grid.visible = false; scene.add(this.grid);
    const ring = (c: string) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), surf({
        transparent: true, unlit: true, depthWrite: false, uniforms: { rc: { value: new THREE.Color(c) }, rr: { value: 1 } }, fdecl: 'uniform vec3 rc; uniform float rr;', decl: 'VARY vec2 vQ;', vert: 'vQ = P.xz;',
        frag: `float r = length(vQ), d = (1. - r) * rr, w = fwidth(d); float ring = smoothstep(-w, w, d) * (1. - smoothstep(.14, .14 + w * 1.5, d));
          float dash = step(.5, fract(atan(vQ.y, vQ.x) / 6.28318 * floor(rr * 3.) + uTime * .2)); s.col = rc; alpha = ring * (.55 + .45 * dash) + step(r, 1.) * .08;`,
      }));
      m.renderOrder = 4; m.visible = false; scene.add(m); return m;
    };
    this.rings = { reach: ring('#ffd933'), gap: ring('#ff4033'), power: ring('#59a6ff') };
    this.arrows = new Pool(scene, arrowGeo(), arrowMat());
  }
  get building() { return this.mode !== 'harvest'; }

  setMode(m: Mode) {
    if (m !== 'harvest' && m !== 'demolish' && !this.game.factory.unlocked(m)) {
      this.onMessage(F("{0} : débloque d'abord « {1} » dans la boutique ({2})", T(BUILDINGS[m].name), T(UPG[BUILDINGS[m].req].name), keyName('KeyB')).replace(document.documentElement.classList.contains('touch') ? / \([^)]*\)$/ : '', ''));
      play('error');
      return;
    }
    this.release();
    this.mode = this.mode === m ? 'harvest' : m;
  }
  cellAt(mx: number, my: number): Cell | null {
    const d = new THREE.Vector3((mx / innerWidth) * 2 - 1, 1 - (my / innerHeight) * 2, 0.5).unproject(this.camera).sub(this.camera.position).normalize(), o = this.camera.position;
    if (d.y > -1e-4) return null;
    const t = (0.2 - o.y) / d.y; return { x: Math.floor(o.x + d.x * t), z: Math.floor(o.z + d.z * t) };
  }

  private ring(k: 'reach' | 'gap' | 'power', x: number, z: number, r: number) {
    const m = this.rings[k]; m.visible = true; m.position.set(x, 0.05, z); m.scale.set(r, 1, r); (m.material as THREE.ShaderMaterial).uniforms.rr.value = r;
  }
  private setGhost(mode: Mode) {
    if (this.ghostMode === mode) return;
    if (this.ghost) this.scene.remove(this.ghost);
    this.ghostMode = mode; this.ghost = new THREE.Group();
    const add = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, r = 0) => { const m = new THREE.Mesh(g, this.gmat); m.position.set(x, y, z); m.rotation.y = r; m.renderOrder = 5; this.ghost!.add(m); };
    for (const n of BASES[mode] ?? []) add(geo(n), n === 'crane_top' ? 0.5 : 0, n === 'wheel_rotor' ? 1 : 0, n === 'crane_top' ? 0.5 : 0);
    if (mode === 'cream') { add(cannonBase()); add(cannonTop()); add(cannonBag().applyMatrix4(new THREE.Matrix4().makeRotationX(BAG_UP).setPosition(0, BAG_Y, 0))); }
    if (mode === 'belt') add(geo('belt_frame_s'));
    else if (mode === 'demolish') add(new THREE.BoxGeometry(0.98, 0.5, 0.98), 0, 0.25, 0);
    else for (const [x, z, r] of portsOf(mode as BuildType)) add(geo('belt_frame_s'), x, 0, z, r);
    this.scene.add(this.ghost);
  }

  update(mx: number, my: number, active: boolean) {
    const g = this.game, f = g.factory, R = this.rings;
    this.hover = null;
    if (active) this.hover = this.pin ?? this.cellAt(mx, my);
    R.reach.visible = R.gap.visible = R.power.visible = this.grid.visible = false;
    if (this.ghost) this.ghost.visible = false;
    this.arrows.begin();
    const h = this.hover, m = this.mode;
    if (!h || m === 'harvest') {
      const b = h && f.at(h.x, h.z);
      if (b?.type === 'harv') { const [x, z] = b.mast(); this.ring('reach', x, z, FX.hRange(g.upg.turbo) + 0.5); }
      if (b?.type === 'cream') this.ring('reach', b.cx, b.cz, CREAM.range);
      if (b?.type === 'wheel') this.ring('power', b.cx, b.cz, POWER_R);
      this.arrows.flush(this.camera.position);
      return;
    }
    const o = m === 'demolish' ? 0 : centerOff(m), cx = h.x + 0.5 + o, cz = h.z + 0.5 + o, yaw = yawOf(this.dir);
    if (m !== 'demolish') {
      const key = `${h.x},${h.z},${f.version}`;
      if (key !== this.gridKey) {
        this.gridKey = key;
        for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) this.cells[k * N + i] = f.canPlace('belt', h.x - 12 + i, h.z - 12 + k) ? 255 : 0;
        this.tex.needsUpdate = true;
      }
      this.grid.visible = true; this.grid.position.set(h.x + 0.5, 0.04, h.z + 0.5);
    }
    const target = m === 'demolish' ? f.at(h.x, h.z) : null;
    const ok = m === 'demolish' ? !!target : f.canPlace(m, h.x, h.z) && (m !== 'harv' || !f.craneTooClose(h.x, h.z)) && g.money >= f.costOf(m);
    this.setGhost(m);
    this.col.value.setStyle(m === 'demolish' || !ok ? '#ff4d3f' : '#5dff7c');
    const G = this.ghost!; G.visible = true;
    G.position.set(target ? target.cx : cx, groundAt(cx, cz) + 0.005, target ? target.cz : cz); G.rotation.y = m === 'demolish' ? 0 : yaw; G.scale.setScalar(target ? target.size : 1); if (target) G.scale.y = target.type === 'belt' ? 1 : 3;
    if (m !== 'demolish') for (const [x, z, r, out] of portArrows(m)) { const M = at(cx, 0, cz, yaw).clone().multiply(at(x, 0.12, z, r, out ? 1.25 : 1.1)); if (out) this.arrows.add(M, 0.005, 0.52, 0.025); else this.arrows.add(M, 0.8, 0.007, 0.004); }
    this.arrows.flush(this.camera.position);
    if (m === 'harv') {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      this.ring('reach', cx + 0.5 * (c + s), cz + 0.5 * (c - s), FX.hRange(g.upg.turbo) + 0.5);
      this.ring('gap', cx, cz, CRANE_MIN_GAP);
    }
    if (m === 'cream') this.ring('reach', cx, cz, CREAM.range);
    if (m === 'wheel') this.ring('power', cx, cz, POWER_R);
    else if (m !== 'demolish') {
      // la roue la plus proche : on voit si le bâtiment sera alimenté
      let best: Building | null = null, bd = POWER_R + 6;
      for (const b of f.list) if (b.type === 'wheel') { const d = Math.hypot(b.cx - cx, b.cz - cz); if (d < bd) { bd = d; best = b; } }
      if (best) this.ring('power', best.cx, best.cz, POWER_R);
    }
    if (this.dragging && m === 'belt') this.place(h, true);
    if (this.dragging && m === 'demolish' && !same(this.last, h)) this.demolish(h, true);
  }

  press() {
    const h = this.hover;
    if (!h) return;
    this.dragging = true; this.last = null;
    if (this.mode === 'demolish') { this.chainN = this.chainV = 0; this.demolish(h, false); } else this.place(h, false);
  }
  release() {
    // fin d'une démolition en chaîne : un seul message
    if (this.dragging && this.mode === 'demolish' && this.chainN > 1) this.onMessage(F('{0} constructions démolies · +{1} remboursés', this.chainN, fmt(this.chainV)));
    this.chainN = this.chainV = 0; this.dragging = false; this.last = null;
  }
  private demolish(h: Cell, drag: boolean) {
    // souris rapide : on passe aussi par toutes les cases survolées entre deux images
    const l = drag ? this.last : null, n = l ? Math.max(Math.abs(h.x - l.x), Math.abs(h.z - l.z)) : 1;
    this.last = h;
    for (let i = 1; i <= n; i++) this.knock(l ? { x: Math.round(l.x + ((h.x - l.x) * i) / n), z: Math.round(l.z + ((h.z - l.z) * i) / n) } : h, drag);
  }
  private knock(h: Cell, drag: boolean) {
    if (!this.game.factory.at(h.x, h.z)) return;
    const v = this.game.factory.demolish(h.x, h.z);
    this.chainV += v; this.chainN++;
    if (!drag) this.onMessage(F('Démoli · +{0} remboursés', fmt(v)));
  }
  private place(h: Cell, drag: boolean) {
    if (drag && same(this.last, h)) return;
    // souris rapide ou en diagonale : on comble d'abord les cases manquantes, tout droit puis en tournant
    const p = this.last;
    if (drag && p && Math.abs(h.x - p.x) + Math.abs(h.z - p.z) > 1) for (const c of this.bridge(p, h)) this.step(c, true);
    this.step(h, drag);
  }
  private bridge(a: Cell, b: Cell): Cell[] {
    const sx = Math.sign(b.x - a.x), sz = Math.sign(b.z - a.z), f = this.game.factory;
    if (Math.abs(b.x - a.x) + Math.abs(b.z - a.z) > 40) return [];
    const path = (xf: boolean) => {
      const l: Cell[] = []; let { x, z } = a;
      const go = (dx: number, dz: number) => { x += dx; z += dz; if (x !== b.x || z !== b.z) l.push({ x, z }); };
      if (xf) { while (x !== b.x) go(sx, 0); while (z !== b.z) go(0, sz); } else { while (z !== b.z) go(0, sz); while (x !== b.x) go(sx, 0); }
      return l;
    };
    const free = (l: Cell[]) => l.every(c => { const o = f.at(c.x, c.z); return o ? o.type === 'belt' : f.canPlace('belt', c.x, c.z); });
    const xf = this.dir === 1 || this.dir === 3, p1 = path(xf);
    if (free(p1)) return p1;
    const p2 = path(!xf);
    return free(p2) ? p2 : p1;
  }
  private step(h: Cell, drag: boolean) {
    if (drag && same(this.last, h)) return;
    const f = this.game.factory, p = this.last;
    if (drag && p) {
      // le tapis précédent et le nouveau s'orientent dans le sens du geste
      const dx = h.x - p.x, dz = h.z - p.z;
      if (Math.abs(dx) + Math.abs(dz) === 1) { this.dir = dx === 1 ? 1 : dx === -1 ? 3 : dz === 1 ? 2 : 0; const b = f.at(p.x, p.z); if (b?.type === 'belt') f.setDir(b, this.dir); }
    }
    this.last = h;
    if (f.at(h.x, h.z)) return;
    const why = f.build(this.mode as BuildType, h.x, h.z, this.dir);
    if (why && !drag) { play('error'); this.onMessage(why); }
  }
  // R : tourne le bâtiment survolé, sinon l'orientation du prochain. Renvoie l'identifiant du bâtiment tourné.
  rotate(): number | null {
    const h = this.hover, b = h && this.game.factory.at(h.x, h.z);
    if (h && b && this.mode !== 'demolish') { this.game.factory.rotate(h.x, h.z); play('click', -4, 1.2); return b.id; }
    this.dir = (this.dir + 1) & 3;
    return null;
  }

  tip(): Tip | null {
    const h = this.hover, b = h && this.game.factory.at(h.x, h.z);
    if (!b) return null;
    // stock détaillé par gâteau d'origine
    const parts = b.stockC.map((v, c) => (v >= 1 ? `${F('G{0}', c + 1)} ${fmt(v)}` : '')).filter(Boolean), origins = parts.length ? '\n' + parts.join(' · ') : '';
    let body = '', state = '', kind: Tip['kind'] = 'ok';
    const r = RECIPES[b.type];
    if (b.type === 'harv') body = T("Grignote le gâteau par le dessus, la partie la plus proche d'abord, et dépose les miettes sur son tapis de sortie (à brancher).");
    else if (b.type === 'store') body = F('Stock : {0} / {1} miettes', fmt(b.stock), fmt(STORE_MAX)) + origins;
    else if (b.type === 'wheel') body = F('Alimente grues, tapis et usines à moins de {0} cases.', POWER_R);
    else if (b.type === 'cream') body = T('Vise toute seule les araignées qui passent à portée.');
    else if (r) {
      body = F('Stock : {0} / {1} {2}', fmt(b.stock), fmt(r.max), lower(T(ITEMS[r.inp].name))) + origins;
      if (b.batch > 0) body += '\n' + F('Fournée : {0} × {1} du gâteau {2} · {3} %', fmt(b.batch), lower(T(ITEMS[r.outp].name)), b.batchC + 1, Math.floor(100 * (1 - b.timer / r.time)));
    } else body = b.it ? F('Transporte : {0} × {1} · gâteau {2}', lower(T(ITEMS[b.it.t].name)), fmt(b.it.q), b.it.c + 1) : T('Vide');
    if (b.web > 0) { state = T('Engluée dans une toile'); kind = 'blocked'; }
    else if (!b.powered) { state = F('Pas de courant : pose une roue à moins de {0} cases', POWER_R); kind = 'nopower'; }
    else if (b.state === 'blocked') { state = T('Sortie bloquée'); kind = 'blocked'; }
    else if (b.state === 'idle') { state = T(b.type === 'harv' ? 'Plus rien à portée' : b.type === 'cream' ? 'Fait le guet' : 'En attente'); kind = 'idle'; }
    else if (b.type !== 'belt') state = T('En marche');
    return { title: T(BUILDINGS[b.type].name), body: `${body}${this.pin ? '' : '\n' + F('{0} : tourner · 0 : démolir', keyName('KeyR'))}`, state, kind, icon: b.type };
  }
}
