import { expect, test, type Locator } from '@playwright/test';
import { logDrink } from './logDrink';

async function hitArea(target: Locator) {
  const box = await target.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  expect(box?.width).toBeGreaterThanOrEqual(44);
}

test('a morning has one drink action, a stable care row and an optional forecast', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Start my day')).toBeInViewport();
  await expect(button('Choose scarf')).toHaveAttribute('aria-expanded', 'false');
  await expect(button('Blueberry scarf')).toBeHidden();
  await expect(button('Start with a friend')).toBeHidden();
  await button('Start my day').click();
  const log = button('Log drink');
  await expect(log).toHaveCount(1);
  await expect(log.locator('span')).toBeVisible();
  await expect(log).toBeInViewport();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const journal = page.locator('.journal-today');
  const top = await journal.evaluate((el) => el.getBoundingClientRect().top + scrollY);
  for (const target of [
    log,
    button('Preview a drink'),
    button('Feed Miso'),
    button('Share Miso'),
    page.locator('.reading'),
    page.locator('.rest-morning summary'),
    page.locator('.health-link'),
  ]) {
    await hitArea(target);
  }
  await button('Feed Miso').click();
  await expect(button('Give him a scratch')).toBeVisible();
  await expect(page.getByRole('button', { name: /1-day streak.*Miso’s notebook/ })).toBeVisible();
  expect(
    Math.abs((await journal.evaluate((el) => el.getBoundingClientRect().top + scrollY)) - top),
  ).toBeLessThan(1);
  await expect(button('Rested')).toBeHidden();
  await page.locator('.rest-morning summary').click();
  await button('Rested').click();
  await expect(button('Rested')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.rest-morning summary').click();
  await expect(page.locator('.rest-morning summary')).toContainText('Rested');
  await logDrink(page, 'Espresso', 64);
  const forecast = page.getByRole('button', { name: /caffeine forecast/ });
  const chart = page.getByRole('region', { name: 'Caffeine forecast' });
  await hitArea(forecast);
  await hitArea(page.locator('.reading'));
  const forecastBox = (await forecast.boundingBox())!;
  const scienceBox = (await page.locator('.reading').boundingBox())!;
  expect(forecastBox.y + forecastBox.height).toBeLessThanOrEqual(scienceBox.y + 0.5);
  await expect(forecast).toHaveAttribute('aria-expanded', 'false');
  await expect(forecast).toContainText('≈12 mg by 11:00 PM');
  await expect(chart).toBeHidden();
  await forecast.click();
  await expect(chart).toBeVisible();
  await forecast.click();
  await expect(chart).toBeHidden();
  await button('Preview a drink').click();
  await expect(page.getByLabel('Drink to preview')).toBeFocused();
  await button('Cancel preview').click();
  await expect(button('Preview a drink')).toBeFocused();
  await expect(page.locator('.reading')).toContainText('64 mg logged');
});

test('a high bedtime estimate keeps its warning with the chart closed', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T20:45:00-08:00'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.getByRole('button', { name: 'Start my day' }).click();
  await logDrink(page, 'Espresso', 64);
  await expect(page.locator('.limit-note')).toHaveText('Above your 30 mg bedtime target');
  await expect(page.getByRole('region', { name: 'Caffeine forecast' })).toBeHidden();
  await expect(page.locator('.pet-home')).toHaveAttribute('data-mood', 'Restless');
  await page.reload();
  await expect(page.locator('.limit-note')).toBeVisible();
});
