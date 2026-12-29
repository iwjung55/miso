import { expect, test, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';

const fixed = new Date('2026-12-20T10:00:00-08:00');
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const today = (page: Page) => page.getByRole('link', { name: 'Today', exact: true }).first().click();
const open = (page: Page) => page.locator('.health-link').click();
const score = (page: Page) => page.locator('.rest-badge strong');
async function bridge(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'webkit', {
      configurable: true,
      value: {
        messageHandlers: {
          daymarkHealth: {
            async postMessage({ action }: { action: string }) {
              if (action === 'connect') localStorage.setItem('fixture.connected', '1');
              if (action === 'disconnect') localStorage.removeItem('fixture.connected');
              if (action === 'sync') {
                if (!localStorage.getItem('fixture.connected')) throw Error('no permission');
                const asleepMin = +(localStorage.getItem('fixture.minutes') || '420');
                return {
                  nights: asleepMin
                    ? [{ id: 'private', wakeAt: Date.parse('2026-12-20T07:30:00-08:00'), asleepMin }]
                    : [],
                };
              }
              return { available: true, connected: !!localStorage.getItem('fixture.connected') };
            },
          },
        },
      },
    });
  });
}
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(fixed);
});

test('ordinary browser explains device and server prerequisites without collecting sleep', async ({
  page,
}) => {
  await page.goto('./#/health');
  if (process.env.VITE_ENABLE_WHOOP === 'true')
    await expect(page.getByText('Server setup required')).toBeVisible();
  else await expect(page.locator('body')).not.toContainText('WHOOP');
  await expect(page.getByText(/Requires the Demi iPhone/)).toBeVisible();
  await checkAccessibility(page);
  await today(page);
  await expect(score(page)).toHaveCount(0);
});

