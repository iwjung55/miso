import type { Page } from '@playwright/test';
export async function ageCheck(page: Page) {
  await page.getByLabel('Age in years').fill('18');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
}
