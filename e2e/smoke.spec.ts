import { expect, test } from '@playwright/test';
import { t } from '../src/i18n/catalog';
import { skipSplash } from './helpers';

test.beforeEach(async ({ page }) => {
  await skipSplash(page);
});

test('landing loads with title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(t('id', 'meta.title'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
});
