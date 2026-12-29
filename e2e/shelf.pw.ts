import { expect, test, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await button(page, 'Start my day').click();
});

test('favorites stay first offline, a double tap logs once, and changes are reversible', async ({
  page,
  context,
}) => {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await button(page, 'Log drink').click();
  await button(page, 'Favorites').click();
  await page.getByRole('searchbox', { name: 'Search favorites' }).fill('matcha');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Matcha/ })
    .click();
  await expect(button(page, 'Unpin Matcha')).toBeVisible();
  await checkAccessibility(page);
  await button(page, 'Done').click();
  const first = page.locator('.drink-pick').first();
  await expect(first).toHaveAccessibleName(/^Log Matcha .*70 mg/);
  await page.reload();
  await button(page, 'Log drink').click();
  await expect(first).toHaveAccessibleName(/^Log Matcha .*70 mg/);
  await first.dblclick();
  await expect(page.getByText('70 mg logged')).toBeVisible();
  await page.locator('.reading').click();
  await expect(page.getByRole('region', { name: 'Caffeine forecast' })).toBeVisible();
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await button(page, 'Undo').click();
  await expect(page.getByText('No drinks logged yet.')).toBeVisible();
  await button(page, 'Log drink').click();
  await button(page, 'Favorites').click();
  await button(page, 'Unpin Matcha').click();
  await page.keyboard.press('Escape');
  await expect(first).toHaveAccessibleName(/^Log Matcha .*70 mg/);
  await button(page, 'Favorites').click();
  await button(page, 'Unpin Matcha').click();
  await button(page, 'Done').click();
  await expect(first).toHaveAccessibleName(/^Log Espresso .*64 mg/);
  await page.locator('.drink-dialog').getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(first).toHaveAccessibleName(/^Log Matcha .*70 mg/);
});

test('petting Miso and finishing a goal work independently of drinking', async ({ page }) => {
  await button(page, 'Pet Miso the cat').click();
  await expect(page.getByText('Miso purrs.')).toBeAttached();
  await button(page, 'Set a goal').click();
  const input = page.locator('input[name=goal]');
  await expect(input).toBeFocused();
  await input.fill('Sketch a poster');
  await input.press('Enter');
  await button(page, 'Check in').click();
  await button(page, 'Done').click();
  await button(page, 'Save check-in').click();
  await expect(page.locator('.miso-crown')).toBeVisible();
  await expect(page.getByText('No drinks logged yet.')).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-20T22:00:00-08:00'));
  await page.reload();
  await expect(page.locator('.pet-home[data-night=true] .miso-crown')).toBeVisible();
  await checkAccessibility(page);
});

test('previewing a half serving changes only the estimate until confirmed', async ({ page }) => {
  await button(page, 'Preview a drink').click();
  await page.getByLabel('Drink to preview').selectOption('espresso');
  await button(page, 'Half').click();
  await expect(page.locator('.try-cup')).toContainText('½ Espresso');
  await expect(page.locator('.reading')).toContainText('No drinks logged yet.');
  await button(page, 'Log 32 mg now').click();
  await expect(page.locator('.reading')).toContainText('32 mg logged');
  await page.reload();
  await expect(page.locator('.reading')).toContainText('32 mg logged');
  await page.getByRole('link', { name: 'Science', exact: true }).click();
  await expect(page.locator('.log-count')).toContainText('32 mg logged');
});
