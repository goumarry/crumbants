// Faux SDK CrazyGames, pour les essais (?fakesdk=…). Options, séparées par des virgules :
//   noads (lancement d'essai) · adblock · user · invite · instant · offline · mobile · mute · nodata · en, fr, es, de
import type { Sdk } from './crazy';
const o = new Set((new URLSearchParams(location.search).get('fakesdk') ?? '').split(',')), log: string[] = [], say = (s: string) => { log.push(s); console.info('[faux sdk]', s); };
const lang = ['en', 'fr', 'es', 'de'].find(l => o.has(l)) ?? 'en', user = o.has('user') ? { username: 'SingingCheese', profilePictureUrl: '' } : null;
const data = { getItem: (k: string) => localStorage.getItem('fake.' + k), setItem(k: string, v: string) { if (o.has('nodata')) throw { code: 'dataModuleDisabled' }; if (v.length > 1e6) throw { code: 'dataLimitExcedeed' }; localStorage.setItem('fake.' + k, v); }, removeItem: (k: string) => localStorage.removeItem('fake.' + k) };
const SDK: Sdk & { log: string[]; join: ((p: Record<string, string>) => void) | null } = {
  environment: 'local', log, join: null, init: () => new Promise(r => setTimeout(r, 60)),
  ad: {
    hasAdblock: async () => o.has('adblock'),
    requestAd(type, cb) {
      say('ad ' + type); const no = o.has('noads') ? 'adsDisabled' : o.has('adblock') ? 'adblock' : ''; if (no) { setTimeout(() => cb.adError({ code: no }), 80); return; }
      setTimeout(() => { cb.adStarted(); const d = document.createElement('div'); d.className = 'fakead'; d.style.cssText = 'position:fixed;inset:0;background:#000d;color:#fff;display:grid;place-items:center;z-index:99;font:700 30px sans-serif'; d.textContent = 'PUB ' + type; document.body.append(d); setTimeout(() => { d.remove(); say('ad fini'); cb.adFinished(); }, 900); }, 200);
    },
  },
  game: {
    settings: { muteAudio: o.has('mute'), disableChat: false }, isInstantMultiplayer: o.has('instant'), isOfflineMode: o.has('offline'), inviteParams: o.has('invite') ? { salon: 'ABCDEF' } : null,
    loadingStart: () => say('loadingStart'), loadingStop: () => say('loadingStop'), gameplayStart: () => say('gameplayStart'), gameplayStop: () => say('gameplayStop'), happytime: () => say('happytime'),
    addSettingsChangeListener() {}, reportGameCompletedPercentage: p => say('percent ' + p), setGameContext: c => say('context ' + JSON.stringify(c)),
    inviteLink: p => 'https://www.crazygames.com/game/crumbants?' + new URLSearchParams(p), updateRoom: r => say('room ' + JSON.stringify(r)), leftRoom: () => say('leftRoom'), addJoinRoomListener: f => { SDK.join = f; },
  },
  user: { isUserAccountAvailable: true, systemInfo: { locale: { en: 'en-US', fr: 'fr-FR', es: 'es-ES', de: 'de-DE' }[lang], device: { type: o.has('mobile') ? 'mobile' : 'desktop' } }, getUser: async () => user, addAuthListener() {} },
  data,
};
(window as unknown as { CrazyGames: { SDK: Sdk } }).CrazyGames = { SDK };
