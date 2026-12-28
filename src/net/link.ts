// ─────────────────────────────────────────────────────────────
// Transport de la coop : liaison directe entre navigateurs (WebRTC).
// Un serveur public (PeerJS) sert seulement à se trouver grâce au code ;
// rien n'est contacté tant qu'on n'a pas cliqué sur « Jouer à plusieurs ».
// ─────────────────────────────────────────────────────────────
import type { DataConnection, Peer } from 'peerjs';
import type { GameState } from '../sim/game';
import { Guest, Host, MAX_MATES, PROTO, type Msg } from './sync';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PREFIX = 'nid4-', CUT = 12000;
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map(v => ABC[v % ABC.length]).join('');
const open = async (id?: string) => { const { Peer } = await import('peerjs'); return new Promise<Peer>((ok, no) => { const p = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 }), t = setTimeout(() => { p.destroy(); no(new Error('network')); }, 12000); p.on('open', () => { clearTimeout(t); ok(p); }); p.on('error', e => { clearTimeout(t); no(e); }); }); };

// messages en texte, coupés en morceaux : un canal WebRTC refuse les trop gros
function sender(cn: DataConnection) { return (m: Msg) => { if (!cn.open) return; const s = JSON.stringify(m); if (s.length <= CUT) { cn.send('0' + s); return; } for (let i = 0; i < s.length; i += CUT) cn.send((i + CUT < s.length ? '1' : '0') + s.slice(i, i + CUT)); }; }
function receiver(f: (m: Msg) => void, max: number) { let buf = ''; return (d: unknown) => { if (typeof d !== 'string') return; buf += d.slice(1); if (buf.length > max) { buf = ''; return; } if (d[0] === '1') return; const s = buf; buf = ''; try { const m = JSON.parse(s); if (m && typeof m.t === 'string') f(m); } catch (e) { console.warn('coop : message illisible', e); } }; }

export type NetError = 'network' | 'notfound' | 'full' | 'version' | 'lost' | 'bye';
export class Session {
  host: Host | null = null; guest: Guest | null = null; code = '';
  onEnd: (why: NetError) => void = () => {}; onSync: () => void = () => {};
  private peer: Peer | null = null; private over = false;
  get role() { return this.host ? 'host' : 'guest'; }

  static async create(g: GameState): Promise<Session> {
    const s = new Session(); s.code = newCode();
    const peer = await open(PREFIX + s.code.toLowerCase()); s.peer = peer; s.host = new Host(g);
    peer.on('connection', cn => {
      let id = -1; const send = sender(cn), late = setTimeout(() => { if (id < 0) cn.close(); }, 15000);
      cn.on('data', receiver(m => {
        if (id >= 0) { s.host?.receive(id, m); return; }
        if (m.t !== 'join' || !s.host) return;
        if (m.v !== PROTO) { send({ t: 'no', why: 'version' }); return; }
        if (s.host.seats.size >= MAX_MATES) { send({ t: 'no', why: 'full' }); return; }
        id = s.host.join(send, m.name, m.color);
      }, 4e4));
      const end = () => { clearTimeout(late); if (id >= 0) s.host?.leave(id); id = -1; }; cn.on('close', end); cn.on('error', end); cn.on('iceStateChanged', st => { if (st === 'failed' || st === 'closed') end(); });
    });
    // le serveur d'annonce peut décrocher : la partie en cours n'en dépend pas, on se réannonce
    peer.on('disconnected', () => { if (!s.over) setTimeout(() => { if (!s.over && !peer.destroyed) peer.reconnect(); }, 3000); });
    return s;
  }
  static async join(g: GameState, code: string): Promise<Session> {
    const s = new Session(); s.code = cleanCode(code);
    const peer = await open(); s.peer = peer;
    const cn = peer.connect(PREFIX + s.code.toLowerCase(), { reliable: true, serialization: 'raw' });
    try {
      await new Promise<void>((ok, no) => {
        const t = setTimeout(() => no(new Error('notfound')), 15000), G = new Guest(g, sender(cn));
        peer.on('error', e => { clearTimeout(t); no(new Error(e.type === 'peer-unavailable' ? 'notfound' : 'network')); });
        cn.on('open', () => sender(cn)({ t: 'join', v: PROTO, name: g.player.name, color: g.player.color }));
        G.onReady = () => { if (s.guest) { s.onSync(); return; } clearTimeout(t); s.guest = G; ok(); };
        cn.on('data', receiver(m => { if (m.t === 'no') { clearTimeout(t); no(new Error(String(m.why))); } else if (m.t === 'bye') s.end('bye'); else G.receive(m); }, 2e7));
        const end = () => { if (s.guest) s.end('lost'); else { clearTimeout(t); no(new Error('notfound')); } }; cn.on('close', end); cn.on('error', end); cn.on('iceStateChanged', st => { if (st === 'failed') end(); });
      });
    } catch (e) { s.over = true; peer.destroy(); throw e; }
    return s;
  }
  private end(why: NetError) { if (this.over) return; this.close(); this.onEnd(why); }
  close() { if (this.over) return; this.over = true; this.host?.stop(); this.guest?.stop(); const p = this.peer; setTimeout(() => p?.destroy(), 300); }
}
