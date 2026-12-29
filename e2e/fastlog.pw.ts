import { expect, test, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Find a drink' });
const sheet = (page: Page) => page.getByRole('dialog');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await button(page, 'Start my day').click();
  await button(page, 'Log drink').click();
});

test('counted shots and half a recipe keep their exact amounts for offline repeats', async ({
  page,
  context,
}) => {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  const input = search(page);
  await button(page, 'Change log time, Now').click();
  await button(page, '1h ago').click();
  await input.fill('2 shots');
  const pick = sheet(page).locator('.drink-pick');
  await expect(pick).toHaveCount(1);
  await expect(pick).toContainText('2 shots × 64 mg');
  await expect(pick).toContainText('128 mg');
  await input.press('Enter');
  await expect(page.getByLabel('Caffeine (mg)')).toHaveValue('128');
  await expect(button(page, 'Double')).toHaveAttribute('aria-pressed', 'true');
  await sheet(page).getByRole('button', { name: 'Log drink', exact: true }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(button(page, 'Edit Espresso at 9:30 AM')).toBeVisible();
  await button(page, 'Log drink').click();
  await button(page, 'Change log time, Now').click();
  await button(page, '15m ago').click();
  await input.fill('half oat latte');
  await expect(pick).toContainText('½ of 128 mg');
  await pick.click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(button(page, 'Edit Iced oat latte at 10:15 AM')).toBeVisible();
  await page.reload();
  await button(page, 'Log drink').click();
  await button(page, 'Adjust serving for Espresso').click();
  await expect(page.getByLabel('Caffeine (mg)')).toHaveValue('64');
  await expect(button(page, 'Use last serving · 128 mg')).toBeVisible();
  await button(page, 'Back to drinks').click();
  await button(page, 'Recent').click();
  await expect(pick).toHaveCount(2);
  await expect(pick.first()).toContainText('Iced oat latte');
  await expect(pick.first()).toContainText('64 mg');
  await expect(pick.last()).toContainText('128 mg');
  await checkAccessibility(page);
  await pick.last().click();
  await expect(page.getByText('320 mg logged')).toBeVisible();
});

test('typed totals take precedence over half and one-offs stay out of the menu', async ({ page }) => {
  await page.getByRole('switch', { name: 'Half servings' }).click();
  const input = search(page);
  await input.fill('64 mg');
  await expect(page.getByRole('heading', { name: 'Drinks with 64 mg' })).toBeVisible();
  await expect(sheet(page).locator('.drink-pick').first()).toContainText('64 mg');
  await input.press('Enter');
  await expect(page.getByLabel('Drink name')).toHaveValue('Caffeine');
  await expect(page.getByLabel('Caffeine (mg)')).toHaveValue('64');
  await expect(page.getByLabel('Keep in my menu for next time')).not.toBeChecked();
  await button(page, 'Back to drinks').click();
  await input.fill('215mg Market chai');
  await expect(sheet(page).getByText('Over 200 mg per drink')).toBeVisible();
  await input.press('ArrowDown');
  await expect(button(page, 'Log once')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(button(page, 'Edit or save')).toBeFocused();
  await checkAccessibility(page);
  await button(page, 'Log once').click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(button(page, 'Edit Market chai at 10:30 AM')).toBeVisible();
  await expect(page.getByText('215 mg logged')).toBeVisible();
  await button(page, 'Log drink').click();
  await expect(button(page, 'Recent')).toHaveCount(0);
  await input.fill('Market chai');
  await expect(sheet(page).locator('.drink-pick')).toHaveCount(0);
});

test('ambiguous amounts cannot be logged as totals and oversized portions require adjustment', async ({
  page,
}) => {
  for (const query of ['80mg/100ml', 'Tea 40–80 mg', 'chai 20mg each', '2 shots x3', '1001mg cola']) {
    await search(page).fill(query);
    await expect(button(page, 'Log once')).toHaveCount(0);
    await expect(sheet(page).locator('.drink-pick')).toHaveCount(0);
  }
  await search(page).fill('16 shots');
  await expect(sheet(page).locator('.drink-pick')).toBeDisabled();
  await expect(sheet(page)).toContainText('Adjust amount');
  await button(page, 'Adjust serving for Espresso').click();
  await expect(page.getByLabel('Caffeine (mg)')).toHaveValue('1024');
  await button(page, 'Close').click();
  await expect(page.getByText('No drinks logged yet.')).toBeVisible();
});

test('label shortcuts show the math, clear stale units and apply only on request', async ({ page }) => {
  await button(page, 'Adjust serving for Espresso').click();
  await button(page, 'Calculate from label').click();
  const basis = page.getByLabel('Label lists caffeine');
  await page.getByLabel('Caffeine on label').fill('32');
  await button(page, '355').click();
  await expect(button(page, 'Use 114 mg')).toBeVisible();
  await basis.selectOption('oz');
  await expect(page.getByLabel('Amount you drank')).toHaveValue('');
  await page.getByLabel('Caffeine on label').fill('120');
  await page.getByLabel('Serving size on label').fill('0');
  await button(page, '12').click();
  await expect(button(page, 'Use amount')).toBeDisabled();
  await page.getByLabel('Serving size on label').fill('16');
  await expect(page.getByText('120 mg × 12 fl oz ÷ 16 fl oz = 90 mg')).toBeVisible();
  await basis.selectOption('ml');
  await expect(page.getByLabel('Serving size on label')).toHaveValue('');
  await expect(page.getByLabel('Amount you drank')).toHaveValue('');
  await page.getByLabel('Serving size on label').fill('500');
  await button(page, '250').click();
  await expect(button(page, 'Use 60 mg')).toBeVisible();
  await basis.selectOption('1');
  await button(page, '1.5').click();
  await expect(button(page, 'Use 180 mg')).toBeVisible();
  await button(page, 'Use 180 mg').click();
  await expect(page.getByLabel('Caffeine (mg)')).toHaveValue('180');
  await button(page, 'Close').click();
  await expect(page.getByText('No drinks logged yet.')).toBeVisible();
});
