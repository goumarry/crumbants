// ─────────────────────────────────────────────────────────────
// CrazyGames SDK v3. Tout passe par ce fichier, et tout est facultatif :
// sans lui (autre site, hors ligne) le jeu marche à l'identique, sans
// publicité, avec la sauvegarde du navigateur.
//   ?crazy    (sur localhost) : le vrai SDK, en mode essai
//   ?fakesdk  (développement) : un faux SDK, pour tester sans réseau
// ─────────────────────────────────────────────────────────────
type Params = Record<string, string>;
export interface CrazyUser { username: string; profilePictureUrl: string }
interface Settings { muteAudio?: boolean; disableChat?: boolean }
export interface Sdk {
  readonly environment: string;
  init(): Promise<void>;
  ad: { requestAd(type: 'midgame' | 'rewarded', cb: { adStarted(): void; adFinished(): void; adError(e: { code?: string } | string): void }): void; hasAdblock(): Promise<boolean> };
  game: {
    settings?: Settings; isInstantMultiplayer?: boolean; isOfflineMode?: boolean; inviteParams?: Params | null;
    loadingStart(): void; loadingStop(): void; gameplayStart(): void; gameplayStop(): void; happytime(): void;
    addSettingsChangeListener?(f: (s: Settings) => void): void; reportGameCompletedPercentage?(p: number): void; setGameContext?(c: Record<string, unknown> | null): void;
    inviteLink(p: Params): string; updateRoom?(r: { roomId?: string; isJoinable?: boolean; inviteParams?: Params | null }): void; leftRoom?(): void; addJoinRoomListener?(f: (p: Params) => void): void;
  };
  user: { isUserAccountAvailable?: boolean; systemInfo?: { locale?: string; device?: { type?: string } }; getUser(): Promise<CrazyUser | null>; addAuthListener?(f: (u?: CrazyUser | null) => void): void };
  data: { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
}
let sdk: Sdk | null = null, loaded = false, playing = false, cloudOk = false, happyAt = -1e9, percent = -1, ctx = '';
const safe = <R>(f: () => R): R | undefined => { try { return f(); } catch { return undefined; } };
const ADS = 'crumbants.pub';
// publicités : inconnu tant qu'aucune n'a été demandée ; coupées pendant le lancement d'essai ou avec un bloqueur
let ads: '?' | 'on' | 'off' = '?', busy = false;

const wanted = () => {
  if (import.meta.env.VITE_CRAZY) return true; // version envoyée à CrazyGames
  const host = safe(() => document.referrer + ' ' + location.hostname + ' ' + [...(location.ancestorOrigins ?? [])].join(' ')) ?? '';
  return /crazygames|1001juegos/i.test(host) || (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&](crazy|fakesdk)\b/.test(location.search));
};
export async function initCrazy(onMute: (m: boolean) => void) {
  if (!wanted()) return;
  try {
    if (import.meta.env.DEV && /[?&]fakesdk\b/.test(location.search)) await import('./fake-sdk');
    else await new Promise<void>((ok, no) => {
      const s = document.createElement('script'), t = setTimeout(() => no(new Error('délai')), 6000);
      s.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'; s.onload = () => { clearTimeout(t); ok(); }; s.onerror = () => { clearTimeout(t); no(new Error('sdk')); };
      document.head.append(s);
    });
    const S = (window as unknown as { CrazyGames?: { SDK: Sdk } }).CrazyGames!.SDK;
    await Promise.race([S.init(), new Promise((_, no) => setTimeout(() => no(new Error('délai')), 8000))]);
    if (S.environment === 'disabled') return;
    sdk = S;
  } catch (e) { console.warn('SDK CrazyGames indisponible', e); sdk = null; return; }
  const S = sdk;
  // la sauvegarde CrazyGames est-elle ouverte ? (case « Progress Save » du formulaire)
  try { S.data.setItem('crumbants.test', '1'); cloudOk = true; } catch { cloudOk = false; }
  onMute(!!safe(() => S.game.settings?.muteAudio));
  safe(() => S.game.addSettingsChangeListener?.(s => onMute(!!s.muteAudio)));
  if (store.get(ADS) === 'on') ads = 'on';
  void safe(() => S.ad.hasAdblock())?.then(b => { if (b) ads = 'off'; }, () => {});
  const who = async () => { crazy.user = safe(() => S.user.isUserAccountAvailable) ? (await S.user.getUser().catch(() => null)) ?? null : null; crazy.onUser(crazy.user); };
  safe(() => S.user.addAuthListener?.(() => void who()));
  await Promise.race([who(), new Promise(r => setTimeout(r, 1500))]);
}

