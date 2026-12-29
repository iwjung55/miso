import { logDrink } from './logDrink';
import { expect, test, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click();
const date = new Date('2026-12-20T10:30:00-08:00');
const saveWeight = async (page: Page, value: string) => {
  const field = page.getByLabel('Body weight', { exact: true });
  await field.fill(value);
  await field.press('Enter');
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(date);
  await page.goto('./');
  await click(page, 'Start my day');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
});

test('the settings links focus their destination including offline reload and footer backup', async ({
  page,
  context,
}) => {
  await link(page, 'Settings');
  await checkAccessibility(page);
  await context.setOffline(true);
  for (const [name, id] of [
    ['Schedule', 'cal-schedule'],
    ['Weight', 'cal-body'],
    ['Backups', 'cal-data'],
    ['Estimates', 'cal-evidence'],
  ] as const) {
    await link(page, name);
    await expect(page.locator('#' + id)).toBeFocused();
    await expect(page.locator('#' + id)).toBeInViewport();
  }
  await page.reload();
  await expect(page.locator('#cal-evidence')).toBeFocused();
  await link(page, 'Today');
  await link(page, 'Settings');
  await link(page, 'Saved in this browser');
  await expect(page.locator('#cal-data')).toBeFocused();
  await link(page, 'Saved in this browser');
  await expect(page.locator('#cal-data')).toBeFocused();
  await expect(page.getByRole('button', { name: 'Export backup (.json)' })).toBeInViewport();
});

test('unit-aware input shows the logged amount, rejects mistakes, and clears offline', async ({ page, context }) => {
  await logDrink(page, 'Espresso', 64);
  await click(page, 'Dismiss');
  await link(page, 'Settings');
  await link(page, 'Weight');
  await context.setOffline(true);
  const unit = page.getByLabel('Weight unit');
  const weight = page.locator('#weight');
  const summary = page.locator('#weight-summary');
  await saveWeight(page, '154 lbs');
  await expect(unit).toHaveValue('lb');
  await expect(weight).toHaveValue('154');
  await expect(summary).toContainText('69.9 kg');
  await expect(summary).toContainText('64 mg');
  await expect(summary).toContainText('0.92 mg/kg');
  await unit.selectOption('kg');
  await expect(weight).toHaveValue('69.9');
  await unit.selectOption('lb');
  await expect(weight).toHaveValue('154');
  await page.reload();
  await expect(weight).toHaveValue('154');
  await unit.selectOption('kg');
  await expect(weight).toHaveValue('69.9');
  await saveWeight(page, '622 lb');
  await expect(weight).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('alert')).toContainText('551.2 lb');
  await expect(summary).toContainText('Saved 69.9 kg');
  await checkAccessibility(page);
  await weight.press('Escape');
  await expect(weight).toHaveValue('69.9');
  await saveWeight(page, '64,5kg');
  await expect(summary).toContainText('Saved 64.5 kg');
  await page.reload();
  await expect(weight).toHaveValue('64.5');
  await click(page, 'Clear body weight');
  await expect(summary).toContainText('default of 70 kg');
  await page.reload();
  await expect(weight).toHaveValue('');
  await expect(page.locator('#half-life')).toHaveValue('5');
});

test('undo restores all settings and refuses to revert a later change in a second window', async ({
  page,
  context,
}) => {
  await link(page, 'Settings');
  await link(page, 'Weight');
  await saveWeight(page, '65');
  await expect(page.locator('#weight-summary')).toContainText('Saved 65 kg');
  const toggle = page.getByLabel('Sort drinks by time of day');
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await click(page, 'Reset to defaults');
  await expect(toggle).toBeChecked();
  await expect(page.locator('#weight')).toHaveValue('');
  await click(page, 'Undo');
  await expect(page.locator('#weight')).toHaveValue('65');
  await expect(toggle).not.toBeChecked();
  await click(page, 'Reset to defaults');
  await expect(page.getByText('Settings reset to defaults')).toBeVisible();
  const other = await context.newPage();
  await other.clock.setFixedTime(date);
  await other.goto('./#/calibrate/body');
  await saveWeight(other, '86');
  await expect(page.locator('#weight')).toHaveValue('86');
  await click(page, 'Undo');
  await expect(page.getByText('Settings changed. Your latest choices were kept.')).toBeVisible();
  await page.reload();
  await expect(page.locator('#weight')).toHaveValue('86');
  await expect(toggle).toBeChecked();
});

test('repeated slider keys update the display immediately and persist the last value', async ({ page }) => {
  await link(page, 'Settings');
  await link(page, 'Weight');
  const slider = page.locator('#half-life');
  await slider.press('Home');
  for (let step = 1; step <= 8; step++) {
    await slider.press('ArrowRight');
    expect(await slider.inputValue()).toBe(String(2 + step / 2));
  }
  await expect(page.locator('#half-life-help')).toContainText('With a 6-hour half-life');
  await page.reload();
  await expect(slider).toHaveValue('6');
});

test('a delayed section jump does not steal focus from the control already being edited', async ({ page }) => {
  await link(page, 'Settings');
  const slider = page.locator('#half-life');
  await expect(slider).toBeVisible();
  // Native link navigation queues hashchange. Reach the slider first,
  // as happens with fast keyboard input before React receives the route.
  await page.evaluate(async () => {
    const changed = new Promise<void>((resolve) =>
      window.addEventListener('hashchange', () => resolve(), { once: true }),
    );
    window.location.hash = '#/calibrate/body';
    document.getElementById('half-life')!.focus();
    await changed;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.keyboard.press('Home');
  await expect(slider).toBeFocused({ timeout: 1200 });
  await expect(slider).toBeInViewport();
  await expect(slider).toHaveValue('2');
});
