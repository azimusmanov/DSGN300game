import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths so the build works from any static host or subfolder.
  base: './',
  server: { port: 5173, host: true },
  build: {
    target: 'es2020',
    // Phaser alone is ~1.2 MB; that's expected for a game.
    chunkSizeWarningLimit: 2000,
  },
});
