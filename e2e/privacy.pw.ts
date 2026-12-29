import { logDrink } from './logDrink';
import { expect, test, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const click = (page: Page, name: string) => button(page, name).click();
const date = new Date('2026-12-20T10:30:00-08:00');

test.beforeEach(async ({ page, context }) => {
  // Model an installed window that missed every cross-tab notification.
  await context.addInitScript(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }));
  await page.clock.setFixedTime(date);
  await page.goto('./');
  await click(page, 'Start my day');
  await expect(button(page, 'Start my day')).toHaveCount(0);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
});

test('an offline one-off stays in history without teaching the menu', async ({ page, context }) => {
  await context.setOffline(true);
  const search = page.getByRole('searchbox');
  const box = page.getByLabel('Keep in my menu for next time');
  const draft = async () => {
    await click(page, 'Log drink');
    await search.fill('Office chai 42mg');
    await search.press('Enter');
    await expect(box).toBeChecked();
  };
  await draft();
  await box.uncheck();
  await checkAccessibility(page);
  await click(page, 'Log once');
  await expect(page.getByText('42 mg logged')).toBeVisible();
  await page.reload();
  await expect(button(page, 'Edit Office chai at 10:30 AM')).toBeVisible();
  await click(page, 'Log drink');
  await search.fill('Office chai');
  await expect(page.locator('.drink-pick')).toHaveCount(0);
  await click(page, 'Close');
  await draft();
  await click(page, 'Save and log');
  await expect(page.getByText('84 mg logged')).toBeVisible();
  await page.reload();
  await click(page, 'Log drink');
  await search.fill('Office chai');
  await expect(page.locator('.drink-pick')).toHaveCount(1);
  await expect(page.locator('.drink-pick')).toContainText('42 mg');
});

for (const resume of [true, false]) {
  test(
    'an erase clears stale drafts without broadcasts on ' + (resume ? 'resume' : 'save'),
    async ({ page, context }) => {
      const other = await context.newPage();
      await other.clock.setFixedTime(date);
      await other.goto('./');
      await other.getByRole('link', { name: 'Settings', exact: true }).click();
      await context.setOffline(true);
      await click(page, 'Set a goal');
      await page.locator('input[name=goal]').fill('Unsaved private plan');
      await click(other, 'Erase personal data…');
      await click(other, 'Erase all my data');
      await expect(other.getByText('All data erased from this browser')).toBeVisible();
      await expect(page.locator('input[name=goal]')).toHaveValue('Unsaved private plan');
      if (resume)
        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      else await page.locator('input[name=goal]').evaluate((input: HTMLInputElement) => input.form!.requestSubmit());
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(button(page, 'Start my day')).toBeVisible();
      await page.reload();
      await click(page, 'Start my day');
      await expect(button(page, 'Set a goal')).toBeVisible();
      await expect(page.getByText('Unsaved private plan')).toHaveCount(0);
      await logDrink(page, 'Espresso', 64);
      await expect(page.getByText('64 mg logged')).toBeVisible();
    },
  );
}

test('an old morning check-in cannot clear a newer answer, even without broadcasts', async ({ page, context }) => {
  await page.getByRole('link', { name: 'Patterns' }).click();
  await click(page, 'Rested');
  await expect(button(page, 'Rested')).toHaveAttribute('aria-pressed', 'true');
  const other = await context.newPage();
  await other.clock.setFixedTime(date);
  await other.goto('./#/patterns');
  await context.setOffline(true);
  await click(other, 'Tired');
  await expect(button(other, 'Tired')).toHaveAttribute('aria-pressed', 'true');
  // Invoke the stale control without bringing the tab to the front.
  await button(page, 'Clear').evaluate((node: HTMLButtonElement) => node.click());
  await expect(page.getByRole('alert')).toContainText('rating changed');
  await expect(button(page, 'Tired')).toHaveAttribute('aria-pressed', 'true');
  await checkAccessibility(page);
  await click(page, 'So-so');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await other.reload();
  await expect(button(other, 'So-so')).toHaveAttribute('aria-pressed', 'true');
});
