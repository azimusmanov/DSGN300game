import { defineConfig } from 'vite';
import { assetIndex } from './asset-index.plugin.mjs';

export default defineConfig({
  // Relative asset paths so the build works from any static host or subfolder.
  base: './',
  server: { port: 5173, host: true },
  // virtual:asset-index: only existing art gets loaded (no console errors for missing PNGs).
  plugins: [assetIndex()],
  build: {
    target: 'es2020',
    // Phaser alone is ~1.2 MB; that's expected for a game.
    chunkSizeWarningLimit: 2000,
    // Phaser in its own chunk: it never changes, so browsers keep it cached between our updates.
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'phaser', test: /node_modules[\\/]phaser/ }] } },
    },
  },
});
