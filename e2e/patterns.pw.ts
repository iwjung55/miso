import { logDrink } from './logDrink';
import { expect, test, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const patterns = (page: Page) => page.getByRole('link', { name: 'Patterns' }).click();
const free = (page: Page) => page.getByRole('checkbox', { name: 'No caffeine that day' });
const night = (page: Page) => page.getByRole('combobox', { name: 'Night of' });
const now = new Date('2026-12-20T10:30:00-08:00');
const time = now.getTime();
const start = (day: string) => new Date(day + 'T04:00:00-08:00').getTime();
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(now);
  await page.goto('./');
  await click(page, 'Start my day');
  await expect(page.locator('.pet-home')).toBeVisible();
});

test('a confirmed caffeine-free day is reversible, survives reload and stays separate from missing days and drink timing', async ({
  page,
}) => {
  await patterns(page);
  await click(page, 'Rested');
  await expect(page.locator('.history summary')).toContainText('—');
  await free(page).check();
  await expect(page.getByText('0 mg confirmed')).toBeVisible();
  await expect(page.locator('.history summary')).toContainText('0 mg');
  await page.reload();
  await expect(free(page)).toBeChecked();
  await click(page, 'Recap');
  await expect(page.getByText('Daily average of 0 mg including 1 caffeine-free day.')).toBeVisible();
  await click(page, 'Sleep');
  await night(page).selectOption('2026-12-18');
  await click(page, 'Tired');
  await expect(free(page)).not.toBeChecked();
  await expect(page.getByText('2 of 14 nights rated · 0 with drink logs · 1 caffeine-free')).toBeVisible();
  await expect(page.locator('.history summary')).toHaveCount(2);
  await click(page, 'History');
  await page.locator('.history summary').first().click();
  await click(page, 'Edit morning');
  await expect(night(page)).toBeFocused();
  await expect(night(page)).toHaveValue('2026-12-19');
  await free(page).uncheck();
  await expect(page.getByText('No drink logged', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rested', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.history summary').first()).toContainText('—');
});

test('a backfill in another tab overrides a confirmation without adding a second drink or training a fake shortcut', async ({
  page,
  context,
}) => {
  await patterns(page);
  await free(page).check();
  await expect(page.getByText('0 mg confirmed')).toBeVisible();
  const other = await context.newPage();
  await other.goto('./');
  await logDrink(other, 'Espresso', 64);
  await click(other, 'Change time');
  await other.getByLabel('Time', { exact: true }).fill('03:30');
  await click(other, 'Save changes');
  await expect(free(page)).toHaveCount(0);
  await expect(page.getByText('Last drink at 3:30 AM the next day')).toBeVisible();
  await click(page, 'Recap');
  await expect(page.getByText('Daily average of 64 mg on logged days.')).toBeVisible();
  await click(page, 'Sleep');
  await click(other, 'Undo');
  await expect(free(page)).not.toBeChecked();
  await expect(page.getByText('No drink logged', { exact: true })).toBeVisible();
});

