import { expect, test } from '@playwright/test';
import { t } from '../src/i18n/catalog';
import { pick, skipSplash } from './helpers';

test.beforeEach(async ({ page }) => {
  await skipSplash(page);
});

test('defaults to Indonesian', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('id', 'hero.title'), { useInnerText: true });
});

test('switches to English and persists across reload', async ({ page }) => {
  await page.goto('/');
  await pick(page, 'lang', 'English');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('en', 'hero.title'), { useInnerText: true });
  await expect(page).toHaveTitle('3D Station Simulation');
  await expect(page.locator('[data-lang=id]:visible')).toHaveCount(0);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('[data-lang=id]:visible')).toHaveCount(0);
  await page.getByRole('button', { name: 'Language: English' }).click();
  await expect(page.getByRole('menuitemradio', { name: 'English' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('menuitemradio', { name: 'Bahasa Indonesia' })).toHaveAttribute('aria-checked', 'false');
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
      if (!parent.closest('[data-lang], [data-i18n-always]')) bad.push(text);
    }
    return bad;
  });
  expect(offenders).toEqual([]);
});
