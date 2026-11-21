import { expect, test } from '@playwright/test';

test('landing loads with title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Simulasi Stasiun 3D');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
});
