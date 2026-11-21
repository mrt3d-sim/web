import { expect, test } from '@playwright/test';
import { skipSplash } from './helpers';

test.beforeEach(async ({ page }) => {
  await skipSplash(page);
});

test('landing loads with title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Simulasi Stasiun 3D');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
});