test('recaps and ratings cover the same 14 completed days with no overlap and can reach older ratings alone', async ({
  page,
}) => {
  const dates = ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-20'];
  const entries = dates.map((day) => ({
    id: day,
    startAt: start(day) + 3600000,
    metric: 'caffeine',
    tz: 'America/Los_Angeles',
    value: 80,
    data: { v: 1, label: 'Coffee' },
    createdAt: time,
    updatedAt: time,
  }));
  const rest = [...dates.slice(0, 3), '2026-12-05', '2026-11-20'].map((day) => ({
    day,
    rating: 'rested',
    updatedAt: time,
  }));
  const backup = {
    app: 'caffeine-tracker',
    format: 1,
    entries,
    rest,
    freeDays: [{ day: '2026-12-19', start: start('2026-12-19'), end: start('2026-12-20'), updatedAt: time }],
  };
  await page.locator('a[href="#/calibrate"]').first().click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'patterns.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await click(page, 'Import records');
  await expect(page.getByText(/Imported 10 entries/)).toBeVisible();
  await click(page, 'Dismiss');
  await patterns(page);
  await click(page, 'Rested');
  await expect(page.getByText('4 of 14 nights rated · 3 with drink logs · 1 caffeine-free')).toBeVisible();
  await click(page, 'Recap');
  await expect(page.getByText('Daily average of 60 mg including 1 caffeine-free day.')).toBeVisible();
  await click(page, 'Sleep');
  await expect(page.getByRole('table')).toContainText('5:00 AM');
  await expect(page.locator('.history details summary')).toHaveCount(5);
  await checkAccessibility(page);
  await click(page, 'Earlier two weeks');
  await expect(night(page)).toHaveValue('2026-12-05');
  await expect(page.getByText('1 of 14 nights rated · 0 with drink logs')).toBeVisible();
  await expect(page.locator('.history details summary')).toHaveCount(1);
  await expect(page.locator('.history details summary')).toContainText('Dec 5');
  await click(page, 'Earlier two weeks');
  await expect(page.locator('.history details summary')).toContainText('Nov 20');
  await expect(page.getByRole('button', { name: 'Earlier two weeks' })).toBeDisabled();
  await click(page, 'History');
  await page.locator('.history details summary').click();
  await click(page, 'Edit morning');
  await click(page, 'Clear');
  await expect(page.locator('.history details summary')).toHaveCount(0);
  await click(page, 'Later two weeks');
  await expect(night(page)).toHaveValue('2026-12-05');
});

test('before the reset only finished dates are offered and an offline confirmation stays on its own date', async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-20T01:00:00-08:00'));
  await page.reload();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await logDrink(page, 'Espresso', 64);
  await patterns(page);
  await expect(night(page)).toHaveValue('2026-12-18');
  await expect(night(page).locator('option:checked')).toContainText('Dec 18');
  await expect(page.locator('.history details summary')).toContainText('Dec 19');
  await free(page).check();
  await expect(page.getByText('0 mg confirmed')).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-20T04:01:00-08:00'));
  await page.reload();
  await expect(night(page)).toHaveValue('2026-12-19');
  await expect(free(page)).toHaveCount(0);
  await click(page, 'Recap');
  await expect(page.getByText('Daily average of 32 mg including 1 caffeine-free day.')).toBeVisible();
  await click(page, 'Sleep');
  await night(page).selectOption('2026-12-18');
  await expect(free(page)).toBeChecked();
});

test('a skipped check-in stays unknown and can become today’s next step offline', async ({
  page,
  context,
}) => {
  const goals = ['2026-12-19', '2026-12-18', '2026-12-17', '2026-12-05'].map((day, i) => ({
    title: 'Chapter ' + (i + 1),
    day,
    motivation: '',
    reflection: '',
    updatedAt: time,
    outcome: i === 1 ? 'complete' : i === 2 ? 'missed' : undefined,
  }));
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'review.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        app: 'caffeine-tracker',
        format: 1,
        entries: [],
        goals,
      }),
    ),
  });
  await click(page, 'Import records');
  await expect(page.getByText('Imported 4 entries')).toBeVisible();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await patterns(page);
  await click(page, 'Recap');
  const recap = page.locator('.recap > div').first();
  await expect(recap.locator('strong')).toHaveText('1');
  await expect(recap).toContainText('3 goals set · 1 set aside · 1 without a result');
  await recap.getByRole('button', { name: 'Check in for Sat, Dec 19' }).press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Chapter 1');
  await expect(dialog).toContainText('Next step for Sun, Dec 20');
  await click(page, 'Made progress');
  await page.locator('[name=nextStep]').fill('Finish the ending');
  await click(page, 'Save check-in');
  await expect(recap).toContainText('3 goals set · 1 with partial progress · 1 set aside');
  await expect(recap.getByRole('button')).toHaveCount(0);
  await expect(recap.getByRole('heading')).toBeFocused();
  await click(page, 'Earlier two weeks');
  await expect(recap.locator('strong')).toHaveText('—');
  await recap.getByRole('button', { name: 'Check in for Sat, Dec 5' }).press('Enter');
  await expect(dialog).toContainText('Chapter 4');
  await page.keyboard.press('Escape');
  await expect(recap.getByRole('button')).toBeFocused();
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: /Pick up where you left off/ }).click();
  await expect(page.locator('input[name=goal]')).toHaveValue('Finish the ending');
});
