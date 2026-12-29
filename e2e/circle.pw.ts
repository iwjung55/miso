import { logDrink } from './logDrink';
import { ageCheck } from './social';
import { test, expect, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
async function join(p: Page, name: string) {
  await ageCheck(p);
  await p.getByLabel('Nickname').fill(name);
  await click(p, 'Create my profile');
  const secret = await p.getByLabel('recovery key', { exact: true }).inputValue();
  await click(p, 'Continue');
  return secret;
}
test('a lasting circle across separate browsers with one-use invites and removal', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(60000);
  const other = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await page.goto('./#/friends');
  await expect(page.getByLabel('Age in years')).toBeVisible();
  await checkAccessibility(page);
  const key = await join(page, 'Milo');
  await click(page, 'Add a friend');
  const url = await page.getByLabel('invite', { exact: true }).inputValue();
  await other.goto(url);
  await join(other, 'June');
  await click(other, 'Ask to join');
  await click(page, 'Accept');
  await page.reload();
  await page.locator('.garden button').click();
  await click(page, 'Send a visit');
  await click(page, 'Bat the yarn');
  await expect(page.getByText('Playtime with Miso counts toward today’s care.')).toBeVisible();
  await expect(page.locator('.life-meter')).toHaveAccessibleName('2 of 3 hearts');
  await other.reload();
  await expect(other.locator('.life-meter')).toHaveAccessibleName('1 of 3 hearts');
  await other.locator('.garden button').click();
  await click(other, 'Welcome Miso');
  await click(other, 'Bat the yarn');
  await expect(page.getByText(/June welcomed/)).toBeVisible({ timeout: 8000 });
  await checkAccessibility(page);
  const moved = await browser.newPage();
  await moved.goto(new URL('./#/friends', baseURL).href);
  await ageCheck(moved);
  await click(moved, 'I have a recovery key');
  await moved.getByLabel('Recovery key').fill(key);
  await click(moved, 'Move my circle');
  await click(moved, 'Continue');
  await moved.locator('.garden button').click();
  await expect(moved.getByText(/2 passes/)).toBeVisible();
  await click(moved, 'Remove friend');
  await click(moved, 'Confirm removal');
  await expect(other.locator('.garden')).toBeVisible({ timeout: 8000 });
  await expect(other.locator('.garden button')).toHaveCount(0);
  await expect(page.getByText(/session ended/)).toBeVisible({ timeout: 8000 });
  await page.reload();
  await expect(page.getByText('I have a recovery key')).toBeVisible();
  await expect(page.locator('.garden')).toHaveCount(0);
  await click(moved, 'Profile');
  await click(moved, 'Sign out of this circle');
  await click(moved, 'Confirm sign out');
  await expect(moved.getByLabel('Age in years')).toBeVisible();
  await other.close();
  await moved.close();
});
test('roam persists and next cup opens a preview', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await click(page, 'Start my day');
  await page.getByRole('button', { name: /Miso’s notebook/ }).click();
  await page.getByRole('switch', { name: 'Let Miso roam' }).click();
  await click(page, 'Close');
  await page.reload();
  await expect(page.locator('.roamer')).toBeVisible();
  await expect(page.locator('.roamer')).toHaveCSS('pointer-events', 'none');
  await click(page, 'Preview a drink');
  await page.locator('.next-cup').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await click(page, 'Close');
  await click(page, 'Cancel preview');
  await expect(page.locator('.reading')).toContainText('No drinks logged');
  await logDrink(page, 'Espresso', 64);
  await page.getByRole('button', { name: /caffeine forecast/ }).click();
  await expect(page.locator('.next-cup')).toContainText('caffeine-free');
});

test('an underage response keeps every social entry local across reloads', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes('/api/')) calls.push(req.url());
  });
  await page.goto('./#/tea');
  await page.getByLabel('Age in years').fill('17');
  await click(page, 'Continue');
  for (const route of ['friends', 'play', 'circle/abc', 'tea/abc', 'friends/abc']) {
    await page.goto('./#/' + route);
    await page.reload();
    await expect(page.getByText(/Friends and tea breaks are for adults/)).toBeVisible();
    await expect(page.getByLabel(/Nickname/)).toHaveCount(0);
  }
  expect(calls).toEqual([]);
});

test('local fonts and private age entry on the production page', async ({ page }) => {
  const thirdParties: string[] = [];
  const fonts: string[] = [];
  page.on('request', (req) => {
    if (!/^https?:/.test(req.url())) return;
    if (new URL(req.url()).origin !== new URL(page.url()).origin && !req.isNavigationRequest())
      thirdParties.push(req.url());
    if (req.resourceType() === 'font') fonts.push(req.url());
  });
  await page.goto('./#/friends');
  await page.getByLabel('Age in years').fill('37');
  await click(page, 'Continue');
  await page.getByLabel('Nickname').fill('Milo');
  const signup = page.waitForRequest('**/api/circle');
  await click(page, 'Create my profile');
  expect((await signup).postDataJSON()).toEqual({
    action: 'create',
    device: null,
    name: 'Milo',
    scarf: expect.any(String),
    adult: true,
  });
  await page.getByLabel('recovery key', { exact: true }).waitFor();
  expect(fonts.length).toBeGreaterThan(0);
  expect(thirdParties).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('daymark:social-access'))).toBe('adult');
});

test('mutual friends see check-ins, private reactions, erasure and reports across devices', async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  const other = await browser.newPage({ viewport: { width: 375, height: 812 } });
  try {
    await page.goto('./#/friends');
    await join(page, 'Lily');
    await click(page, 'Add a friend');
    await other.goto(await page.getByLabel('invite', { exact: true }).inputValue());
    await join(other, 'Sam');
    await click(other, 'Ask to join');
    await click(page, 'Accept');
    await click(page, 'Tea break');
    await expect(other.getByText('Taking a tea break')).toBeVisible({ timeout: 8000 });
    await click(other, 'Wave back');
    await expect(page.getByText('To Sam (waved)')).toBeVisible({ timeout: 8000 });
    await checkAccessibility(page);
    await click(page, 'Remove check-in · Taking a tea break');
    await expect(other.getByText('Taking a tea break')).toHaveCount(0, { timeout: 8000 });
    await click(other, 'Say hi');
    await expect(page.getByText('Miso says hi')).toBeVisible({ timeout: 8000 });
    await click(page, 'Visit Sam');
    await page.getByText('Block or report Sam').click();
    await page.getByLabel('Report a concern').selectOption('spam');
    await click(page, 'Report and block');
    await expect(page.getByText(/Report submitted/)).toBeVisible();
    await expect(other.locator('.garden button')).toHaveCount(0, { timeout: 8000 });
    await click(page, 'Profile');
    await page.getByText('Blocked profiles (1)').click();
    await click(page, 'Unblock');
    await expect(page.getByText(/Profile unblocked/)).toBeVisible();
    await click(page, 'Delete circle profile');
    await click(page, 'Confirm deletion');
    await expect(page.getByLabel('Age in years')).toBeVisible();
  } finally {
    await other.close();
  }
});
