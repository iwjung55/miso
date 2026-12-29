import { logDrink } from './logDrink';
import { test, expect, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';

const date = new Date('2026-12-20T10:30:00-08:00');
const day = '2026-12-20';
const settings = {
  v: 1,
  halfLifeHours: 5,
  bedtimeMin: 1310,
  dayStartMin: 240,
  dailyLimitMg: 200,
  bedtimeTargetMg: 25,
  bodyWeightKg: 63,
  fixedPicks: true,
};
const sample = {
  app: 'caffeine-tracker',
  format: 1,
  entries: [],
  exportedAt: date.toISOString(),
  settings,
  goals: [{ day, title: 'Finish the chapter', motivation: 'Private reason', reflection: '', updatedAt: +date }],
  customDrinks: [{ id: 'custom-a', label: 'House chai', mg: 27, serving: 'cup', kind: 'tea' }],
};
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click();
const choose = (page: Page, data: object) =>
  page.locator('input[type=file]').setInputFiles({
    name: 'sample.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(date);
  await page.goto('./');
  await button(page, 'Start my day').click();
  await link(page, 'Settings');
  await link(page, 'Backups');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
});

test('offline review, keyboard cancel and records-only import leave settings alone', async ({ page, context }) => {
  await context.setOffline(true);
  await choose(page, sample);
  const dialog = page.getByRole('dialog', { name: 'Review backup' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Menu shortcuts');
  await expect(dialog).not.toContainText('Private reason');
  await expect(dialog).not.toContainText('Finish the chapter');
  await expect(dialog.getByRole('checkbox')).not.toBeChecked();
  await checkAccessibility(page);
  await page.keyboard.press('Escape');
  await expect(button(page, 'Import backup')).toBeFocused();
  await link(page, 'Today');
  await expect(button(page, 'Set a goal')).toBeVisible();
  await link(page, 'Settings');
  await choose(page, sample);
  await button(page, 'Import records').click();
  await expect(page.getByText('Imported 2 entries')).toBeVisible();
  await page.reload();
  await expect(page.locator('#weight')).toHaveValue('');
  await expect(page.getByText('House chai', { exact: false })).toBeVisible();
  await choose(page, sample);
  await button(page, 'Import records').click();
  await expect(page.getByText('2 already up to date')).toBeVisible();
  await link(page, 'Today');
  await expect(page.getByRole('heading', { name: 'Finish the chapter' })).toBeVisible();
});

test('a settings-only backup names the change and an invalid file has no apply button', async ({ page }) => {
  await choose(page, { ...sample, goals: [], customDrinks: [], settings: { v: 0 } });
  await expect(page.getByRole('alert')).toContainText('Nothing changed');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await choose(page, { ...sample, goals: [], customDrinks: [] });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Restores saved weight');
  await expect(dialog).toContainText('Personalized picks turn off');
  await button(page, 'Restore settings').click();
  await expect(page.getByText('Settings restored')).toBeVisible();
  await page.reload();
  await expect(page.locator('#weight')).toHaveValue('63');
});

test('a second window’s edits cannot be overwritten by a stale backup preview', async ({ page, context }) => {
  const other = await context.newPage();
  await other.clock.setFixedTime(date);
  await other.goto('./#/calibrate/body');
  await choose(page, { ...sample, entries: [null] });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('1 invalid or duplicate item');
  await dialog.getByRole('checkbox').check();
  await other.locator('#weight').fill('68');
  await other.locator('#weight').press('Enter');
  await expect(other.locator('#weight-summary')).toContainText('Saved 68 kg');
  await button(page, 'Import with settings').click();
  await expect(page.getByRole('alert')).toContainText('Nothing was imported');
  await expect(page.locator('#weight')).toHaveValue('68');
  await expect(page.getByText('House chai', { exact: false })).toHaveCount(0);
  await choose(page, sample);
  await dialog.getByRole('checkbox').check();
  await button(page, 'Import with settings').click();
  await expect(page.getByText('Imported 2 entries · Settings restored')).toBeVisible();
  await expect(other.locator('#weight')).toHaveValue('63');
});

test('offline evening download restores a drink and a dated goal after a reset', async ({ page, context }) => {
  await context.setOffline(true);
  await page.clock.setFixedTime(new Date('2026-12-20T20:00:00-08:00'));
  await link(page, 'Today');
  await button(page, 'Set a goal').click();
  await page.locator('[name=goal]').fill('Read a book');
  await button(page, 'Save goal').click();
  await logDrink(page, 'Espresso', 64);
  await expect(page.getByText('64 mg logged')).toBeVisible();
  await link(page, 'Settings');
  const download = page.waitForEvent('download');
  await button(page, 'Export backup (.json)').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('caffeine-log-2026-12-20.json');
  await button(page, 'Erase personal data…').click();
  await button(page, 'Erase all my data').click();
  await expect(page.getByText('All data erased from this browser')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles(await file.path());
  await expect(page.getByRole('dialog')).toContainText('Logged drinks');
  await expect(page.getByRole('dialog')).toContainText('Goals and check-ins');
  await button(page, 'Import records').click();
  await expect(page.getByText('Imported 2 entries')).toBeVisible();
  await link(page, 'Today');
  await page.reload();
  await expect(page.getByText('64 mg logged')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Read a book' })).toBeVisible();
});
