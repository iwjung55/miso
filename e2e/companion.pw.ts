import { test, expect } from '@playwright/test';
import { checkAccessibility } from './accessibility';

test('Miso is cared for once per action, survives reload and wakes after missed mornings', async ({ page }) => {
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const meter = page.locator('.life-meter');
  const requests: string[] = [];
  page.on('request', (req) => {
    if (req.method() !== 'GET' || req.url().includes('/api/')) requests.push(req.method());
  });
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00-08:00'));
  await page.goto('./');
  await tap('Start my day');
  await expect(meter).toHaveAccessibleName('1 of 3 hearts');
  await tap('Feed Miso');
  await tap('Check Miso’s bowl');
  await expect(meter).toHaveAccessibleName('2 of 3 hearts');
  await tap('Pet Miso the cat');
  const stage = page.locator('.pet-stage');
  const bounds = await stage.boundingBox();
  if (!bounds) throw new Error('Missing Miso');
  await page.mouse.move(bounds.x + bounds.width * 0.795, bounds.y + bounds.height * 0.29);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.64, bounds.y + bounds.height * 0.42, { steps: 7 });
  await expect(stage.locator('.held-thread')).toHaveCount(1);
  await page.mouse.up();
  await expect(page.getByRole('link', { name: 'Send a visit' })).toBeVisible();
  await expect(meter).toHaveAccessibleName('3 of 3 hearts');
  await page.reload();
  await expect(page.locator('.pet-story')).toContainText('1-day streak');
  await expect(page.locator('.pet-stage .supper')).toBeVisible();
  await tap('Share Miso');
  await expect(page.getByRole('img', { name: /Special delivery/ })).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('Send a visit');
  await checkAccessibility(page);
  await tap('Close');
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00-08:00'));
  await page.reload();
  await expect(meter).toHaveAccessibleName('0 of 3 hearts');
  await expect(page.getByText('Wake Miso up.')).toBeVisible();
  await tap('Feed Miso');
  await expect(meter).toHaveAccessibleName('1 of 3 hearts');
  await expect(page.locator('.reading')).toContainText('No drinks logged');
  expect(requests).toEqual([]);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await tap('Erase personal data…');
  await tap('Erase all my data');
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await tap('Start my day');
  await expect(meter).toHaveAccessibleName('1 of 3 hearts');
  await expect(page.locator('.pet-stage .miso-plant')).toHaveCount(0);
  await expect(page.getByText('New kitten')).toBeVisible();
});
test('film autoplays, seeks, skips and replays after setup', async ({ page }) => {
  await page.goto('./');
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const timeline = page.getByRole('slider', { name: 'Introduction position in seconds' });
  await expect.poll(async () => Number(await timeline.inputValue())).toBeGreaterThan(0.1);
  await tap('Pause introduction');
  const value = await timeline.inputValue();
  await page.waitForTimeout(110);
  await expect(timeline).toHaveValue(value);
  await timeline.press('End');
  await expect(page.getByRole('heading')).toContainText('Send him over');
  await tap('Skip intro');
  await tap('Choose scarf');
  await tap('Blueberry scarf');
  await tap('Start my day');
  await expect(page.locator('.pet-stage [data-scarf]')).toHaveAttribute('data-scarf', 'Blueberry');
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: 'Watch intro' }).click();
  await expect.poll(async () => Number(await timeline.inputValue())).toBeGreaterThan(0.1);
  await tap('Start my day');
  await expect(page.locator('.pet-stage [data-scarf]')).toHaveAttribute('data-scarf', 'Blueberry');
});

test('a fast feed and scratch save both actions while duplicate taps count once', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00-08:00'));
  await page.goto('./');
  await page.getByRole('button', { name: 'Start my day' }).click();
  await page.locator('.pet-stage').evaluate((stage) => {
    for (const action of ['.bowl-touch', '.bowl-touch', '.pet-touch']) {
      stage.querySelector<HTMLButtonElement>(action)!.click();
    }
  });
  await expect(page.locator('.life-meter')).toHaveAccessibleName('3 of 3 hearts');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play with yarn', exact: true })).toBeVisible();
  await expect(page.locator('.care')).toContainText('1-day streak');
});

test('Miso is vector-drawn, reacts to a stroke and changes paws as the yarn crosses the scene', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.getByRole('button', { name: 'Start my day' }).click();
  const stage = page.locator('.pet-stage');
  const part = (name: string) => stage.locator('[data-part="' + name + '"]');
  await expect(stage.locator('image,img')).toHaveCount(0);
  const bounds = await stage.boundingBox();
  if (!bounds) throw new Error('Missing Miso');
  const move = (x: number, y: number) =>
    page.mouse.move(bounds.x + (x * bounds.width) / 460, bounds.y + (y * bounds.height) / 283);
  const before = await part('head').getAttribute('transform');
  await page.waitForTimeout(220);
  expect(await part('head').getAttribute('transform')).toEqual(before);
  // Touch drags don't always dispatch a click. The captured release must
  // count both actions even if the platform suppresses that follow-up event.
  await stage.evaluate((node) => node.addEventListener('click', (e) => e.stopPropagation(), true));
  await move(183, 67);
  await page.mouse.down();
  await expect(part('leftLid')).toBeVisible();
  await expect(part('leftPupil')).not.toBeVisible();
  const lean = await part('head').getAttribute('transform');
  await move(270, 73);
  await expect(part('head')).not.toHaveAttribute('transform', lean!);
  await page.mouse.up();
  await expect(page.locator('.life-meter')).toHaveAccessibleName('2 of 3 hearts');
  await move(366, 83);
  await page.mouse.down();
  await move(316, 122);
  await expect(part('pad')).toBeVisible();
  await move(163, 119);
  await expect(part('otherPad')).toBeVisible();
  await expect(part('pad')).not.toBeVisible();
  await page.mouse.up();
  await expect(page.locator('.life-meter')).toHaveAccessibleName('3 of 3 hearts');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const still = await part('tail').getAttribute('transform');
  await expect(part('tail')).not.toHaveAttribute('transform', still!);
});

test('the two prints work offline without changing the clock, mood or hearts', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00-08:00'));
  await page.goto('./');
  await page.getByRole('button', { name: 'Start my day' }).click();
  const miso = page.locator('.pet-home');
  const mood = await miso.getAttribute('data-mood');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Show the moon over the waves' }).click();
  await expect(miso).toHaveAttribute('data-moon', 'true');
  await expect(miso).toHaveAttribute('data-night', 'false');
  await expect(miso).toHaveAttribute('data-mood', mood!);
  await expect(page.locator('.life-meter')).toHaveAccessibleName('1 of 3 hearts');
  await page.getByRole('button', { name: 'Share Miso' }).click();
  await expect(page.getByRole('img', { name: /Special delivery/ })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Show the sun over the waves' }).click();
  await expect(miso).toHaveAttribute('data-moon', 'false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );

  // A phone on its side still needs room for both the bowl and the actions above the tab bar.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [width, height] of [[568, 320], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    const tabs = await page.locator('.dock').boundingBox();
    for (const selector of ['.bowl-touch', '.pet-buttons']) {
      const rect = await page.locator(selector).boundingBox();
      expect(rect!.y + rect!.height).toBeLessThanOrEqual(tabs!.y + 1);
    }
  }
});
