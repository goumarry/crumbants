// node tools/gpu.mjs dossier "?paramètres" ordre… [-- "?paramètres" ordre…]… : pilote le jeu dans Edge (Windows) sans fenêtre, sur la vraie carte graphique.
// ordre : « nom=x,y,z,cx,cy,cz » ou « nom= » (capture), « @ms » (attente), « perf », « +touche » / « -touche » (clavier),
//         « -- » : autre page indépendante, menée en même temps dans le même navigateur
//         « souris=x,y » « clic » « bas » « haut » « droit » (souris), sinon du JavaScript
import fs from 'node:fs';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
const [dir, ...rest] = process.argv.slice(2), jobs = [[]]; for (const a of rest) if (a === '--') jobs.push([]); else jobs.at(-1).push(a);
const [W, H] = (process.env.SIZE ?? '1280,720').split(',').map(Number), id = 'crumbants-test-' + process.pid, lport = 9300 + (process.pid % 600), base = process.env.URL ?? 'http://127.0.0.1:5199/';
const temp = '/mnt/c/Users/' + execFileSync('cmd.exe', ['/c', 'echo %USERNAME%'], { cwd: '/mnt/c', stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() + '/AppData/Local/Temp/' + id;
const win = temp.replace('/mnt/c', 'C:').replaceAll('/', '\\'), t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1) + ' s';
const PERF = `new Promise(r => { let n = 0, t = performance.now(), w = 0, l = t; const f = a => { const d = performance.now(); w = Math.max(w, d - l); l = d; if (++n < 150 && d - t < 6000) requestAnimationFrame(f); else { const g = globalThis.dbg, i = g?.e.renderer.info.render; r({ ips: +(1000 * n / (d - t)).toFixed(1), pire: +w.toFixed(1), cpu: g && +g.cpu.toFixed(2), calls: i?.calls, tris: i?.triangles, echelle: g?.e.scale }); } }; requestAnimationFrame(f); })`;
let port = lport; // Edge ne démarre pas toujours : on le relance sur un autre port
const launch = () => spawn('/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--user-data-dir=${win}\\${port}`, `--remote-debugging-port=${port}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--mute-audio', `--window-size=${W},${H}`, '--force-device-scale-factor=1', ...(process.env.UNCAP ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []), ...(process.env.ARGS?.split(' ') ?? []), 'about:blank'], { cwd: '/mnt/c', stdio: 'ignore' });
// Edge n'écoute que côté Windows : chaque connexion passe par un petit relais (entrée et sortie standard), rien n'est installé
launch();
const relay = () => `$c=New-Object Net.Sockets.TcpClient('127.0.0.1',${port});$c.NoDelay=$true;$s=$c.GetStream();$i=[Console]::OpenStandardInput();$o=[Console]::OpenStandardOutput();$t=$i.CopyToAsync($s,65536);$b=New-Object byte[] 262144;while(($n=$s.Read($b,0,$b.Length)) -gt 0){$o.Write($b,0,$n);$o.Flush()}`;
const kids = new Set();
const srv = net.createServer(c => {
  const k = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', relay()], { cwd: '/mnt/c', stdio: ['pipe', 'pipe', 'ignore'] }); kids.add(k);
  c.pipe(k.stdin); k.stdout.pipe(c); const end = () => { k.kill(); kids.delete(k); c.destroy(); }; c.on('close', end); c.on('error', end); k.on('exit', end); k.stdin.on('error', () => {});
}).listen(lport, '127.0.0.1');
let over = false, b = null, shared = null; // « => code » partage un résultat, « @@ » le reprend dans une autre page
async function finish(code) {
  if (over) return; over = true;
  await b?.close().catch(() => {});
  srv.close(); for (const k of kids) k.kill();
  // seulement les processus lancés avec NOTRE profil temporaire
  try { execFileSync('powershell.exe', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${id}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { cwd: '/mnt/c', stdio: 'ignore' }); } catch { /* déjà fermé */ }
  for (let k = 0; k < 8; k++) { try { fs.rmSync(temp, { recursive: true, force: true }); break; } catch { await new Promise(r => setTimeout(r, 400)); } }
  if (fs.existsSync(temp)) console.log('profil temporaire restant :', temp);
  console.log('fini', T()); process.exit(code);
}
setTimeout(() => { console.log('délai dépassé'); void finish(1); }, +(process.env.MAX ?? 60) * 1000);
try {
  for (let k = 0; !b; k++) { try { b = await chromium.connectOverCDP(`http://127.0.0.1:${lport}`, { timeout: 2500 }); } catch (e) { console.log('connexion', k, T(), e.message.split('\n')[0].slice(0, 160)); if (k > 5) throw e; port += 607; launch(); await new Promise(r => setTimeout(r, 400)); } }
  console.log('connecté', T());
  await Promise.all(jobs.map(async ([query, ...cmds], j) => {
    const p = await (await b.newContext({ viewport: { width: W, height: H }, ...(process.env.TOUCH ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) })).newPage(), log = (...x) => console.log(...(jobs.length > 1 ? [`${j + 1}|`] : []), ...x);
  let n = 0, cdp = null, nt = 0;
  p.on('console', m => { if (!/vite|DevTools/.test(m.text()) && n++ < 30 && m.type() !== 'debug') log(`[${m.type()}]`, m.text().slice(0, 1500)); });
  const seen = new Set(); p.on('pageerror', e => !seen.has(e.message) && seen.add(e.message) && log('[erreur]', e.message, (e.stack ?? '').split('\n').slice(1, 5).join('\n')));
  await p.goto(/^http/.test(query) ? query : base + query, { waitUntil: 'commit' }); log('page', T());
  await p.waitForFunction(process.env.READY ?? (/^http/.test(query) ? "!!document.querySelector(\"#ui button\")" : "window.ready"), null, { timeout: 40000 });
  log('prêt', T());
  for (let c of cmds) {
    let m, r; const c0 = Date.now(), slow = () => { const d = Date.now() - c0 - (c[0] === '@' ? +c.slice(1) : 0); if (d > 1500) log('lent', (d / 1000).toFixed(1) + ' s :', c.slice(0, 40)); };
    if (c.startsWith('=> ')) { shared = await p.evaluate(c.slice(3)); log('partage', shared); slow(); continue; }
    if (c.includes('@@')) { while (shared === null && !over) await p.waitForTimeout(100); c = c.replaceAll('@@', shared); }
    if (c[0] === '@') await p.waitForTimeout(+c.slice(1));
    // « taille=w,h » : change la fenêtre
    else if ((m = /^taille=(\d+),(\d+)$/.exec(c))) { await p.setViewportSize({ width: +m[1], height: +m[2] }); await p.waitForTimeout(250); }
    else if ((m = /^souris=([\d.]+),([\d.]+)$/.exec(c))) await p.mouse.move(+m[1], +m[2], { steps: 4 });
    // « doigts=x,y;x,y » : doigts posés en ce moment (TOUCH=1) ; « doigts= » : tous levés
    else if (c.startsWith('doigts=')) { cdp ??= await p.context().newCDPSession(p); const pts = c.slice(7).split(';').filter(Boolean).map((q, id) => { const [x, y] = q.split(',').map(Number); return { x, y, id }; }), type = !pts.length ? 'touchEnd' : pts.length !== nt ? (pts.length > nt ? 'touchStart' : 'touchEnd') : 'touchMove'; nt = pts.length; await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }); }
    else if ((m = /^(\w+)=([-\d.,]*)$/.exec(c))) { if (m[2]) { await p.evaluate(`dbg.cam = [${m[2]}]`); await p.waitForTimeout(500); } await p.screenshot({ path: `${dir}/${m[1]}.jpg`, type: 'jpeg', quality: 88 }); }
    else if (c === 'clic') (await p.mouse.down(), await p.mouse.up()); else if (c === 'bas') await p.mouse.down(); else if (c === 'haut') await p.mouse.up();
    else if (c === 'droit') await p.mouse.down({ button: 'right' }); else if (c === '/droit') await p.mouse.up({ button: 'right' });
    else if ((m = /^\+(\w+)$/.exec(c))) await p.keyboard.down(m[1]); else if ((m = /^-(\w+)$/.exec(c))) await p.keyboard.up(m[1]); else if ((m = /^!(\w+)$/.exec(c))) await p.keyboard.press(m[1]);
    else { r = await p.evaluate(c === 'perf' ? PERF : c).catch(e => 'erreur : ' + e.message); if (r !== undefined && r !== null) log(c.slice(0, 50).replaceAll('\n', ' ') + ' →', (typeof r === 'object' ? JSON.stringify(r) : String(r)).slice(0, 3000)); }
    slow();
  }
  }));
  await finish(0);
} catch (e) { console.log('échec', e.message.slice(0, 600)); await finish(1); }
