// Read only local drafts. No web server, remote assets or health data required.
import { chromium, webkit } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { existsSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const pages = [
  'Start-here.html',
  'site/index.html',
  'site/privacy/index.html',
  'site/terms/index.html',
  'site/consumer-health/index.html',
];
const failures = new Set();
const useChrome = process.env.ENGINE === 'chromium';
const browser = await (useChrome
  ? chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined })
  : webkit.launch());
try {
  for (const width of [320, 1200]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, offline: true });
    const page = await context.newPage();
    page.on('pageerror', (e) => failures.add(e.message));
    const consoleError = (m) => {
      if (m.type() === 'error') failures.add(m.text().slice(0, 100));
    };
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) failures.add('External request ' + r.url());
    });
    for (const path of pages) {
      page.on('console', consoleError);
      await page.goto(pathToFileURL('store-kit/' + path).href);
      const details = await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((img) => img.decode()));
        return {
          loaded: [...document.images].every((img) => img.complete && img.naturalWidth > 0),
          overflow: document.documentElement.scrollWidth - innerWidth,
          theme: getComputedStyle(document.body).backgroundColor,
          links: [...document.links].map((a) => a.href),
          heading: document.querySelectorAll('h1').length,
        };
      });
      assert.ok(
        details.overflow <= 1 &&
          details.loaded &&
          details.heading === 1 &&
          details.theme !== 'rgba(0, 0, 0, 0)',
        JSON.stringify({ path, width, details }),
      );
      for (const link of details.links)
        if (link.startsWith('file:')) assert.ok(existsSync(fileURLToPath(link)), link);
      // Scope console checks to the page itself. Screenshots inject CSS and
      // axe uses XHR to inspect stylesheets, both constrained on file URLs.
      page.off('console', consoleError);
      if (process.env.SHOTS && pages.indexOf(path) <= 1)
        await page.screenshot({
          path: process.env.SHOTS + '/kit-' + pages.indexOf(path) + '-' + width + '.png',
        });
      if (useChrome) {
        const { violations } = await new AxeBuilder({ page }).analyze();
        for (const issue of violations) failures.add(path + ': ' + issue.id + ' ' + issue.nodes[0].target);
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}
assert.deepEqual([...failures], []);
console.log('Kit and four notice pages passed with local assets at 320 and 1200 px.');
