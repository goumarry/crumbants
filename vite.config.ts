import { defineConfig } from 'vite';

export default defineConfig({
  base: './', optimizeDeps: { include: ['peerjs'] },                       // CrazyGames sert le jeu depuis un sous-dossier
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500, modulePreload: false },
  worker: { format: 'es' },
  server: { port: 5199, strictPort: true, host: '127.0.0.1' },
});
