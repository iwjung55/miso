import { logDrink } from './logDrink';
import { expect, test, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const click = (page: Page, name: string) => button(page, name).click();
const draft = (page: Page) => page.locator('[name=goal]');
async function save(page: Page, title: string) {
  await draft(page).fill(title);
  await click(page, 'Save goal');
  await expect(page.locator('.intention h2')).toHaveText(title);
}

test('an open app rolls over offline at the exact minute and carries the previous drink', async ({
  page,
  context,
}) => {
  await page.clock.install({ time: new Date('2026-12-20T03:58:00-08:00') });
  await page.clock.pauseAt(new Date('2026-12-20T03:59:47-08:00'));
  await page.goto('./');
  await click(page, 'Start my day');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await expect(button(page, 'Sat, Dec 19')).toHaveAttribute('aria-pressed', 'true');
  await logDrink(page, 'Espresso', 64);
  await expect(page.getByText('64 mg logged')).toBeVisible();
  await click(page, 'Sun, Dec 20');
  await click(page, 'Set a goal');
  await save(page, 'Sunday run');
  await click(page, 'Sat, Dec 19');
  await click(page, 'Set a goal');
  await draft(page).fill('Late Saturday notes');
  await page.clock.runFor(12_999);
  await expect(button(page, 'Sat, Dec 19')).toHaveAttribute('aria-pressed', 'true');
  await page.clock.runFor(1);
  await expect(page.locator('.intention h2')).toHaveText('Sunday run');
  await expect(page.getByRole('dialog')).toContainText('Goal for Sat, Dec 19');
  await click(page, 'Save goal');
  await expect(page.locator('.intention h2')).toHaveText('Sunday run');
  await page.getByRole('link', { name: 'Science', exact: true }).click();
  await expect(page.getByText('0 mg logged')).toBeVisible();
  await expect(page.getByText('Absorbing')).toBeVisible();
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(page.getByText('How was last night?')).toBeVisible();
  await page.getByRole('link', { name: 'Patterns' }).click();
  await click(page, 'History');
  await page.locator('details summary').filter({ hasText: 'Sat, Dec 19' }).click();
  await expect(page.getByText('Late Saturday notes')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Edit Espresso/ })).toBeVisible();
});

test('a draft keeps its chosen date through a reset change and concurrent edits need review', async ({
  page,
  context,
}) => {
  const time = new Date('2026-12-20T10:00:00-08:00');
  await page.clock.setFixedTime(time);
  await page.goto('./');
  await click(page, 'Start my day');
  await click(page, 'Set a goal');
  await draft(page).fill('Morning swim');
  const other = await context.newPage();
  await other.clock.setFixedTime(time);
  await other.goto('./#/calibrate');
  await other.getByLabel('Day starts at').fill('06:00');
  await other.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Goal for Sun, Dec 20');
  await save(page, 'Morning swim');
  await expect(other.locator('.intention h2')).toHaveText('Morning swim');
  await click(page, 'Edit goal');
  await draft(page).fill('Walk the dog');
  await click(other, 'Edit goal');
  await save(other, 'Read a chapter');
  await expect(page.getByRole('alert')).toContainText('Your draft is still here');
  await expect(draft(page)).toHaveValue('Walk the dog');
  await expect(button(page, 'Save goal')).toBeDisabled();
  await page.getByText('See saved version').click();
  await expect(page.getByRole('dialog')).toContainText('Read a chapter');
  await expect(page.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth)).resolves.toBe(true);
  await checkAccessibility(page);
  await click(page, 'Keep my draft');
  await expect(draft(page)).toHaveValue('Walk the dog');
  await click(page, 'Save goal');
  await expect(other.locator('.intention h2')).toHaveText('Walk the dog');
  await click(page, 'Edit goal');
  await draft(page).fill('Discard this');
  await click(other, 'Edit goal');
  await save(other, 'Finish packing');
  await click(page, 'Load saved version');
  await expect(draft(page)).toHaveValue('Finish packing');
  await click(other, 'Edit goal');
  await click(other, 'Delete…');
  await click(other, 'Delete goal');
  await expect(page.getByRole('alert')).toContainText('deleted');
  await expect(button(page, 'Save goal')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Set a goal')).toBeVisible();
});

test('restoring a suspended page refreshes the year and the planned date immediately', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-31T17:15:00-08:00'));
  await page.goto('./');
  await click(page, 'Start my day');
  await click(page, 'Tomorrow');
  await click(page, 'Set a goal');
  await save(page, 'New year walk');
  await click(page, 'Thu, Dec 31');
  await expect(page.getByRole('heading', {name:'New year walk'})).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2027-01-01T08:31:00-08:00'));
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(page.locator('.intention h2')).toHaveText('New year walk', { timeout: 2000 });
  await expect(button(page, 'Fri, Jan 1')).toHaveAttribute('aria-pressed', 'true');
});
