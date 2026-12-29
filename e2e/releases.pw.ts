import { logDrink } from './logDrink';
import { test, expect, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { createHash } from 'node:crypto';
import { once } from 'node:events';

// Isolated loopback server. Simulate a static host returning a portal, then
// publishing HTML before the matching JavaScript has reached the server.
const types: Record<string, string> = {
  '.html': 'text/html',
  '.txt': 'text/plain; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
const digest = (s: string) => createHash('sha256').update(s).digest('base64');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function update(page: Page) {
  return page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const done = new Promise<string>((resolve) => {
      reg.addEventListener(
        'updatefound',
        () => {
          const worker = reg.installing!;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'activated' || worker.state === 'redundant') resolve(worker.state);
          });
        },
        { once: true },
      );
    });
    await reg.update();
    return done;
  });
}

test('a partial update cannot strand a launch, replace a draft or lose the offline log', async ({
  page,
  context,
  baseURL,
}) => {
  const prefix = new URL(baseURL!).pathname;
  const app = readFileSync('dist/index.html', 'utf8');
  const sw = readFileSync('dist/sw.js', 'utf8');
  const js = 'assets/' + readdirSync('dist/assets').find((name) => /^index-.*\.js$/.test(name))!;
  const next = 'assets/index-next.js';
  const newer = app.replace(js, next).replace('<html ', '<html data-release="new" ');
  const files = new Map(
    [
      'index.html',
      'icon.svg',
      'shore.webp',
      'moonrise.webp',
      'font-licenses.txt',
      'manifest.webmanifest',
      ...['icons', 'assets'].flatMap((folder) => readdirSync('dist/' + folder).map((name) => folder + '/' + name)),
    ].map((file) => [file, readFileSync('dist/' + file)]),
  );
  let phase = 'initial';
  const server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://localhost').pathname;
    if (!path.startsWith(prefix)) {
      res.writeHead(404).end();
      return;
    }
    const file = path.slice(prefix.length) || 'index.html';
    const changed = phase === 'incomplete' || phase === 'complete';
    let body: string | Buffer | undefined = files.get(file);
    if (file === 'sw.js')
      body = changed
        ? sw
            .replace(/const VERSION = '[^']+';/, "const VERSION = '" + phase + "';")
            .replaceAll(js, next)
            .replaceAll(digest(app), digest(newer))
        : sw;
    if (file === 'index.html' && changed) body = newer;
    if (file === next) body = phase === 'complete' ? files.get(js) : app;
    const portal = phase === 'portal' && file === 'index.html';
    if (portal) body = '<!doctype html><title>Sign in to Wi-Fi</title>';
    if (!body) {
      res.writeHead(404).end();
      return;
    }
    res
      .writeHead(200, { 'Content-Type': types[extname(file)]!, 'Cache-Control': 'no-store', Vary: 'Origin' })
      .end(body);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing HTTP port');
    const url = 'http://127.0.0.1:' + address.port + prefix;
    await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
    await page.goto(url);
    await button(page, 'Start my day').click();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await logDrink(page, 'Espresso', 64);
    await expect(page.getByText('64 mg logged')).toBeVisible();

    phase = 'portal';
    await page.goto(url + 'index.html?launch=shortcut');
    await expect(page.getByText('64 mg logged')).toBeVisible({ timeout: 2600 });
    await button(page, 'Set a goal').click();
    await page.locator('input[name=goal]').fill('Finish the sketch');
    phase = 'incomplete';
    expect(await update(page)).toBe('redundant');
    expect(await page.evaluate(async () => (await caches.keys()).some((key) => key.endsWith(':incomplete')))).toBe(
      false,
    );
    const other = await context.newPage();
    await other.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
    await other.goto(url);
    await expect(other.getByText('64 mg logged')).toBeVisible();
    await expect(other.locator('html')).not.toHaveAttribute('data-release', 'new');
    await other.getByRole('link', { name: 'Settings', exact: true }).click();
    await expect(other.getByText('Ready offline in this browser.')).toBeVisible();
    phase = 'complete';
    expect(await update(page)).toBe('activated');
    await expect(page.locator('input[name=goal]')).toHaveValue('Finish the sketch');
    await expect(button(other, 'Reload Demi')).toBeVisible();
    await context.setOffline(true);
    expect(await other.evaluate(async (url) => (await fetch(url)).ok, url + js)).toBe(true);
    await button(page, 'Save goal').click();
    await expect(page.getByRole('heading', { name: 'Finish the sketch' })).toBeVisible();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-release', 'new');
    await expect(page.getByRole('heading', { name: 'Finish the sketch' })).toBeVisible();
    await expect(page.getByText('64 mg logged')).toBeVisible();
    await button(other, 'Reload Demi').click();
    await expect(other.getByText('Ready offline in this browser.')).toBeVisible();
    await other.getByRole('link', { name: 'Today', exact: true }).click();
    await expect(other.getByRole('heading', { name: 'Finish the sketch' })).toBeVisible();
    const urls = await page.evaluate(async () => {
      const rows = await Promise.all(
        (await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)),
      );
      return rows.flat();
    });
    expect(urls.length).toBeGreaterThan(4);
    expect(urls.every((x) => x.startsWith(url) && !/[?#]/.test(x))).toBeTruthy();
  } finally {
    server.close();
    server.closeAllConnections();
  }
});

test('repair an evicted offline shell without resetting a log', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await button(page, 'Start my day').click();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await logDrink(page, 'Espresso', 64);
  await expect(page.getByText('64 mg logged')).toBeVisible();
  const removed = await page.evaluate(async () => {
    const { scope } = await navigator.serviceWorker.ready;
    const key = (await caches.keys()).find((key) => key.startsWith('caffeine-tracker-' + scope + ':'))!;
    return (await caches.open(key)).delete(scope, { ignoreVary: true });
  });
  expect(removed).toBe(true);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(button(page, 'Retry offline setup')).toBeVisible();
  await button(page, 'Retry offline setup').click();
  await expect(page.getByText('Ready offline in this browser.')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Ready offline in this browser.')).toBeVisible();
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(page.getByText('64 mg logged')).toBeVisible();
});

test('blocked worker access keeps settings and logging usable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'serviceWorker', {
      get() {
        throw new DOMException('Blocked', 'SecurityError');
      },
    });
  });
  await page.goto('./');
  await button(page, 'Start my day').click();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.getByText('Offline access is unavailable in this browser.')).toBeVisible();
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await logDrink(page, 'Espresso', 64);
  await expect(page.getByText('64 mg logged')).toBeVisible();
});
