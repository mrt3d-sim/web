import { expect, test } from '@playwright/test';
import { DISCLAIMER_EN, DISCLAIMER_ID, setLang, skipSplash, VIEWPORTS } from './helpers';

for (const viewport of VIEWPORTS) {
  for (const lang of ['id', 'en'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${lang}`, () => {
      test.use({ viewport });

      test.beforeEach(async ({ page }) => {
        await skipSplash(page);
        await setLang(page, lang);
        await page.goto('/');
      });

      test('header disclaimer is fully visible, unoccluded, on sign background', async ({ page }) => {
        const bar = page.getByTestId('disclaimer');
        await expect(bar).toHaveCSS('background-color', 'rgb(17, 23, 33)');
        await expect(bar).toHaveAttribute('role', 'note');
        const en = bar.getByText(DISCLAIMER_EN, { exact: true });
        await expect(en).toBeInViewport({ ratio: 1 });
        const id = bar.getByText(DISCLAIMER_ID, { exact: true });
        if (lang === 'id') {
          await expect(id).toBeInViewport({ ratio: 1 });
          const [idBox, enBox] = [await id.boundingBox(), await en.boundingBox()];
          expect(idBox!.y).toBeLessThan(enBox!.y);
        } else {
          await expect(id).toBeHidden();
        }
        const occluded = await bar.evaluate((node) => {
          const texts = [...node.querySelectorAll<HTMLElement>('[data-lang], [data-i18n-always]')].filter(
            (el) => el.offsetParent !== null,
          );
          return texts.some((el) => {
            const r = el.getBoundingClientRect();
            const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return !(top && el.contains(top));
          });
        });
        expect(occluded).toBe(false);
        await page.screenshot({
          path: `test-results/disclaimer-${viewport.width}x${viewport.height}-${lang}.png`,
        });
      });

      test('header stays pinned after scrolling and does not overflow', async ({ page }) => {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await expect(page.getByTestId('disclaimer').getByText(DISCLAIMER_EN, { exact: true })).toBeInViewport({
          ratio: 1,
        });
        const overflow = await page.locator('header').evaluate((h) => h.scrollWidth - h.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      });

      test('page does not scroll sideways and the language toggle is on screen', async ({ page }) => {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        await expect(page.getByRole('radio', { name: 'English' })).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('radio', { name: 'Bahasa Indonesia' })).toBeInViewport({ ratio: 1 });
      });

      test('footer repeats the disclaimer', async ({ page }) => {
        const footer = page.getByTestId('disclaimer-footer');
        await expect(footer.getByText(DISCLAIMER_EN, { exact: true })).toHaveCount(1);
        await expect(page.locator('footer')).toContainText(DISCLAIMER_EN);
      });
    });
  }
}

for (const viewport of VIEWPORTS) {
  test(`splash shows the disclaimer ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const splash = page.locator('.splash');
    await expect(splash).toBeVisible();
    await expect(splash.getByText(DISCLAIMER_EN, { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(splash.getByText(DISCLAIMER_ID, { exact: true })).toBeInViewport({ ratio: 1 });
  });

  test(`splash shows EN disclaimer only in EN ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await setLang(page, 'en');
    await page.goto('/');
    const splash = page.locator('.splash');
    await expect(splash).toBeVisible();
    await expect(splash.getByText(DISCLAIMER_EN, { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(splash.getByText(DISCLAIMER_ID, { exact: true })).toBeHidden();
  });
}

test('sign band has logo with alt and 3px queue-line rule', async ({ page }) => {
  await skipSplash(page);
  await page.goto('/');
  const logo = page.locator('header img');
  await expect(logo).toHaveAttribute('alt', 'MRT3D Sim');
  expect((await logo.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  await expect(page.locator('header .sign-band')).toHaveCSS('height', '56px');
  const rule = page.locator('header .rule');
  await expect(rule).toHaveCSS('height', '3px');
  await expect(rule).toHaveCSS('background-color', 'rgb(245, 198, 98)');
});

test('language toggle focus ring is white on the sign band', async ({ page }) => {
  await skipSplash(page);
  await page.goto('/');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const focused = page.locator('.sign-band :focus-visible');
  await expect(focused).toHaveCount(1);
  await expect(focused).toHaveCSS('outline-color', 'rgb(255, 255, 255)');
  await expect(focused).toHaveCSS('outline-width', '2px');
  await expect(focused).toHaveCSS('outline-offset', '2px');
});

test('meta description follows the language toggle', async ({ page }) => {
  await skipSplash(page);
  await page.goto('/');
  const meta = page.locator('meta[name=description]');
  await expect(meta).toHaveAttribute('content', /^Simulasi 3D/);
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(meta).toHaveAttribute('content', /^3D simulation/);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(meta).toHaveAttribute('content', /^3D simulation/);
});

test('skip link is the first tab stop and moves focus past the header', async ({ page }) => {
  await skipSplash(page);
  await page.goto('/');
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Langsung ke konten' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  const hidden = await page.evaluate(() => {
    const header = document.querySelector('header')!.getBoundingClientRect().bottom;
    return document.querySelector('main h1')!.getBoundingClientRect().top < header;
  });
  expect(hidden).toBe(false);
});
