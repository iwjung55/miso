import { logDrink } from './logDrink';
import { ageCheck } from './social';
import { test, expect, type Page } from '@playwright/test';
import { checkAccessibility } from './accessibility';
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
test('a tea invite waits for consent, supports a refresh, and closes both seats', async ({
  page,
  context,
}) => {
  await page.goto('./');
  await click(page, 'Start my day');
  await click(page, 'Share Miso');
  await click(page, 'Start a tea break');
  await ageCheck(page);
  await page.getByLabel(/Nickname/).fill('Milo');
  await click(page, 'Create invite');
  const url = await page.getByLabel('Invitation link').inputValue();
  const friend = await context.newPage();
  await friend.goto(url);
  await friend.getByLabel(/Nickname/).fill('Jules');
  await expect(page.getByText('One seat saved.')).toBeVisible();
  await click(friend, 'Join tea break');
  await click(page, 'Pass a cookie');
  await expect(friend.getByText(/Milo saved/)).toBeVisible();
  await page.reload();
  await expect(page.getByText('Jules', { exact: true })).toBeVisible();
  await click(friend, 'Send love');
  await expect(page.getByText(/Jules sent/)).toBeVisible();
  await checkAccessibility(page);
  await click(friend, 'End break for both');
  await expect(page.getByText(/table has closed/)).toBeVisible();
});
test('timing and half-life previews never log a drink, and the curve has a peak shortcut', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await click(page, 'Start my day');
  await page.getByRole('link', { name: 'Science', exact: true }).click();
  await page.getByLabel('Preview drink', { exact: true }).selectOption('drip-coffee');
  await expect(page.locator('.try-dose strong').first()).toHaveText('95 mg');
  const timing = page.getByLabel('Try a different drink time');
  await timing.press('End');
  await expect(timing).toHaveAttribute('aria-valuetext', '10:00 PM');
  await page.getByRole('button', { name: /5 h half-life/ }).click();
  await page.locator('#trial-half').press('ArrowRight');
  await expect(page.locator('#trial-half')).toHaveValue('5.5');
  await click(page, 'End preview');
  await click(page, 'Curve');
  await page.getByRole('button', { name: /^Peak ·/ }).click();
  await expect(page.locator('.read-cursor')).toContainText('Example');
  await click(page, 'Back to bedtime');
  await page.reload();
  await expect(page.getByText('No drinks logged yet.')).toBeVisible();
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await logDrink(page, 'Espresso', 64);
  await logDrink(page, 'Drip coffee', 95);
  await page.getByRole('link', { name: 'Science', exact: true }).click();
  await click(page, 'By drink');
  await expect(page.locator('.contributions>div')).toHaveCount(2);
  await click(page, 'Now');
  await expect(page.getByLabel('Explore contributions by time')).toHaveAttribute(
    'aria-valuetext',
    '10:30 AM',
  );
  await checkAccessibility(page);
});
test('friends take turns, return and hide a shared rest score', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await click(page, 'Start my day');
  await page.locator('.rest-morning summary').click();
  await click(page, 'Rested');
  await expect(page.locator('.rest-badge')).toContainText('100/100');
  const friends = () => page.getByRole('link', { name: 'Friends', exact: true }).click();
  await friends();
  await ageCheck(page);
  await page.getByText('Just play for a day').click();
  await click(page, 'Create invite');
  const url = await page.getByLabel('Invitation link').inputValue();
  const guest = await context.newPage();
  await guest.goto(url);
  await click(guest, 'Join friend');
  await click(page, 'Bat the yarn');
  await click(guest, 'Bat the yarn');
  await expect(page.locator('.yarn')).toContainText('2 passes');
  await click(page, 'Share 100/100 · 1 rated');
  await expect(guest.locator('.shared-rest')).toContainText('100/100');
  await click(page, 'Close');
  await friends();
  await page.getByText('Just play for a day').click();
  await expect(page.locator('.yarn')).toContainText('2 passes');
  await click(page, 'Hide my score');
  await expect(guest.locator('.shared-rest')).not.toContainText('100/100');
  await checkAccessibility(page);
  await click(page, 'Share check-in only');
  await expect(guest.locator('.tandem')).toContainText('1 of 2');
  await click(page, 'Send a visit');
  await guest.getByText('Meet your visitor on Today').click();
  await click(guest, 'Welcome Miso');
  await expect(page.getByText('Visit again')).toBeVisible();
  await guest.getByRole('link', { name: 'Friends', exact: true }).click();
  await guest.getByText('Just play for a day').click();
  await click(guest, 'Close room for both');
});
test('swap two recipes without logging, browse the lighter menu and explore a night', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await click(page, 'Start my day');
  await page.getByRole('link', { name: 'Science', exact: true }).click();
  await page.getByText('Swap a cup', { exact: true }).click();
  await page.getByLabel('First drink', { exact: true }).selectOption({ label: 'Dirty chai' });
  await page.getByLabel('Alternative drink').selectOption({ label: 'Sencha' });
  await page.getByLabel('Hours before bedtime').press('Home');
  await expect(page.locator('.study')).toContainText('less');
  await page.getByText('What changes the estimate?').click();
  await checkAccessibility(page);
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(page.locator('.reading')).toContainText('No drinks logged');
  await click(page, 'Log drink');
  await click(page, 'Browse drinks, Suggested');
  await click(page, '≤ 50 mg');
  await expect(page.getByRole('button', { name: 'Adjust serving for Sencha' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Adjust serving for Dirty chai' })).toHaveCount(0);
  await click(page, 'Close');
  await page.getByRole('link', { name: 'Patterns', exact: true }).click();
  await click(page, 'So-so');
  await expect(page.locator('.week-top')).toContainText('50 / 100');
  await page.getByLabel('No caffeine that day').check();
  await click(page, 'Trends');
  await expect(page.locator('.bars button')).toHaveCount(1);
  await click(page, 'Intake');
  await expect(page.locator('.study')).toContainText('0 mg logged');
});
test('a scarf follows Miso into a voluntary visit, and a tired day still counts', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:30:00-08:00'));
  await page.goto('./');
  await click(page, 'Skip intro');
  await click(page, 'Choose scarf');
  await click(page, 'Lilac scarf');
  await click(page, 'Next scene');
  await click(page, 'Next scene');
  await checkAccessibility(page);
  await click(page, 'Start with a friend');
  await ageCheck(page);
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Lilac scarf' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await click(page, 'Close');
  await page.locator('.rest-morning summary').click();
  await click(page, 'Tired');
  await expect(page.locator('.care')).toContainText('1-day streak');
  await expect(page.locator('.pet-home .nap-cat')).toHaveCount(1);
  await logDrink(page, 'Cold brew', 205);
  await click(page, 'Dismiss');
  await page.clock.setFixedTime(new Date('2026-12-20T11:45:00-08:00'));
  await page.reload();
  await logDrink(page, 'Cold brew', 205);
  await expect(page.locator('.pet-home .wired-cat')).toHaveCount(1);
  await expect(page.locator('.care')).toContainText('1-day streak');
  await expect(page.locator('.rest-badge')).toContainText('0/100');
});
