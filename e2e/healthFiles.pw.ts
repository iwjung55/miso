import { expect, test } from '@playwright/test';
import { TextReader, Uint8ArrayWriter, ZipWriter } from '@zip.js/zip.js/lib/zip-core-native.js';

test('Apple Health import needs consent, replaces only on success, and disappears on clear or reload', async ({
  page,
}) => {
  // Use a recent instant because the dedicated import worker has its own clock.
  const now = Date.now() - 1000;
  await page.clock.setFixedTime(new Date(now));
  const stamp = (hours: number) => new Date(now - hours * 3600000).toISOString();
  const xml = `<HealthData><Record type="HKCategoryTypeIdentifierSleepAnalysis"
    value="HKCategoryValueSleepAnalysisAsleepCore" startDate="${stamp(7)}" endDate="${stamp(0)}"/></HealthData>`;
  const archive = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  await archive.add('apple_health_export/export.xml', new TextReader(xml));
  const zip = { name: 'export.zip', mimeType: 'application/zip', buffer: Buffer.from(await archive.close()) };
  const plain = { name: 'export.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) };

  await page.goto('./#/health');
  await page.getByText('Import Apple Health data').click();
  const files = page.locator('.health-files');
  const input = files.locator('input[type=file]');
  const reading = page.locator('.night-breakdown');
  const button = (name: string) => files.getByRole('button', { name, exact: true });
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.postDataBuffer()) uploads.push(request.url());
  });
  await input.setInputFiles(zip);
  await expect(button('Import sleep')).toBeVisible();
  await expect(reading).toHaveCount(0);
  await button('Cancel').click();
  await input.setInputFiles(zip);
  await button('Import sleep').click();
  await expect(reading).toContainText('7h asleep');
  await expect(reading).toContainText('Apple Health export');
  await input.setInputFiles({ ...plain, buffer: Buffer.from('<HealthData>') });
  await button('Replace imported sleep').click();
  await expect(files.getByRole('alert')).toContainText('complete');
  await expect(reading).toContainText('7h asleep');
  await button('Clear import').click();
  await expect(reading).toHaveCount(0);
  await input.setInputFiles(plain);
  await button('Import sleep').click();
  await expect(reading).toContainText('7h asleep');
  expect(uploads).toEqual([]);
  await page.reload();
  await expect(page.getByText('Import Apple Health data')).toBeVisible();
  await expect(reading).toHaveCount(0);
  await expect(page.locator('.recent-rest')).toHaveCount(0);
});
