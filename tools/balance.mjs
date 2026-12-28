// node tools/balance.mjs [graine] [niveau] [heures] [secondes de calcul] [pique-niques déjà finis] : une partie jouée par un robot
import { createServer } from 'vite';
const s = await createServer({ server: { middlewareMode: true, ws: false, hmr: false }, appType: 'custom', logLevel: 'error', configFile: false, optimizeDeps: { noDiscovery: true } });
const { go } = await s.ssrLoadModule('/tools/balance.ts');
go(process.argv.slice(2));
await s.close();
process.exit(0);
