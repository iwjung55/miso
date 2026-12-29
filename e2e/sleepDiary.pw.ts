import { expect, test } from '@playwright/test';
import { checkAccessibility } from './accessibility';

test('an imported night can match a caffeine-free day without a rating, and only the confirmation survives reload', async ({
  page,
}) => {
  // The import worker uses real time. Wake yesterday in the browser's time zone,
  // then open Patterns after today's reset so the imported night isn't the default.
  const { noon, start, end, night } = await page.evaluate(() => {
    const today = new Date();
    const noon = today.setHours(12, 0, 0, 0);
    const wake = new Date(noon);
    wake.setDate(today.getDate() - 1);
    wake.setHours(7);
    const evening = new Date(wake);
    evening.setDate(wake.getDate() - 1);
    return {
      noon,
      start: new Date(wake.getTime() - 7 * 3600000).toISOString(),
      end: wake.toISOString(),
      night: evening.toLocaleDateString('sv-SE'),
    };
  });
  await page.clock.setFixedTime(noon);
  const xml = `<HealthData><Record type="HKCategoryTypeIdentifierSleepAnalysis"
    value="HKCategoryValueSleepAnalysisAsleepCore" startDate="${start}" endDate="${end}"/></HealthData>`;

  await page.goto('./#/health');
  await page.getByText('Import Apple Health data').click();
  await page.getByLabel('Apple Health ZIP or export.xml').setInputFiles({
    name: 'export.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(xml),
  });
  await page.getByRole('button', { name: 'Import sleep', exact: true }).click();
  await expect(page.getByText('1 night imported from Apple Health')).toBeVisible();
  await page.getByRole('link', { name: 'Patterns', exact: true }).click();

  const date = page.getByRole('combobox', { name: 'Night of' });
  const week = page.getByRole('region', { name: 'Weekly rest' });
  const comparison = page.getByRole('region', { name: 'Bedtime comparison' });
  const free = comparison.getByRole('checkbox', { name: 'No caffeine that day' });
  await expect(date).toHaveValue(night);
  await expect(week.locator('.night-origin')).toContainText('Apple Health export');
  await expect(comparison).toBeVisible();
  await expect(comparison).toContainText('No drink logged');
  await expect(free).not.toBeChecked();
  await checkAccessibility(page);

  await free.check();
  await expect(comparison).toContainText('Caffeine-free day');
  await expect(comparison).toContainText('1 night matched');
  await expect(free).toBeChecked();
  await expect(free).toBeEnabled();
  await checkAccessibility(page);

  await page.reload();
  await date.selectOption(night);
  await expect(comparison).toHaveCount(0);
  await expect(week).toContainText('0 of 7 mornings rated');
  await expect(page.getByRole('checkbox', { name: 'No caffeine that day' })).toBeChecked();
  await expect(page.getByText('0 mg confirmed')).toBeVisible();
});

test('the two-week list explains a late dose, follows the chosen week and uses completed nights only', async ({
  page,
}) => {
  const { noon, days } = await page.evaluate(() => {
    const noon = new Date().setHours(12, 0, 0, 0);
    const days = Array.from({ length: 10 }, (_, i) => {
      const morning = new Date(noon);
      morning.setDate(morning.getDate() - i - 1);
      const wake = morning.setHours(7);
      const evening = new Date(wake);
      evening.setDate(evening.getDate() - 1);
      const drink = i === 7 ? wake - 2 * 3600000 : evening.setHours(i % 2 ? 20 : 9);
      return {
        key: evening.toLocaleDateString('sv-SE'),
        drink,
        mg: i % 2 ? 180 : 48,
        wake,
        sleep: wake - (i % 2 ? 412 : 484) * 60000,
      };
    });
    return { noon, days };
  });
  await page.clock.setFixedTime(noon);
  await page.goto('./');
  await page.getByRole('button', { name: 'Start my day' }).click();
  await expect(page.locator('.pet-home')).toBeVisible();
  // Seed synthetic history only in this disposable browser. Day 7 includes a
  // 5 AM dose after the 4 AM reset but before the recorded 7 AM wake.
  await page.evaluate(async (rows) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('caffeine-tracker');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction('entries', 'readwrite');
    for (const { drink, mg } of rows.slice(1)) {
      tx.objectStore('entries').put({
        id: crypto.randomUUID(),
        metric: 'caffeine',
        startAt: drink,
        createdAt: drink,
        updatedAt: drink,
        tz: 'America/Los_Angeles',
        value: mg,
        data: { v: 1, label: 'Coffee' },
      });
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, days);
  await page.reload();
  await page.locator('.health-link').click();
  await page.getByText('Import Apple Health data').click();
  const xml =
    '<HealthData>' +
    days
      .map(
        ({ wake, sleep }) =>
          '<Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAsleepCore" startDate="' +
          new Date(sleep).toISOString() +
          '" endDate="' +
          new Date(wake).toISOString() +
          '"/>',
      )
      .join('') +
    '</HealthData>';
  await page
    .getByLabel('Apple Health ZIP or export.xml')
    .setInputFiles({ name: 'export.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) });
  await page.getByRole('button', { name: 'Import sleep', exact: true }).click();
  await expect(page.locator('.recent-rest')).toBeVisible();
  await page.getByRole('link', { name: 'Patterns', exact: true }).click();
  const comparison = page.getByRole('region', { name: 'Bedtime comparison' });
  const summary = comparison.locator('summary');
  // A caffeine-free day can carry residual caffeine from older logs.
  await comparison.getByRole('checkbox', { name: 'No caffeine that day' }).check();
  await expect(comparison).toContainText('from earlier days');
  await expect(comparison).toContainText('Median time asleep');
  await summary.click();
  const rows = comparison.locator('li button');
  await expect(rows).toHaveCount(10);
  await checkAccessibility(page);
  await rows.last().click();
  await expect(comparison.getByRole('heading')).toBeFocused();
  await expect(page.locator('#night-of')).toHaveValue(days[9]!.key);
  await expect(page.locator('.week-days [aria-current]')).toHaveCount(1);
  await expect(comparison).toContainText('Last drink at');
  await rows.nth(7).click();
  await expect(page.locator('#night-of')).toHaveValue(days[7]!.key);
  await expect(comparison).toContainText('No drink logged');
  await comparison.getByRole('checkbox', { name: 'No caffeine that day' }).check();
  await expect(comparison).toContainText('We left this night out');
  await expect(comparison).toContainText('after your day reset');
  await expect(summary).toContainText('9 of 10 nights matched');
  await expect(page.locator('.week-days [aria-current]')).toHaveCount(1);
  // Restoring the same tab after a long break must retire the entire import.
  await page.clock.setFixedTime(noon + 16 * 86400000);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(comparison).toHaveCount(0);
  await page.getByRole('link', { name: 'Today', exact: true }).first().click();
  await expect(page.locator('.health-link')).toContainText('Import Apple Health');
  await page.locator('.health-link').click();
  await page.getByText('Import Apple Health data').click();
  await expect(page.getByRole('button', { name: 'Clear import' })).toHaveCount(0);
});
