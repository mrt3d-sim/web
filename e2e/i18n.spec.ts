import { expect, test } from '@playwright/test';
import { skipSplash } from './helpers';

test.beforeEach(async ({ page }) => {
  await skipSplash(page);
});

test('defaults to Indonesian', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Simulasi Stasiun 3D', { useInnerText: true });
});

test('switches to English and persists across reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('3D Station Simulation', { useInnerText: true });
  await expect(page).toHaveTitle('3D Station Simulation');
  await expect(page.locator('[data-lang=id]:visible')).toHaveCount(0);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('[data-lang=id]:visible')).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'English' })).toHaveAttribute('aria-checked', 'true');
});

test('keyboard arrow selects English', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Bahasa Indonesia' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('radio', { name: 'English' })).toBeFocused();
});

test('every text node in body is inside a language marker', async ({ page }) => {
  await page.goto('/');
  const offenders = await page.evaluate(() => {
    const bad: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent?.trim();
      const parent = n.parentElement;
      if (!text || !parent || parent.closest('script, style')) continue;
      if (!parent.closest('[data-lang], [data-i18n-always], [data-lang-option]')) bad.push(text);
    }
    return bad;
  });
  expect(offenders).toEqual([]);
});
