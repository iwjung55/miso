import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { compiled } from '../server/serve.mjs';

// The phone preview uses compiled(), not Vite's static file middleware.
// Exercise its actual allowlist on a disposable loopback origin without TLS setup.
test('the private phone server installs both prints and can open a sleep export offline', async ({
  page,
  context,
  baseURL,
  request,
}) => {
  const prefix = new URL(baseURL!).pathname;
  const server = createServer((req, res) => compiled(req, res, prefix));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing private test port');
    const url = 'http://127.0.0.1:' + address.port + prefix;
    for (const file of ['shore.webp', 'moonrise.webp']) {
      const response = await request.get(url + file + '?v=1');
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toBe('image/webp');
    }
    expect((await request.get(url + 'other.webp')).status()).toBe(404);
    expect((await request.get(url + 'package.json')).status()).toBe(404);
    await page.goto(url);
    await page.getByRole('button', { name: 'Start my day' }).click();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('.club-miso')).toBeVisible();
    for (const file of ['shore.webp', 'moonrise.webp']) {
      const print = await page.evaluate(async (path) => {
        const res = await fetch(path);
        return [res.ok, res.headers.get('Content-Type')];
      }, file);
      expect(print).toEqual([true, 'image/webp']);
    }
    const wake = Date.now() - 60_000;
    const xml =
      '<HealthData><Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAsleepCore" startDate="' +
      new Date(wake - 7 * 3600000).toISOString() +
      '" endDate="' +
      new Date(wake).toISOString() +
      '"/></HealthData>';
    await page.locator('.health-link').click();
    await page.getByText('Import Apple Health data').click();
    await page.getByLabel('Apple Health ZIP or export.xml').setInputFiles({
      name: 'export.xml',
      mimeType: 'application/xml',
      buffer: Buffer.from(xml),
    });
    await page.getByRole('button', { name: 'Import sleep', exact: true }).click();
    await expect(page.locator('.night-breakdown')).toContainText('7h asleep');
  } finally {
    await context.setOffline(false);
    server.close();
    server.closeAllConnections();
  }
});
