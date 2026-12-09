// Vite plugin: `virtual:asset-index` lists the files that actually exist under public/assets.
// The game only queues loads for art that's there, so a missing optional PNG (a stage
// background, a pose not drawn yet) never makes Phaser log a load error.
// In dev, adding or removing a file reloads the page with a fresh list.
// Plain JS (not TS) so the client's tsconfig doesn't need Node's type definitions.
/* global URL */
import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export function assetIndex() {
  const id = 'virtual:asset-index';
  const resolved = '\0' + id;
  const publicDir = fileURLToPath(new URL('./public', import.meta.url));
  const root = join(publicDir, 'assets');
  const list = (dir) => {
    const out = [];
    let names;
    try {
      names = readdirSync(dir);
    } catch {
      return out;
    }
    for (const name of names) {
      if (name.startsWith('.')) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) out.push(...list(full));
      else out.push(relative(publicDir, full).split(sep).join('/'));
    }
    return out;
  };
  return {
    name: 'asset-index',
    resolveId: (source) => (source === id ? resolved : null),
    load: (key) => (key === resolved ? `export default ${JSON.stringify(list(root))};` : null),
    configureServer(server) {
      const refresh = (file) => {
        if (!file.startsWith(root)) return;
        const mod = server.moduleGraph.getModuleById(resolved);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.add(root);
      server.watcher.on('add', refresh);
      server.watcher.on('unlink', refresh);
    },
  };
}