test('Apple sync replaces a check-in, reacts to observer events, survives reopening and erases', async ({
  page,
}) => {
  await bridge(page);
  await page.goto('./');
  await click(page, 'Start my day');
  await page.locator('.rest-morning summary').click();
  await click(page, 'So-so');
  await open(page);
  await click(page, 'Connect Apple Health');
  await expect(page.locator('.night-breakdown')).toContainText('7h asleep');
  await today(page);
  await expect(score(page)).toHaveText('88/100');
  await expect(page.locator('.club-miso')).toHaveAttribute('data-mood', 'Playful');
  await expect(page.locator('.rest-morning')).toHaveCount(0);
  await page.reload();
  await expect(score(page)).toHaveText('88/100');
  await page.evaluate(() => {
    localStorage.setItem('fixture.minutes', '220');
    dispatchEvent(new Event('daymark-health-changed'));
  });
  await expect(score(page)).toHaveText('46/100');
  await expect(page.locator('.nap-cat')).toHaveCount(1);
  await page.getByRole('link', { name: 'Patterns', exact: true }).click();
  await expect(page.locator('.week-top')).toContainText('46 / 100');
  await expect(page.locator('.night-origin')).toContainText('3h 40m');
  await checkAccessibility(page);
  await expect(page.getByRole('button', { name: 'So-so', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  const download = page.waitForEvent('download');
  await click(page, 'Export backup (.json)');
  const raw = await (await download).createReadStream();
  let text = '';
  for await (const chunk of raw) text += chunk;
  expect(text).not.toMatch(/wakeAt|asleepMin|fixture|health|whoop|apple/i);
  expect(JSON.parse(text).rest).toHaveLength(1);
  await click(page, 'Erase personal data…');
  await click(page, 'Erase all my data');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('fixture.connected'))).toBeNull();
  await today(page);
  // Reset removes onboarding consent along with the local diary.
  await click(page, 'Start my day');
  await page.locator('.rest-morning summary').click();
  await expect(page.getByRole('button', { name: 'So-so', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(score(page)).toHaveCount(0);
});

test.describe('Optional WHOOP-enabled build', () => {
  test.skip(process.env.VITE_ENABLE_WHOOP !== 'true', 'Provider disabled in Apple-only builds');
  test('WHOOP consent, dual-source preference, empty data and disconnect restore the diary', async ({
    page,
  }) => {
    await bridge(page);
    let allowed = false;
    const actions: string[] = [];
    await page.route('**/api/whoop', async (route) => {
      const { action } = route.request().postDataJSON();
      actions.push(action);
      if (action === 'disconnect') allowed = false;
      return route.fulfill({
        json:
          action === 'connect'
            ? { url: 'https://api.prod.whoop.com/oauth/oauth2/auth?state=testing1' }
            : action === 'sync'
              ? {
                  nights: [
                    { wakeAt: fixed.getTime() - 60000, asleepMin: 410, recovery: 60, performance: 90 },
                  ],
                }
              : { configured: true, connected: allowed, revoked: true },
      });
    });
    await page.goto('./');
    const origin = new URL(page.url()).origin;
    await page.route('https://api.prod.whoop.com/**', async (route) => {
      allowed = true;
      return route.fulfill({ status: 303, headers: { location: origin + '/#/health?whoop=connected' } });
    });
    await click(page, 'Start my day');
    expect(actions).toEqual([]);
    await open(page);
    await click(page, 'Connect WHOOP');
    await expect(page.locator('.night-breakdown')).toContainText('72 / 100');
    await click(page, 'Connect Apple Health');
    await page.getByLabel('When both recorded a night').selectOption('apple');
    await expect(page.locator('.night-breakdown')).toContainText('88 / 100');
    await page.getByLabel('Sleep goal').selectOption('540');
    await expect(page.locator('.night-breakdown')).toContainText('78 / 100');
    await checkAccessibility(page);
    await page.evaluate(() => {
      localStorage.setItem('fixture.minutes', '0');
      dispatchEvent(new Event('daymark-health-changed'));
    });
    await expect(page.locator('.night-breakdown')).toContainText('72 / 100');
    await click(page, 'Disconnect WHOOP');
    await click(page, 'Disconnect WHOOP');
    await expect.poll(() => allowed).toBe(false);
    await today(page);
    await expect(score(page)).toHaveCount(0);
    await expect(page.locator('.rest-morning')).toHaveCount(0);
    await open(page);
    await click(page, 'Disconnect Apple Health');
    await click(page, 'Disconnect Apple Health');
    await today(page);
    await expect(page.locator('.rest-morning')).toBeVisible();
  });

  test('canceled WHOOP authorization leaves the morning diary available and imports nothing', async ({
    page,
  }) => {
    const calls: string[] = [];
    await page.route('**/api/whoop', (route) => {
      const { action } = route.request().postDataJSON();
      calls.push(action);
      return route.fulfill({
        json:
          action === 'connect'
            ? { url: 'https://api.prod.whoop.com/oauth/oauth2/auth?state=testing2' }
            : { configured: true, connected: false },
      });
    });
    await page.goto('./');
    const origin = new URL(page.url()).origin;
    await page.route('https://api.prod.whoop.com/**', (route) =>
      route.fulfill({ status: 303, headers: { location: origin + '/#/health?whoop=error' } }),
    );
    await click(page, 'Start my day');
    await open(page);
    await click(page, 'Connect WHOOP');
    await expect(page.getByRole('alert')).toContainText('didn’t finish');
    await expect(page.getByRole('button', { name: 'Reconnect WHOOP' })).toBeVisible();
    await today(page);
    await expect(page.locator('.rest-morning')).toBeVisible();
    await expect(score(page)).toHaveCount(0);
    expect(calls).not.toContain('sync');
  });

  test('a server session needs explicit local consent and offline erase retries unlink before any import', async ({
    page,
  }) => {
    let canRemove = false;
    const calls: string[] = [];
    await page.route('**/api/whoop', (route) => {
      const { action } = route.request().postDataJSON();
      calls.push(action);
      if (action === 'disconnect' && !canRemove) return route.abort();
      return route.fulfill({
        json:
          action === 'sync'
            ? { nights: [{ wakeAt: fixed.getTime() - 60000, asleepMin: 420, recovery: 60, performance: 90 }] }
            : { configured: true, connected: !canRemove, revoked: true },
      });
    });
    await page.goto('./');
    await click(page, 'Start my day');
    await open(page);
    await expect(page.getByText('Access available on this device')).toBeVisible();
    expect(calls).toEqual(['status']);
    await click(page, 'Connect WHOOP');
    await expect(page.locator('.night-breakdown')).toContainText('72 / 100');
    await today(page);
    await page.getByRole('button', { name: /Miso’s notebook/ }).click();
    await expect(page.locator('.book-sleep')).toContainText('WHOOP · 7h asleep · 72/100');
    await expect(page.locator('.page-caption')).toContainText('Day 1 together');
    await click(page, 'Close');
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    await click(page, 'Erase personal data…');
    await click(page, 'Erase all my data');
    await expect.poll(() => calls.includes('disconnect')).toBe(true);
    await today(page);
    await expect(score(page)).toHaveCount(0);
    await expect(page.locator('.health-link')).toContainText('Finishing disconnect');
    canRemove = true;
    await page.reload();
    await expect(page.locator('.health-link')).toContainText('Connect sleep data');
    expect(calls.filter((a) => a === 'disconnect').length).toBeGreaterThan(1);
    expect(calls.filter((a) => a === 'sync')).toHaveLength(1);
    await page.getByRole('button', { name: /Miso’s notebook/ }).click();
    await expect(page.locator('.book-sleep')).toHaveCount(0);
    await expect(page.getByText('A new kitten')).toBeVisible();
  });
});
