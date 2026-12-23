// node tools/sim.mjs [test…] : vérifications de la simulation sans navigateur
import { createServer } from 'vite';
const s = await createServer({ server: { middlewareMode: true, ws: false, hmr: false }, appType: 'custom', logLevel: 'error', configFile: false, optimizeDeps: { noDiscovery: true } });
const { run } = await s.ssrLoadModule('/tools/sim-tests.ts');
const failed = run(process.argv.slice(2));
await s.close();
process.exit(failed ? 1 : 0);
