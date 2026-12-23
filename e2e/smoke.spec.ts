import { expect, test } from '@playwright/test';
import { t } from '../src/i18n/catalog';
import { pick } from './helpers';

test('landing loads with title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(t('id', 'meta.title'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
});

test('the content policy stops no script of the page, and stops a foreign one', async ({ page }) => {
  const refused: string[] = [];
  page.on('console', (m) => /content security policy/i.test(m.text()) && refused.push(m.text()));
  for (const path of ['/', '/en/', '/masukan/', '/en/feedback/', '/no-such-page']) {
    await page.goto(path);
    await pick(page, 'theme', path.startsWith('/en/') ? 'Dark' : 'Gelap');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.evaluate(() => localStorage.clear());
    await page.context().clearCookies();
  }
  expect(refused).toEqual([]);
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'window.foreign = true';
    document.body.append(script);
  });
  expect(await page.evaluate(() => 'foreign' in window)).toBe(false);
  await expect.poll(() => refused.length).toBe(1);
});
