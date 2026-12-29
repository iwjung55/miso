import { logDrink } from './logDrink';
import { expect, test, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await click(page, 'Start my day');
});

test('a dated goal survives reload, limits its own hours and shares only the preview', async ({ page }) => {
  await checkAccessibility(page);
  await click(page, 'Set a goal');
  await page.locator('input[name=goal]').fill('Private goal');
  await page.locator('[name=reason]').fill('Private reason');
  await page.getByLabel('Set focus hours for this goal').check();
  await page.getByLabel('Start', { exact: true }).fill('11:00');
  await page.getByLabel('End', { exact: true }).fill('10:00');
  await click(page, 'Save goal');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel('End', { exact: true }).fill('13:00');
  await click(page, 'Save goal');
  await expect(page.getByRole('heading', { name: 'Private goal' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('11:00 AM – 1:00 PM')).toBeVisible();
  await click(page, 'Check in');
  await click(page, 'Made progress');
  await page.locator('[name=nextStep]').fill('Private follow-up');
  await page.locator('[name=note]').fill('Private detail');
  await click(page, 'Save check-in');
  await click(page, 'Preview goal sharing');
  // Capture what the app sends without clipboard permissions or system clipboard access.
  const copies = await page.evaluateHandle(() => {
    const writes: string[] = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => { writes.push(text); } },
    });
    return writes;
  });
  await click(page, 'Copy text');
  await expect(page.getByText('Copied.')).toBeVisible();
  const text = await page.getByRole('dialog').locator('.quote').textContent();
  expect(await copies.jsonValue()).toEqual([text]);
  expect(text).toContain('progress');
  expect(text).not.toMatch(/Private|mg|AM|PM/);
  await page.getByLabel('Include goal title').check();
  await expect(page.getByRole('dialog')).toContainText('Private goal');
  await expect(page.getByRole('dialog')).not.toContainText('Private reason');
  await checkAccessibility(page);
});

test('comparison never logs a drink, edit, delete and undo work', async ({ page }) => {
  await page.getByRole('link', { name: 'Science', exact: true }).click();
  await click(page, 'Compare a drink');
  await page
    .getByRole('dialog')
    .getByRole('combobox', { name: 'Drink', exact: true })
    .selectOption('drip-coffee');
  const serving = page.getByRole('dialog').getByRole('combobox', { name: 'Serving', exact: true });
  await serving.selectOption({ label: 'Half' });
  await expect(serving).toHaveValue('0.5');
  await expect(page.getByRole('columnheader', { name: '+48 mg' })).toBeVisible();
  await serving.selectOption('2');
  await expect(page.getByRole('columnheader', { name: '+190 mg' })).toBeVisible();
  await checkAccessibility(page);
  await page.keyboard.press('Escape');
  await expect(page.getByText('No drinks logged yet.')).toBeVisible();
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await click(page, 'Log drink');
  await page.getByRole('searchbox').fill('espresso');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Log Espresso/ })
    .first()
    .click();
  await click(page, 'Change time');
  await page.getByLabel('Caffeine (mg)').fill('77');
  await click(page, 'Save changes');
  await page.getByRole('button', { name: /^Edit Espresso/ }).click();
  await expect(page.getByLabel('Caffeine (mg)')).toHaveValue('77');
  await click(page, 'Delete');
  await click(page, 'Undo');
  await expect(page.getByText(/Restored Espresso/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /^Edit Espresso/ })).toBeVisible();
  await page.getByRole('link', { name: 'Patterns' }).click();
  await click(page, 'History');
  await expect(page.getByText('Daily history')).toBeVisible();
  await checkAccessibility(page);
});

test('offline shell survives a personal data reset and rolls into tomorrow', async ({ page, context }) => {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await click(page, 'Erase personal data…');
  await click(page, 'Erase all my data');
  await expect(page.getByText('All data erased from this browser')).toBeVisible();
  await page.getByRole('link', { name: 'Today' }).click();
  await click(page,'Start my day');
  await click(page, 'Tomorrow');
  await click(page, 'Set a goal');
  await page.locator('input[name=goal]').fill('Read the chapter');
  await click(page, 'Save goal');
  await expect(page.getByText('Read the chapter')).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-21T04:01:00-08:00'));
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Read the chapter')).toBeVisible();
  await click(page, 'Log drink');
  await expect(page.getByRole('searchbox')).toBeVisible();
});

