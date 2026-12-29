import { logDrink } from './logDrink';
import { test, expect } from '@playwright/test';
import { checkAccessibility } from './accessibility';

test('the forecast follows a draft, can be read by keyboard, and clears when the draft is dismissed', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await click('Start my day');
  const chart = page.getByRole('region', { name: 'Caffeine forecast' });
  const slider = chart.getByRole('slider');
  await expect(chart).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Quick log' })).toHaveCount(0);
  await click('Preview a drink');
  await page.getByLabel('Drink to preview').selectOption('espresso');
  await click('Half');
  await expect(chart).toContainText('½ Espresso · 32 mg now');
  await expect(page.locator('.next-cup')).toContainText('With 32 mg now');
  await page.locator('.next-cup').click();
  await expect(page.getByRole('columnheader', { name: '+32 mg' })).toBeVisible();
  await page.keyboard.press('Escape');
  await slider.press('End');
  await expect(slider).toHaveAttribute('aria-valuetext', /Preview, .* at 2:30 AM/);
  await click('Reset forecast cursor');
  await expect(slider).toHaveAttribute('aria-valuetext', /Preview, 29 mg at/);
  await checkAccessibility(page);
  await click('Cancel preview');
  await expect(chart).toHaveCount(0);
  await expect(page.locator('.reading')).toContainText('No drinks logged yet.');
  await logDrink(page, 'Espresso', 64);
  await page.getByRole('button', { name: /caffeine forecast/ }).click();
  await expect(chart).toContainText('Estimate from your log');
  await expect(chart).toContainText('Below by');
  await click('Preview a drink');
  await expect(chart).toContainText('Without this drink');
  await expect(page.locator('.reading')).toContainText('64 mg logged');
});

test('Today and Science agree on the peak between clock ticks', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await page.getByRole('button', { name: 'Start my day' }).click();
  await logDrink(page, 'Drip coffee', 95);
  await page.getByRole('button', { name: /caffeine forecast/ }).click();
  const peak = page.locator('.mini-forecast-readout span');
  await expect(page.locator('.mini-forecast')).toContainText('Estimate from your log');
  await expect(peak).toHaveText(/^Peak around /);
  const time = (await peak.innerText()).replace('Peak around ', '');
  await page.clock.setFixedTime(new Date('2026-12-20T11:02:00-08:00'));
  await page.reload();
  await page.getByRole('button', { name: /caffeine forecast/ }).click();
  await expect(peak).toHaveText('Peak around ' + time);
  await page.getByRole('link', { name: 'Science', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Peak · ' + time })).toBeVisible();
});
