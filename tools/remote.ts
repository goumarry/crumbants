// Pilotage de la page depuis tools/gpu.mjs (développement seulement) : exécute les ordres reçus et renvoie résultats et images.
const HOST = 'http://127.0.0.1:5198';
const post = (kind: string, body: string | Blob) => fetch(`${HOST}/${kind}`, { method: 'POST', body, mode: 'no-cors' });
for (const k of ['error', 'warn'] as const) { const o = console[k].bind(console); console[k] = (...a: unknown[]) => { o(...a); void post('log', `[${k}] ${a.join(' ').slice(0, 1500)}`); }; }
addEventListener('error', e => void post('log', `[erreur] ${e.message} ${e.error?.stack ?? ''}`.slice(0, 800)));
addEventListener('unhandledrejection', e => void post('log', `[promesse] ${e.reason?.stack ?? e.reason}`.slice(0, 800)));
export async function remote(ready: () => boolean) {
  while (!ready()) await new Promise(r => setTimeout(r, 50));
  for (;;) {
    const cmd = await (await fetch(HOST + '/next')).text();
    if (cmd === 'quit') { await post('done', 'fin'); window.close(); return; }
    let r: unknown;
    try { r = await (0, eval)(cmd); } catch (e) { r = 'erreur : ' + (e as Error).stack; }
    await post('done', r instanceof Blob ? r : typeof r === 'object' ? JSON.stringify(r) : String(r));
  }
}
