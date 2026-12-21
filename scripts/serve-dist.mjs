#!/usr/bin/env node
// Tiny dependency-free static server for the production build.
// Mirrors GitHub Pages: Signal lives under /Signal/, never at the domain root.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = join(ROOT, 'dist');
const BASE = '/Signal/';
const HOST = process.env.SIGNAL_HOST || '127.0.0.1';
const PORT = Number(process.env.SIGNAL_PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

function resolveFile(pathname) {
  const relative = decodeURIComponent(pathname.slice(BASE.length));
  const candidate = resolve(DIST, normalize(relative));
  if (candidate !== DIST && !candidate.startsWith(DIST + sep)) return null;
  if (!existsSync(candidate)) return null;
  const stats = statSync(candidate);
  if (stats.isDirectory()) {
    const index = join(candidate, 'index.html');
    return existsSync(index) ? index : null;
  }
  return candidate;
}

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('No dist/index.html found. Run "npm run build" before "npm run serve:dist".');
  process.exit(1);
}

const server = createServer((req, res) => {
  if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
    send(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
    return;
  }
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  } catch {
    send(res, 400, 'Bad Request');
    return;
  }
  if (url.pathname === '/' || url.pathname === '/Signal') {
    send(res, 302, 'Found', { Location: BASE });
    return;
  }
  if (!url.pathname.startsWith(BASE)) {
    send(res, 404, 'Not Found');
    return;
  }
  if (url.pathname === BASE) {
    // Keep the canonical Pages URL (with trailing slash) for relative asset URLs.
    res.writeHead(200, {
      'Content-Type': MIME['.html'],
      'Cache-Control': 'no-cache',
      Link: '</Signal/sw.js>; rel=serviceworker',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(join(DIST, 'index.html')).pipe(res);
    return;
  }
  const file = resolveFile(url.pathname);
  if (!file) {
    send(res, 404, 'Not Found');
    return;
  }
  const ext = extname(file).toLowerCase();
  const isShell = ext === '.html' || file.endsWith('sw.js') || file.endsWith('manifest.webmanifest');
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': isShell ? 'no-cache' : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  createReadStream(file).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Signal production build: http://${HOST}:${PORT}${BASE}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
