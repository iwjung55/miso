import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { relay } from './server/serve.mjs';

const plugTea = (server: import('vite').ViteDevServer | import('vite').PreviewServer) => {
  const tea = relay(server.config.base);
  server.middlewares.use(tea.middleware);
  server.httpServer?.once('close', tea.close);
};
const tea: Plugin = { name: 'tea', configureServer: plugTea, configurePreviewServer: plugTea };

/**
 * Strict Content-Security-Policy for production builds only (Vite's dev
 * server injects inline scripts). Tea rooms use a same-origin endpoint.
 * The offline tracker needs no external hosts.
 */
const csp: Plugin = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml(html) {
    const policy = [
      "default-src 'self'",
      "script-src 'self'",
      "worker-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      "img-src 'self' data: blob:",
      "connect-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
    ].join('; ');
    return html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
    );
  },
};

/** Files from public/ the offline shell needs (paths relative to the app's base). */
const PUBLIC_SHELL = [
  './',
  'manifest.webmanifest',
  'shore.webp', 'moonrise.webp',
  'icon.svg',
  'font-licenses.txt',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

/**
 * Emits dist/sw.js from sw/sw.template.js with the exact list of built
 * files to precache, including version changes to fixed-name public assets.
 */
const serviceWorker: Plugin = {
  name: 'service-worker',
  apply: 'build',
  // The transformed HTML must be available before the worker manifest is made.
  enforce: 'post',
  generateBundle(_, bundle) {
    const built = Object.keys(bundle).filter((f) => f.startsWith('assets/') && !f.endsWith('.woff'));
    const precache: Record<string, string> = {};
    for (const path of [...PUBLIC_SHELL, ...built].sort()) {
      const file = bundle[path === './' ? 'index.html' : path];
      const bytes = file
        ? file.type === 'chunk'
          ? file.code
          : file.source
        : readFileSync(new URL('./public/' + path, import.meta.url));
      // A missing static file can come back with HTTP 200 and the host's
      // fallback HTML. Only activate after the complete release matches.
      precache[path] = 'sha256-' + createHash('sha256').update(bytes).digest('base64');
    }
    const template = readFileSync(new URL('./sw/sw.template.js', import.meta.url), 'utf8');
    const manifest = JSON.stringify(precache, null, 2);
    const version = createHash('sha256').update(manifest).update(template).digest('hex').slice(0, 12);
    const source = template.replace('__VERSION__', version).replace('__PRECACHE__', manifest);
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
};

export default defineConfig({
  // GitHub Pages serves the app from /<repo>/; the deploy workflow sets BASE_PATH.
  base: process.env.BASE_PATH ?? '/',
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.daymark/**', '**/*.db*'] } },
  // Keep React stable across updates to the diary and illustrations. Both chunks are pre-cached.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }],
        },
      },
    },
  },
  plugins: [tea, react(), csp, serviceWorker],
  test: {
    environment: 'node',
  },
});
