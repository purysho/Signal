import { readFileSync, readdirSync, statSync, unlinkSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const root = fileURLToPath(new URL('.', import.meta.url));
const APP_VERSION = '1.0.0';

function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

/** Generates a versioned, base-aware service worker after the production build. */
function signalServiceWorker(isDesktop: boolean): Plugin {
  let outDir = 'dist';
  let base = '/Signal/';
  return {
    name: 'signal-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(root, config.build.outDir);
      base = config.base;
    },
    closeBundle() {
      const swFile = join(outDir, 'sw.js');
      if (isDesktop) {
        if (existsSync(swFile)) unlinkSync(swFile);
        return;
      }
      const template = readFileSync(resolve(root, 'scripts/sw-template.js'), 'utf8');
      const precache = listFiles(outDir)
        .map((file) => relative(outDir, file).replaceAll('\\', '/'))
        .filter((file) => file !== 'sw.js' && !file.endsWith('.map') && !file.endsWith('.txt'))
        .map((file) => `${base}${file}`);
      precache.push(base);
      const output = template
        .replace('__SIGNAL_VERSION__', APP_VERSION)
        .replace('__SIGNAL_PRECACHE__', JSON.stringify([...new Set(precache)], null, 2))
        .replace('__SIGNAL_BASE__', base);
      writeFileSync(swFile, output);
    },
  };
}

export default defineConfig(({ mode }) => {
  const isDesktop = mode === 'desktop';
  return {
    base: isDesktop ? './' : '/Signal/',
    plugins: [react(), signalServiceWorker(isDesktop)],
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      sourcemap: false,
      target: 'es2022',
      rollupOptions: {
        input: {
          main: resolve(root, 'index.html'),
          display: resolve(root, 'display.html'),
        },
      },
    },
    server: { port: 5173, strictPort: true },
    preview: { port: 4173, strictPort: true },
  };
});
