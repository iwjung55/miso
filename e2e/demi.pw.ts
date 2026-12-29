import { expect, test } from '@playwright/test';
import { checkAccessibility } from './accessibility';

test('a private first run respects reduced motion, shows the notices and saves the scarf', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const calls: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes('/api/')) calls.push(new URL(req.url()).pathname);
  });
  await page.goto('./');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(page).toHaveTitle('Demi · Caffeine & Sleep');
  await expect(page.locator('.intro-top')).toContainText('Demi');
  await expect(button('Play introduction')).toBeVisible();
  await expect(page.locator('.shell')).toHaveCount(0);
  await checkAccessibility(page);
  await button('Next scene').click();
  await expect(page.getByRole('heading')).toHaveText('What changed overnight?');
  await button('Next scene').click();
  await expect(page.getByRole('img', { name: 'Miso and a friend share a cup of tea' })).toBeVisible();
  const drawing = page.locator('.frame-art > svg[aria-hidden="false"]');
  await expect(drawing.locator('[data-part=head]')).toHaveCount(2);
  for (const head of await drawing.locator('[data-part=head]').all()) {
    await expect(head).toBeVisible();
    expect(await head.evaluate((node) => node.getBoundingClientRect().width)).toBeGreaterThan(30);
  }
  await page.getByRole('link', { name: 'Consumer Health Data Privacy Policy' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consumer Health Data Privacy Policy');
  await checkAccessibility(page);
  for (const [link, heading] of [
    ['Privacy', 'Privacy'],
    ['Terms', 'Terms & community guidelines'],
    ['Help', 'Help & support'],
  ]) {
    await page.getByRole('link', { name: link, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  }
  await page.getByRole('link', { name: 'Back to Demi' }).click();
  await button('Choose scarf').click();
  await button('Blueberry scarf').click();
  await expect(drawing).toHaveAttribute('data-scarf', 'Blueberry');
  await expect(drawing.locator('[data-part=scarf] path').first()).toHaveAttribute('fill', '#375a9b');
  await button('Start my day').click();
  await expect(button('Feed Miso')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /Miso’s notebook/ }).click();
  await expect(button('Blueberry scarf')).toHaveAttribute('aria-pressed', 'true');
  expect(calls).toEqual([]);
});

test('an imported night changes Miso, stays off the network and disappears on reload', async ({ page }) => {
  const now = Date.now() - 10000;
  await page.clock.setFixedTime(new Date(now));
  const file = (h: number) => ({
    name: 'export.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(
      `<HealthData><Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAsleepCore" startDate="${new Date(now - h * 3600000).toISOString()}" endDate="${new Date(now).toISOString()}"/></HealthData>`,
    ),
  });
  const uploads: string[] = [];
  page.on('request', (req) => {
    if (req.postDataBuffer() || req.url().includes('whoop')) uploads.push(new URL(req.url()).pathname);
  });
  await page.goto('./');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Start my day').click();
  for (const [hours, score, mood] of [
    [4, '50/100', 'Napping'],
    [7.5, '94/100', 'Playful'],
  ] as const) {
    await page.locator('.health-link').click();
    await page.getByText('Import Apple Health data', { exact: true }).click();
    await page.locator('.health-files input').setInputFiles(file(hours));
    await button(hours === 4 ? 'Import sleep' : 'Replace imported sleep').click();
    await expect(page.locator('.night-breakdown h2')).toContainText(score.split('/')[0]);
    await page.locator('.health-page a.back-today').first().click();
    await expect(page.locator('.rest-badge strong')).toHaveText(score);
    await expect(page.locator('.club-miso')).toHaveAttribute('data-mood', mood);
  }
  await page.reload();
  await expect(page.locator('.rest-badge strong')).toHaveCount(0);
  expect(uploads).toEqual([]);
});
