import { checkAccessibility } from './accessibility';
import { expect, test, type Page } from '@playwright/test';
import { ageCheck } from './social';

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

test('a direct visit link still requires an adult after reload', async ({ page }) => {
  await page.goto('./#/visit');
  await page.getByLabel('Age in years').fill('17');
  await click(page, 'Continue');
  const blocked = page.getByText(/Friends and tea breaks are for adults/);
  await expect(blocked).toBeVisible();
  await page.reload();
  await expect(blocked).toBeVisible();
  await expect(page.getByLabel('Visit code')).toHaveCount(0);
});

test('an offline guest replies and stays in recent visits until forgotten', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/friends');
  await ageCheck(page);
  const enter = page.getByRole('link', { name: 'Have a six-digit visit code?' });
  await enter.click();
  await expect(page).toHaveURL(/#\/visit$/);
  const visit = page.getByRole('region', { name: 'Tea for two' });
  const code = visit.getByLabel('Visit code');
  await code.fill('210004');
  await click(page, 'Invite in');
  await expect(visit.getByRole('alert')).toContainText('Check the six digits');
  await code.fill('210003');
  await click(page, 'Invite in');
  await expect(visit.getByRole('heading', { level: 1 })).toHaveText('Sora brought a cookie.');
  if (page.viewportSize()!.width < 960) {
    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
    );
    const back = (await visit.getByRole('link', { name: 'My circle' }).boundingBox())!;
    const dock = (await page.locator('.dock').boundingBox())!;
    expect(back.y + back.height).toBeLessThan(dock.y);
  }
  await click(page, 'Heart');
  await expect(visit.getByRole('status')).toHaveText('Miso sent a little love.');
  await expect(visit.locator('.tea-heart')).toHaveCount(2);

  await page.reload();
  await click(page, 'Sora 210 003');
  await expect(visit.getByRole('heading', { level: 1 })).toHaveText('Sora brought a cookie.');
  await click(page, 'All visits');
  await click(page, 'Forget Sora 210 003');
  await expect(visit.getByRole('status')).toHaveText('Visit forgotten.');
  await page.reload();
  await expect(code).toBeVisible();
  await expect(visit.getByRole('region', { name: 'Recent guests' })).toHaveCount(0);
  await visit.getByRole('link', { name: 'My circle' }).click();
  await expect(page).toHaveURL(/#\/friends$/);
  await expect(enter).toBeVisible();
});

test('a reply keeps both cats and only the sender’s code, even when the gift changes', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => false });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/visit');
  await ageCheck(page);
  await page.getByLabel('Visit code').fill('210\u202f003');
  await click(page, 'Invite in');
  await click(page, 'Heart');
  await click(page, 'Send Miso back');
  const region = page.getByRole('region', { name: 'Tea for two' });
  await expect(region.getByRole('heading', { level: 1 })).toHaveText('A card for Sora');
  await expect(region.locator('.tea-scene [data-scarf]')).toHaveCount(2);
  await expect(region.locator('.tea-scene [data-scarf]').last()).toHaveAttribute('data-scarf', 'Blueberry');
  await expect(region.getByRole('button', { name: 'Heart' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Visiting as').selectOption({ label: 'Yuzu' });
  await click(page, 'Cookie');
  await click(page, 'Tea');
  await click(page, 'Heart');
  const digits = await region.locator('.visit-number').innerText();
  await expect(region.getByRole('button', { name: 'Save card' })).toBeEnabled({ timeout: 15000 });
  await checkAccessibility(page);
  const download = page.waitForEvent('download');
  await click(page, 'Save card');
  const card = await download;
  expect(card.suggestedFilename()).toBe('miso-visit.png');
  expect(await card.failure()).toBeNull();
  await click(page, 'Back to Sora');
  await expect(region.getByRole('heading', { level: 1 })).toHaveText('Sora brought a cookie.');
  await click(page, 'All visits');
  await click(page, 'Send Miso');
  await expect(region.locator('.tea-scene [data-scarf]')).toHaveCount(1);
  await click(page, 'All visits');
  await page.getByLabel('Visit code').fill(digits);
  await click(page, 'Invite in');
  await expect(region.getByRole('heading', { level: 1 })).toHaveText('Yuzu sent a little love.');
});

test('interrupted passes, dragging and keyboard play all share one daily heart', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-21T10:30:00-08:00'));
  await page.goto('./');
  await click(page, 'Start my day');
  await page.goto('./#/visit');
  await ageCheck(page);
  await page.getByLabel('Visit code').fill('210003');
  await click(page, 'Invite in');
  const ball = page.getByRole('button', { name: 'Roll the yarn to Sora' });
  const status = page.locator('.visit [role=status]');
  const from = (await ball.boundingBox())!;
  const cx = from.x + from.width / 2;
  const cy = from.y + from.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 80, cy, { steps: 8 });
  const dragged = (await ball.boundingBox())!;
  expect(dragged.x + dragged.width / 2 - cx).toBeCloseTo(80, 0);
  await page.mouse.up();
  await expect(status).toContainText('Miso caught it!');
  await click(page, 'Yarn');
  await click(page, 'Yarn');
  await click(page, 'Tea');
  await expect(status).toHaveText('Miso poured the tea.');
  await expect.poll(async () => (await ball.boundingBox())!.x).toBeCloseTo(from.x, 0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ball.press('Enter');
  await expect(status).toContainText('Miso caught it!');
  await checkAccessibility(page);
  await page.reload();
  await page.getByRole('link', { name: 'Today', exact: true }).first().click();
  await expect(page.locator('.life-meter')).toHaveAccessibleName('2 of 3 hearts');
});

test('returning to visits does not steal focus as a new code is entered', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/visit');
  await ageCheck(page);
  await click(page, 'Send Miso');
  const back = page.getByRole('button', { name: 'All visits', exact: true });
  // Model a keyboard or assistive technology selecting the new field in
  // the first turn after navigation, before the next animation frame.
  const stayed = await back.evaluate(async (button: HTMLButtonElement) => {
    button.click();
    await Promise.resolve();
    const field = document.querySelector<HTMLInputElement>('#visit-code')!;
    field.focus();
    await new Promise(requestAnimationFrame);
    return document.activeElement === field;
  });
  expect(stayed).toBe(true);
  await page.keyboard.type('210003');
  await page.keyboard.press('Enter');
  await expect(page.locator('.visit h1')).toHaveText('Sora brought a cookie.');
});
