import { circle, circleHandler } from './circle.mjs';
import { createReadStream } from 'node:fs';
import { join, extname } from 'node:path';
import { endpoint, tables } from './tea.mjs';
import { whoop } from './whoop.mjs';

// Vite builds the offline manifest using this same, explicit list. Missing a
// single response would prevent the service worker installing the whole app.
export const PUBLIC_SHELL = Object.freeze([
  './',
  'manifest.webmanifest',
  'shore.webp',
  'moonrise.webp',
  'icon.svg',
  'font-licenses.txt',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
]);

// Serve only the compiled app. No source, uploads, arbitrary files, or directory listings.
const mime = {
  '.txt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};
export function compiled(req, res, base = '/') {
  const path = req.url.split('?')[0];
  const name = path.slice(base.length) || 'index.html';
  const type = mime[extname(name)];
  if (
    !path.startsWith(base) ||
    !type ||
    !['GET', 'HEAD'].includes(req.method) ||
    !(PUBLIC_SHELL.includes(name) || /^(index\.html|sw\.js|(?:icons|assets)\/[\w.~-]+)$/.test(name))
  ) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader('Content-Type', type);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cache-Control', 'no-cache');
  createReadStream(join('dist', name))
    .on('error', () => res.writeHead(404).end())
    .pipe(res);
}
export function relay(base = '/', file = process.env.CIRCLE_DB || '.daymark/circle.db') {
  const rooms = tables();
  const api = endpoint(rooms);
  const health = whoop(base, { env: { ...process.env, CIRCLE_DB: file } });
  let store, circleApi;
  const cleanup = setInterval(() => {
    rooms.sweep(Date.now());
    store?.clean();
    health.clean();
  }, 5000);
  cleanup.unref();
  return {
    middleware(req, res, next) {
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
      res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const path = req.url.split('?')[0];
      if (path === base + 'api/whoop' || path === base + 'api/whoop/callback')
        return health.handle(req, res);
      if (req.url === base + 'api/circle') {
        if (!circleApi) {
          try {
            store = circle(file);
            circleApi = endpoint(null, undefined, circleHandler(store));
          } catch {
            return res.writeHead(503).end();
          }
        }
        return circleApi(req, res);
      }
      if (req.url === base + 'api/tea') return api(req, res);
      next();
    },
    close() {
      clearInterval(cleanup);
      store?.close();
      health.close();
    },
  };
}
