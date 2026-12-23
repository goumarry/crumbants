// ─────────────────────────────────────────────────────────────
// CrazyGames SDK v3, facultatif : sans lui (hors ligne, autre site)
// le jeu fonctionne à l'identique avec le stockage du navigateur.
// ─────────────────────────────────────────────────────────────
interface Sdk {
  environment: string;
  init(): Promise<void>;
  game: {
    loadingStart(): void; loadingStop(): void; gameplayStart(): void; gameplayStop(): void; happytime(): void;
    settings?: { muteAudio?: boolean }; addSettingsChangeListener?(f: (s: { muteAudio?: boolean }) => void): void;
  };
  data: { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
}
let sdk: Sdk | null = null, playing = false;
const safe = <R>(f: () => R): R | undefined => { try { return f(); } catch { return undefined; } };

export async function initCrazy(onMute: (m: boolean) => void) {
  // seulement sur CrazyGames : ailleurs, aucune requête vers un site tiers
  const host = safe(() => document.referrer + ' ' + location.hostname + ' ' + [...(location.ancestorOrigins ?? [])].join(' ')) ?? '';
  if (!/crazygames|1001juegos/i.test(host)) return;
  try {
    await new Promise<void>((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'; s.onload = () => ok(); s.onerror = no;
      document.head.append(s); setTimeout(() => no(new Error('délai')), 4000);
    });
    const S = (window as unknown as { CrazyGames?: { SDK?: Sdk } }).CrazyGames?.SDK;
    if (!S) return;
    await S.init();
    if (S.environment === 'disabled') return;
    sdk = S;
    onMute(!!S.game.settings?.muteAudio);
    safe(() => S.game.addSettingsChangeListener?.(s => onMute(!!s.muteAudio)));
  } catch { sdk = null; }
}
export const crazy = {
  loadingStart: () => { safe(() => sdk?.game.loadingStart()); },
  loadingStop: () => { safe(() => sdk?.game.loadingStop()); },
  gameplay(on: boolean) { if (!sdk || on === playing) return; playing = on; safe(() => (on ? sdk!.game.gameplayStart() : sdk!.game.gameplayStop())); },
  happy: () => { safe(() => sdk?.game.happytime()); },
};
// Stockage : navigateur, doublé du nuage CrazyGames quand il existe
export const store = {
  local: (k: string) => safe(() => localStorage.getItem(k)) ?? null,
  cloud: (k: string) => (sdk ? safe(() => sdk!.data.getItem(k)) ?? null : null),
  set(k: string, v: string) { safe(() => localStorage.setItem(k, v)); if (sdk) safe(() => sdk!.data.setItem(k, v)); },
  remove(k: string) { safe(() => localStorage.removeItem(k)); if (sdk) safe(() => sdk!.data.removeItem(k)); },
};
