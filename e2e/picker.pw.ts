import { expect, test, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const click = (page: Page, name: string) => button(page, name).click();
const search = (page: Page) => page.getByRole('searchbox');
const amount = (page: Page) => page.getByLabel('Caffeine (mg)');
const picker = (page: Page) => page.getByRole('dialog');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await click(page, 'Start my day');
  await click(page, 'Log drink');
});

test('ambiguous orders wait for a choice and arrow keys return to search', async ({ page }) => {
  const input = search(page);
  await input.fill('half a latte');
  await expect(picker(page).getByRole('heading', { name: /^\d+ results$/ })).toBeVisible();
  await input.press('Enter');
  const rows = picker(page).locator('.drink-pick');
  await expect(rows.first()).toBeFocused();
  await expect(rows.first()).toContainText('75 mg');
  await page.keyboard.press('ArrowDown');
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(input).toBeFocused();
  await input.fill('red bull 12 oz');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('114 mg');
  await input.press('Enter');
  await expect(page.getByText('114 mg logged')).toBeVisible();
  await expect(page.locator('.drink-log li')).toHaveCount(1);
});

test('a portion overrides the half switch, offers review and can be repeated offline', async ({ page, context }) => {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await click(page, 'Change log time, Now');
  await click(page, '30m ago');
  await page.getByRole('switch', { name: 'Half servings' }).click();
  const input = search(page);
  await input.fill('3/4 matcha');
  await expect(picker(page).locator('.drink-pick').first()).toContainText('53 mg');
  await click(page, 'Adjust serving for Matcha');
  await expect(amount(page)).toHaveValue('53');
  await click(page, 'Quarter');
  await expect(amount(page)).toHaveValue('18');
  await click(page, 'Half');
  await expect(amount(page)).toHaveValue('35');
  await click(page, 'Three quarters');
  await checkAccessibility(page);
  await picker(page).getByRole('button', { name: 'Log drink', exact: true }).click();
  await expect(page.getByText('53 mg logged')).toBeVisible();
  await expect(button(page, 'Edit Matcha at 10:00 AM')).toBeVisible();
  await page.reload();
  await click(page, 'Log drink');
  const repeat = page.getByRole('button', { name: /^Repeat Matcha/ });
  await expect(repeat).toContainText('53 mg');
  await checkAccessibility(page);
  await repeat.click();
  await expect(page.getByText('106 mg logged')).toBeVisible();
  await click(page, 'Undo');
  await expect(page.getByText('53 mg logged')).toBeVisible();
  await click(page, 'Log drink');
  await input.fill('matcha');
  await click(page, 'Adjust serving for Matcha');
  await expect(amount(page)).toHaveValue('70');
  await click(page, 'Use last serving · 53 mg');
  await expect(amount(page)).toHaveValue('53');
  await click(page, 'Regular');
  await picker(page).getByRole('button', { name: 'Log drink', exact: true }).click();
  await expect(page.getByText('123 mg logged')).toBeVisible();
  await expect(picker(page)).toHaveCount(0);
  await click(page, 'Log drink');
  await expect(repeat).toHaveCount(0);
});

test('typed totals stay fixed and a tiny amount cannot be logged as zero', async ({ page }) => {
  await page.getByRole('switch', { name: 'Half servings' }).click();
  const input = search(page);
  await input.fill('Half chai 1mg');
  await input.press('Enter');
  await expect(amount(page)).toHaveValue('1');
  await click(page, 'Save and log');
  await expect(page.getByText('1 mg logged')).toBeVisible();
  await click(page, 'Log drink');
  await input.fill('quarter of a half chai');
  await expect(picker(page).locator('.drink-pick')).toBeDisabled();
  await expect(picker(page).getByText('Adjust amount')).toBeVisible();
  await input.fill('Half chai');
  await expect(picker(page).locator('.drink-pick')).toContainText('1 mg');
  await input.press('Enter');
  await expect(page.getByText('2 mg logged')).toBeVisible();
});

