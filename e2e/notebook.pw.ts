import { test, expect, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const click = (page: Page, name: string) => button(page, name).click();
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await click(page, 'Start my day');
});
test('Miso grows offline, remembers a scarf, and turns back through journal days', async ({
  page,
  context,
}) => {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.getByRole('button', { name: /Miso’s notebook/ }).click();
  await expect(page.getByText('A new kitten')).toBeVisible();
  await click(page, 'Lilac scarf');
  await expect(button(page, 'Lilac scarf')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await page.locator('.rest-morning summary').click();
  await click(page, 'Tired');
  await click(page, 'Set a goal');
  await page.locator('input[name=goal]').fill('My private plan');
  await click(page, 'Save goal');
  await expect(page.getByRole('heading', { name: 'My private plan' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /Miso’s notebook/ }).press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(button(page, 'Lilac scarf')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog).toContainText('Day 2 together');
  await expect(dialog).toContainText('My private plan');
  await click(page, 'Earlier memory');
  await expect(dialog).toContainText('Next morning: Tired');
  await expect(dialog).not.toContainText('My private plan');
  await click(page, 'Later memory');
  await expect(dialog).toContainText('Day 2 together');
  await checkAccessibility(page);
  await click(page, 'Make a postcard');
  await click(page, 'A hello');
  await expect(dialog.getByRole('img', { name: /Saw this little face/ })).toHaveJSProperty(
    'naturalWidth',
    1200,
  );
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Miso’s notebook/ })).toBeFocused();
});
test('the mug previews the pinned drink at the current time without logging it', async ({ page }) => {
  await click(page, 'Log drink');
  await click(page, 'Favorites');
  await page.getByRole('searchbox', { name: 'Search favorites' }).fill('matcha');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Matcha/ })
    .click();
  await click(page, 'Done');
  await expect(page.getByText('Favorites saved')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.drink-dialog')).toHaveCount(0);
  await click(page, 'Preview a drink');
  await click(page, 'Preview Matcha with Miso');
  await expect(page.getByRole('dialog').getByRole('combobox', { name: 'Drink', exact: true })).toHaveValue(
    'matcha',
  );
  await expect(page.getByRole('columnheader', { name: '+70 mg' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('No drinks logged yet.')).toBeVisible();
});
test('postcard preview and PNG use only the chosen note, never page text or automatic sharing', async ({
  page,
}) => {
  await click(page, 'Set a goal');
  await page.locator('input[name=goal]').fill('Private title');
  await page.locator('[name=reason]').fill('Private reason');
  await click(page, 'Save goal');
  await expect(page.getByRole('heading', { name: 'Private title' })).toBeVisible();
  await page.evaluate(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, x, y, w) {
      document.body.dataset.drawn = (document.body.dataset.drawn || '') + t;
      original.call(this, t, x, y, w);
    };
    Object.defineProperty(navigator, 'share', {
      value: () => {
        document.body.dataset.sent = 'yes';
        return Promise.resolve();
      },
    });
    Object.defineProperty(navigator, 'canShare', { value: () => true });
  });
  await page.getByRole('button', { name: /Miso’s notebook/ }).click();
  await click(page, 'Make a postcard');
  const dialog = page.getByRole('dialog');
  await click(page, 'A cheer');
  await expect(dialog.getByRole('img', { name: /in your corner/ })).toBeVisible();
  await page.getByLabel('Write your own note').fill('Tea on Sunday?');
  const preview = dialog.getByRole('img', { name: /Tea on Sunday/ });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty('naturalWidth', 1200);
  await expect(preview).toHaveJSProperty('naturalHeight', 960);
  await expect(dialog).not.toContainText('Private');
  await checkAccessibility(page);
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Save picture' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toEqual('miso-postcard.png');
  const fs = await import('node:fs/promises');
  const bytes = await fs.readFile(await file.path());
  expect(bytes.readUInt32BE(16)).toEqual(1200);
  expect(bytes.readUInt32BE(20)).toEqual(960);
  const text = await page.locator('body').getAttribute('data-drawn');
  expect(text).not.toMatch(/Private|mg|2026/);
  expect(text).toContain('Tea on Sunday?');
  await expect(page.locator('body')).not.toHaveAttribute('data-sent', 'yes');
  await click(page, 'Share…');
  await expect(page.locator('body')).toHaveAttribute('data-sent', 'yes');
  await click(page, 'Notebook');
  await expect(button(page, 'Make a postcard')).toBeFocused();
});
