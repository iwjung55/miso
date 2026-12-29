import { logDrink } from './logDrink';
import { test, expect, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';
import { readFile } from 'node:fs/promises';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const click = (page: Page, name: string) => button(page, name).click();
const calendar = 'Save focus time to calendar';
const chart = (page: Page) => page.getByRole('slider', { name: 'Active caffeine by time' });
async function start(page: Page, iso = '2026-12-20T10:30:00-08:00') {
  await page.clock.setFixedTime(new Date(iso));
  await page.goto('./');
  await click(page, 'Start my day');
}
async function fillPlan(page: Page, from: string, to: string) {
  await click(page, 'Set a goal');
  await page.locator('[name=goal]').fill('Write, edit; repeat');
  await page.locator('[name=reason]').fill('Private evening plans');
  await page.getByLabel('Set focus hours for this goal').check();
  await page.getByLabel('Start', { exact: true }).fill(from);
  await page.getByLabel('End', { exact: true }).fill(to);
}
async function saveFile(page: Page) {
  const pending = page.waitForEvent('download');
  await click(page, 'Download .ics');
  const download = await pending;
  const contents = await readFile(await download.path(), 'utf8');
  expect(contents).not.toMatch(/Private|caffeine|@|ATTENDEE|DESCRIPTION/);
  return { contents, name: download.suggestedFilename() };
}
test('the chart and clock follow the selected goal and update without reloading', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-20T10:58:00-08:00') });
  await page.clock.pauseAt(new Date('2026-12-20T10:59:30-08:00'));
  await page.goto('./');
  await click(page, 'Start my day');
  await fillPlan(page, '11:00', '11:45');
  await click(page, 'Save goal');
  await expect(page.getByText('Starts in 1 min')).toBeVisible();
  await logDrink(page, 'Espresso', 64);
  await page.clock.runFor(30000);
  await expect(page.getByText('45 min left')).toBeVisible();
  await page.getByRole('link', { name: 'Science', exact: true }).click();
  await expect(chart(page)).toHaveAttribute('aria-valuetext', /During goal hours/);
  await chart(page).press('PageUp');
  await expect(chart(page)).toHaveAttribute('aria-valuetext', /^11:45 AM/);
  await expect(chart(page)).not.toHaveAttribute('aria-valuetext', /During goal hours/);
  await chart(page).press('PageDown');
  await expect(chart(page)).toHaveAttribute('aria-valuetext', /11:00 AM.*During goal hours/);
  await page.clock.fastForward(45 * 60000);
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(button(page, calendar)).toHaveCount(0);
  await expect(page.locator('.time-left')).toHaveCount(0);
  await page.getByRole('link', { name: 'Science', exact: true }).click();
  await expect(page.locator('.goal-mark')).toHaveCount(1);
});
test('offline calendar preview for tomorrow keeps the title private by default and crosses New Year', async ({
  page,
  context,
}) => {
  await start(page, '2026-12-30T10:30:00-08:00');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await click(page, 'Tomorrow');
  await fillPlan(page, '22:30', '01:00');
  await expect(page.getByText('2h 30m · Ends Fri, Jan 1')).toBeVisible();
  await click(page, 'Save goal');
  await click(page, calendar);
  const modal = page.getByRole('dialog');
  await expect(modal).not.toContainText('Write, edit');
  await expect(modal).toContainText('Thu, Dec 31 · 10:30 PM – Fri, Jan 1 · 1:00 AM');
  await checkAccessibility(page);
  const file = await saveFile(page);
  expect(file.name).toBe('focus-2026-12-31.ics');
  expect(file.contents).toContain('SUMMARY:Focus time');
  expect(file.contents).not.toContain('Write');
  expect(file.contents).toContain('DTSTART:20270101T063000Z\r\nDTEND:20270101T090000Z');
  await page.getByLabel('Include goal title').check();
  expect((await saveFile(page)).contents).toContain('SUMMARY:Write\\, edit\\; repeat');
  await click(page, 'Close');
  await click(page, calendar);
  await expect(page.getByLabel('Include goal title')).not.toBeChecked();
  await expect(modal.evaluate((el) => el.scrollWidth <= el.clientWidth)).resolves.toBe(true);
});
test('a skipped spring hour cannot silently shift a calendar reservation', async ({ page }) => {
  await start(page, '2026-03-07T10:30:00-08:00');
  await fillPlan(page, '22:30', '02:30');
  await click(page, 'Save goal');
  await expect(page.getByRole('alert')).toContainText('clocks change');
  await page.getByLabel('End', { exact: true }).fill('03:30');
  await expect(page.getByText(/4h · Ends Sun, Mar 8 · Includes a clock change/)).toBeVisible();
  await click(page, 'Save goal');
  await click(page, calendar);
  expect((await saveFile(page)).contents).toContain('DTSTART:20260308T063000Z\r\nDTEND:20260308T103000Z');
});
test('an older calendar preview closes after another window edits the goal', async ({ page, context }) => {
  await start(page);
  await fillPlan(page, '11:00', '13:30');
  await click(page, 'Save goal');
  await click(page, calendar);
  await page.getByLabel('Include goal title').check();
  const other = await context.newPage();
  await other.goto('./');
  await click(other, 'Edit goal');
  await other.locator('[name=goal]').fill('Another title');
  await click(other, 'Save goal');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Goal changed. Open it again to see the latest version.')).toBeVisible();
  await other.locator('a[href="#/calibrate"]').first().click();
  await other.getByLabel('Day starts at').fill('12:00');
  // Wait for the other window’s update. Sunday was also clickable before the day rolled back.
  await expect(button(page, 'Sat, Dec 19')).toHaveAttribute('aria-pressed', 'true');
  await click(page, 'Sun, Dec 20');
  await expect(button(page, 'Review hours')).toBeVisible();
  await expect(button(page, calendar)).toHaveCount(0);
});