test('the forecast can be explored by keyboard without trapping focus in a comparison', async ({ page }) => {
  await logDrink(page, 'Espresso', 64);
  await page.getByRole('link', { name: 'Science', exact: true }).click();
  const chart = page.getByRole('slider', { name: 'Active caffeine by time' });
  await chart.press('Home');
  await expect(chart).toHaveAttribute('aria-valuenow', '0');
  await chart.press('ArrowRight');
  await expect(chart).toHaveAttribute('aria-valuenow', '15');
  await chart.press('Shift+ArrowRight');
  await expect(chart).toHaveAttribute('aria-valuenow', '75');
  await chart.press('End');
  await expect(chart).toHaveAttribute('aria-valuenow', '1440');
  await chart.press('Escape');
  await expect(chart).toHaveAttribute('aria-valuenow', '390');
  await click(page, 'Compare a drink');
  const modal = page.getByRole('dialog');
  const slider = modal.getByRole('slider');
  await slider.press('Shift+ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', /→/);
  await slider.press('Escape');
  await expect(slider).toHaveAttribute('aria-valuenow', '390');
  await slider.press('Escape');
  await expect(modal).toHaveCount(0);
});

test('a bookmark stays private and opens an editable draft for the next date', async ({ page }) => {
  await click(page, 'Set a goal');
  await page.locator('input[name=goal]').fill('Read');
  await click(page, 'Save goal');
  await click(page, 'Check in');
  await click(page, 'Made progress');
  await page.locator('[name=nextStep]').fill('Read chapter two');
  await click(page, 'Save check-in');
  await click(page, 'Tomorrow');
  await page.getByRole('button', { name: /Pick up where/ }).click();
  await expect(page.locator('input[name=goal]')).toHaveValue('Read chapter two');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Set a goal' })).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-21T08:01:00-08:00'));
  await page.reload();
  await page.getByRole('button', { name: /Pick up where/ }).click();
  await click(page, 'Save goal');
  await expect(page.locator('.intention h2')).toHaveText('Read chapter two');
});

test('read about tea, calculate a label and review before logging', async ({ page }) => {
  await click(page, 'Log drink');
  await page.getByRole('searchbox').fill('black tea');
  await click(page, 'Adjust serving for Black tea');
  await click(page, 'About Black tea');
  await expect(page.getByText(/L-theanine/)).toBeVisible();
  await checkAccessibility(page);
  await page.keyboard.press('Escape');
  await click(page, 'Calculate from label');
  await page.getByLabel('Caffeine on label').fill('32');
  await page.getByLabel('Amount you drank').fill('250');
  await expect(page.getByRole('button', { name: 'Use 80 mg' })).toBeVisible();
  await page.getByLabel('Label lists caffeine').selectOption('1');
  await page.getByLabel('Servings you had').fill('1.5');
  await checkAccessibility(page);
  await click(page, 'Use 48 mg');
  await expect(page.getByLabel('Caffeine (mg)')).toHaveValue('48');
  await page.getByRole('dialog').getByRole('button', { name: 'Log drink' }).click();
  await expect(page.getByText('48 mg logged')).toBeVisible();
});

test('replaying a smaller cup leaves the log and morning answer intact', async ({ page }) => {
  await page.locator('.rest-morning summary').click();
  await click(page, 'Rested');
  await logDrink(page, 'Espresso', 64);
  await page.getByRole('link', { name: 'Science', exact: true }).click();
  await click(page, 'Replay last drink');
  await expect(page.getByText(/At half size/)).toBeVisible();
  await click(page, 'Skip');
  await expect(page.locator('.replayed')).toHaveText(/0 mg/);
  await click(page, '2h earlier');
  await expect(page.getByText(/At 8:30 AM/)).toBeVisible();
  await checkAccessibility(page);
  await page.reload();
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(page.getByText('64 mg logged')).toBeVisible();
  await page.locator('.rest-morning summary').click();
  await expect(page.getByRole('button', { name: 'Rested',exact:true })).toHaveAttribute('aria-pressed', 'true');
  await click(page, 'Tired');
  await page.getByRole('link', { name: 'Patterns' }).click();
  await expect(page.getByRole('button', { name: 'Tired',exact:true })).toHaveAttribute('aria-pressed', 'true');
});

test('typing a named drink and amount opens a review and saves it for reuse', async ({ page }) => {
  await click(page, 'Log drink');
  const search = page.getByRole('searchbox');
  await search.fill('Station chai 42mg');
  await search.press('Enter');
  await expect(page.getByLabel('Drink name')).toHaveValue('Station chai');
  await expect(page.getByLabel('Caffeine (mg)')).toHaveValue('42');
  await click(page, 'Save and log');
  await expect(page.getByText('42 mg logged')).toBeVisible();
  await expect(page.getByText('Absorbing')).toBeVisible();
  await page.reload();
  await click(page, 'Log drink');
  await page.getByRole('searchbox').fill('station');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Log Station chai/ })
    .click();
  await expect(page.getByText('84 mg logged')).toBeVisible();
});
