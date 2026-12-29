import { logDrink } from './logDrink';
import { expect, test, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const edit = (page: Page) => page.getByRole('button', { name: /^Edit Espresso at/ }).click();
const amount = (page: Page) => page.getByLabel('Caffeine (mg)', { exact: true });
const log = (page: Page) => page.locator('.drink-log__list');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await click(page, 'Start my day');
  await logDrink(page, 'Espresso', 64);
});

test('serving corrections are relative to the original and reversible across the tracking day boundary', async ({
  page,
}) => {
  await edit(page);
  await click(page, 'Half');
  await click(page, 'Half');
  await expect(amount(page)).toHaveValue('32');
  await click(page, 'Double');
  await expect(amount(page)).toHaveValue('128');
  await click(page, 'As logged');
  await expect(amount(page)).toHaveValue('64');
  await click(page, 'Half');
  await checkAccessibility(page);
  await click(page, 'Save changes');
  await expect(page.getByText('Updated Espresso · 32 mg')).toBeVisible();
  await expect(log(page)).toContainText('32 mg');
  const top = await log(page).evaluate((node) => node.getBoundingClientRect().top + window.scrollY);
  await click(page, 'Undo');
  await expect(log(page)).toContainText('64 mg');
  const afterUndo = await log(page).evaluate((node) => node.getBoundingClientRect().top + window.scrollY);
  expect(Math.abs(afterUndo - top)).toBeLessThan(2);
  await edit(page);
  await page.getByLabel('Time', { exact: true }).fill('03:15');
  await expect(page.getByText('This will move the drink to Sat, Dec 19.')).toBeVisible();
  await click(page, 'Save changes');
  await expect(page.getByText('Moved Espresso to Sat, Dec 19')).toBeVisible();
  await expect(log(page)).toHaveCount(0);
  await expect(page.locator('.reading')).toContainText('Earlier drinks');
  await page.getByRole('link', { name: 'Science', exact: true }).click();
  await expect(page.getByText('This estimate comes from earlier days.')).toBeVisible();
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await page.keyboard.press('Control+z');
  await expect(log(page)).toContainText('64 mg');
  await page.reload();
  await expect(log(page)).toContainText('10:30 AM');
});

test('two windows can review a conflicting draft and undo cannot destroy a newer entry', async ({
  page,
  context,
}) => {
  await edit(page);
  const draft = 'X'.repeat(60);
  await page.getByLabel('Drink name', { exact: true }).fill(draft);
  await amount(page).fill('48');
  const other = await context.newPage();
  await other.goto('./');
  await edit(other);
  await amount(other).fill('77');
  await click(other, 'Save changes');
  await expect(page.getByText('This drink changed in another window.')).toBeVisible();
  const modal = page.getByRole('dialog');
  await expect(modal).toContainText(draft + ' · 48 mg');
  await expect(modal).toContainText('Espresso · 77 mg');
  expect(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
  await click(page, 'Load saved version');
  await expect(amount(page)).toHaveValue('77');
  await click(page, 'Close');
  await page.keyboard.press('Control+z');
  await expect(page.getByText(/This drink changed or was removed/)).toBeVisible();
  await expect(log(page)).toContainText('77 mg');
  await edit(page);
  await amount(page).fill('53');
  await click(page, 'Save changes');
  await expect(log(other)).toContainText('53 mg');
  await click(other, 'Undo');
  await expect(other.getByText(/This drink changed or was removed/)).toBeVisible();
  await expect(log(other)).toContainText('53 mg');
});