export type AdResult = 'done' | 'none';
const setAds = (v: 'on' | 'off') => { ads = v; store.set(ADS, v); };
function ask(type: 'midgame' | 'rewarded'): Promise<AdResult> {
  if (!sdk || busy) return Promise.resolve('none');
  busy = true; crazy.onAd('ask');
  return new Promise(res => {
    let over = false, started = false;
    const end = (r: AdResult) => { if (over) return; over = true; clearTimeout(late); busy = false; crazy.onAd('end'); res(r); };
    // une publicité qui ne répond jamais ne doit pas bloquer la partie
    const late = setTimeout(() => { if (!started) end('none'); }, 12000);
    try {
      sdk!.ad.requestAd(type, {
        adStarted: () => { if (over) return; started = true; crazy.onAd('start'); },
        adFinished: () => { setAds('on'); end('done'); },
        adError: e => { const c = typeof e === 'string' ? e : e?.code; if (c === 'adsDisabled' || c === 'adblock') setAds('off'); else if (c === 'unfilled' || c === 'adCooldown') setAds('on'); end('none'); },
      });
    } catch { end('none'); }
  });
}
export const crazy = {
  user: null as CrazyUser | null,
  onUser: (_u: CrazyUser | null) => {},
  onAd: (_s: 'ask' | 'start' | 'end') => {},                     // le jeu se met en pause, puis se tait
  get on() { return !!sdk; },
  get device() { return safe(() => sdk?.user.systemInfo?.device?.type) ?? ''; },
  get locale() { return safe(() => sdk?.user.systemInfo?.locale) ?? ''; },
  get offline() { return !!safe(() => sdk?.game.isOfflineMode); },
  get instant() { return !!safe(() => sdk?.game.isInstantMultiplayer); },
  get invited() { return safe(() => sdk?.game.inviteParams?.salon) ?? ''; },
  loadingStart: () => { safe(() => sdk?.game.loadingStart()); },
  loadingStop: () => { safe(() => sdk?.game.loadingStop()); loaded = true; },
  gameplay(on: boolean) { if (!sdk || !loaded || on === playing) return; playing = on; safe(() => (on ? sdk!.game.gameplayStart() : sdk!.game.gameplayStop())); },
  happy() { const t = performance.now(); if (t - happyAt < 120000) return; happyAt = t; safe(() => sdk?.game.happytime()); }, // avec parcimonie
  progress(p: number) { p = Math.max(0, Math.min(100, Math.round(p))); if (!sdk || p === percent) return; percent = p; safe(() => sdk!.game.reportGameCompletedPercentage?.(p)); },
  context(c: Record<string, unknown>) { const s = JSON.stringify(c); if (!sdk || s === ctx) return; ctx = s; safe(() => sdk!.game.setGameContext?.(c)); },
  // pause naturelle ; ou vidéo choisie contre une récompense
  midgame: () => ask('midgame'), rewarded: () => ask('rewarded'),
  get canReward() { return !!sdk && ads === 'on' && !crazy.offline; }, get adsOff() { return !sdk || ads === 'off'; },
  room(code: string, joinable: boolean) { safe(() => (code ? sdk?.game.updateRoom?.({ roomId: code, isJoinable: joinable, inviteParams: { salon: code } }) : sdk?.game.leftRoom?.())); },
  inviteLink: (code: string) => safe(() => sdk?.game.inviteLink({ salon: code })) ?? '',
  onJoinRoom(f: (code: string) => void) { safe(() => sdk?.game.addJoinRoomListener?.(p => { if (p?.salon) f(p.salon); })); },
};
// Sauvegarde : celle de CrazyGames quand elle existe (et elle seule), sinon le navigateur
export const store = {
  get(k: string): string | null { return (cloudOk ? safe(() => sdk!.data.getItem(k)) : safe(() => localStorage.getItem(k))) ?? null; },
  set(k: string, v: string) { if (cloudOk) { try { sdk!.data.setItem(k, v); return true; } catch (e) { console.warn('sauvegarde CrazyGames refusée', e); return false; } } return safe(() => { localStorage.setItem(k, v); return true; }) ?? false; },
};
