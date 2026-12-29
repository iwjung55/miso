import { expect, type Page } from '@playwright/test';
export async function logDrink(page: Page, name: string, mg: number) {
  await page.getByRole('button', { name: 'Log drink', exact: true }).click();
  const pick = page.locator('.drink-pick').filter({ hasText: name }).first();
  await expect(pick).toHaveAccessibleName(new RegExp('^Log ' + name + ' .*' + mg + ' mg'));
  await pick.click();
  await expect(page.locator('.drink-dialog')).toHaveCount(0);
}