test('personalized shortcuts can be switched off offline without changing amounts', async ({ page, context }) => {
  await page.keyboard.press('Escape');
  await page.locator('a[href="#/calibrate"]').first().click();
  const entries = Array.from({ length: 10 }, (_, i) =>
    [10, 15, 17].map((hour) => {
      const tea = hour === 10;
      const startAt = Date.parse('2026-12-' + (10 + i) + 'T' + hour + ':30:00-08:00');
      return {
        id: String(startAt),
        metric: 'caffeine',
        value: tea ? 28 : 64,
        startAt,
        createdAt: startAt,
        updatedAt: startAt,
        tz: 'America/Los_Angeles',
        data: { v: 1, label: tea ? 'Green tea' : 'Espresso', drinkId: tea ? 'green-tea' : 'espresso' },
      };
    }),
  ).flat();
  await page.locator('input[type=file]').setInputFiles({
    name: 'example.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: 'caffeine-tracker', format: 1, entries })),
  });
  await click(page, 'Import records');
  await expect(page.getByText(/Imported 30 entries/)).toBeVisible();
  await click(page, 'Dismiss');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await click(page, 'Log drink');
  const picks = picker(page).locator('.drink-pick');
  await expect(picks.first()).toContainText('Green tea');
  await expect(picks.first()).toContainText('28 mg');
  await page.keyboard.press('Escape');
  const sort = page.getByRole('checkbox', { name: 'Sort drinks by time of day' });
  await expect(sort).toBeChecked();
  await sort.click();
  await expect(sort).not.toBeChecked();
  await page.reload();
  await expect(sort).not.toBeChecked();
  await click(page, 'Log drink');
  await expect(picks.first()).toContainText('Espresso');
  await expect(picks.first()).toContainText('64 mg');
  await expect(picks.nth(1)).toContainText('Green tea');
  await expect(picks.nth(1)).toContainText('28 mg');
});

test('disclosures, category search and clearing keep the picker in place', async ({ page }) => {
  const scope = button(page, 'Browse drinks, Suggested');
  const clock = button(page, 'Change log time, Now');
  await expect(scope).toHaveAttribute('aria-expanded', 'false');
  await expect(clock).toHaveAttribute('aria-expanded', 'false');
  await expect(picker(page).getByText(/≈.*mg at bedtime/)).toHaveCount(0);
  await expect(picker(page).locator('.drink-pick').first()).toHaveAccessibleName(/^Log Espresso .*64 mg/);
  await scope.press('Enter');
  await expect(scope).toHaveAttribute('aria-expanded', 'true');
  await checkAccessibility(page);
  await click(page, 'Tea');
  const tea = button(page, 'Browse drinks, Tea');
  await expect(tea).toBeFocused();
  await expect(button(page, 'Adjust serving for Espresso')).toHaveCount(0);
  await search(page).fill('2 shots');
  await expect(button(page, 'Adjust serving for Espresso')).toBeVisible();
  await click(page, 'Clear search');
  await expect(search(page)).toBeFocused();
  await expect(tea).toBeVisible();
  await click(page, 'Adjust serving for Matcha');
  await expect(picker(page).getByText(/≈.*mg at bedtime/)).toBeVisible();
  await click(page, 'Back to drinks');
  await clock.press('Space');
  await expect(clock).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(clock).toBeFocused();
  await expect(clock).toHaveAttribute('aria-expanded', 'false');
  await expect(tea).toBeVisible();
});

test('a picked date and warnings survive closing the time controls', async ({ page }) => {
  await click(page, 'Change log time, Now');
  await click(page, 'Pick');
  const date = picker(page).getByLabel('Date', { exact: true });
  await picker(page).getByLabel('Time', { exact: true }).fill('17:10');
  await expect(date).toHaveValue('2026-12-19');
  await date.fill('2026-12-20');
  const clock = picker(page).getByRole('button', { name: /^Change log time,/ });
  await clock.click();
  await expect(picker(page).getByText('Choose a time that has already passed.')).toBeVisible();
  await expect(picker(page).locator('.drink-pick').first()).toBeDisabled();
  await clock.click();
  await date.fill('2026-12-19');
  await clock.click();
  await expect(clock).toContainText('5:10 PM');
  await expect(picker(page).getByText(/Counts toward Sat, Dec 19/)).toBeVisible();
  await checkAccessibility(page);
  await click(page, 'Adjust serving for Espresso');
  await expect(clock).toContainText('5:10 PM');
  await expect(picker(page).getByText(/Counts toward Sat, Dec 19/)).toBeVisible();
});
