import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2026-12-20T10:35:00-08:00'));
  await page.goto('./');
  await button(page, 'Start my day').click();
});

test('a half serving from Preview keeps its name and can be repeated exactly', async ({ page }) => {
  await button(page, 'Preview a drink').click();
  await page.getByLabel('Drink to preview').selectOption('espresso');
  await button(page, 'Half').click();
  await button(page, 'Log 32 mg now').click();
  await expect(page.locator('.drink-log time')).toContainText('Half');
  await expect(button(page, 'Edit Espresso at 10:35 AM')).toBeVisible();
  await page.reload();
  await button(page, 'Log drink').click();
  await page.getByRole('button', { name: /^Repeat Espresso .*32 mg/ }).click();
  await expect(page.locator('.reading')).toContainText('64 mg logged');
});

test('the lighter menu uses the amount actually being logged', async ({ page }) => {
  await button(page, 'Log drink').click();
  await button(page, 'Browse drinks, Suggested').click();
  await button(page, '≤ 50 mg').click();
  const espresso = button(page, 'Adjust serving for Espresso');
  await expect(espresso).toHaveCount(0);
  await page.getByRole('switch', { name: 'Half servings' }).click();
  await expect(espresso).toBeVisible();
  await espresso.click();
  await expect(page.getByLabel('Caffeine (mg)')).toHaveValue('32');
  await button(page, 'Back to drinks').click();
  await page.getByRole('switch', { name: 'Half servings' }).click();
  await expect(espresso).toHaveCount(0);
});

test('a tap on the sun changes the print for both postcard entry points', async ({ page }) => {
  await button(page, 'Show the moon over the waves').click();
  await expect(button(page, 'Show the sun over the waves')).toBeVisible();
  const sky = () => page.locator('.postcard-preview img').evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.drawImage(image, 100, 100, 1, 1, 0, 0, 1, 1);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data);
  });
  await button(page, 'Share Miso').click();
  const moon = await sky();
  await button(page, 'Close').click();
  await page.locator('#miso-progress').click();
  await button(page, 'Make a postcard').click();
  expect(await sky()).toEqual(moon);
  await button(page, 'Close').click();
  await button(page, 'Show the sun over the waves').click();
  await button(page, 'Share Miso').click();
  expect(await sky()).not.toEqual(moon);
});

test('serving warnings follow the amount, including past drinks and previews', async ({ page }) => {
  await button(page, 'Preview a drink').click();
  await page.getByLabel('Drink to preview').selectOption('cold-brew');
  const preview = page.locator('.try-cup');
  await expect(preview).toContainText('200 mg per drink limit');
  await button(page, 'Half').click();
  await expect(preview).not.toContainText('per drink limit');
  await button(page, 'Cancel preview').click();
  await button(page, 'Log drink').click();
  await button(page, 'Change log time, Now').click();
  await button(page, '1h ago').click();
  const coldBrew = page.getByRole('button', { name: /^Log Cold brew / }).first();
  await expect(coldBrew).toContainText('Over 200 mg per drink');
  await coldBrew.click();
  await expect(page.locator('.reading')).toContainText('205 mg logged');
});
