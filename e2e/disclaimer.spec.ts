import { expect, test } from '@playwright/test';
import { t } from '../src/i18n/catalog';
import { DISCLAIMER_EN, DISCLAIMER_ID, holdSplash, openTools, pick, setLang, skipSplash, VIEWPORTS } from './helpers';

for (const viewport of VIEWPORTS) {
  for (const lang of ['id', 'en'] as const) {
    test.describe(`${viewport.width}x${viewport.height} ${lang}`, () => {
      test.use({ viewport });

      test.beforeEach(async ({ page }) => {
        await skipSplash(page);
        await setLang(page, lang);
        await page.goto('/');
      });

      test('disclaimer bar is fully visible at the bottom, unoccluded, on its own ground', async ({ page }) => {
        const bar = page.getByTestId('disclaimer');
        await expect(bar).toHaveCSS('background-color', 'rgb(230, 235, 233)');
        await expect(bar).toHaveAttribute('role', 'note');
        // Decision 131: at the bottom of the viewport, never between the header and the content.
        const box = (await bar.boundingBox())!;
        expect(Math.abs(box.y + box.height - viewport.height)).toBeLessThanOrEqual(1);
        // Decision 142: one 32 px line in the active language only, never wrapped or cut (360 px and up).
        expect(box.height).toBe(32);
        const [shown, other] = lang === 'id' ? [DISCLAIMER_ID, DISCLAIMER_EN] : [DISCLAIMER_EN, DISCLAIMER_ID];
        const line = bar.getByText(shown, { exact: true });
        await expect(line).toBeInViewport({ ratio: 1 });
        await expect(line).toHaveAttribute('lang', lang);
        await expect(bar.getByText(other, { exact: true })).toBeHidden();
        const fit = await line.evaluate((el) => ({
          rects: el.getClientRects().length,
          clipped: el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > el.parentElement!.getBoundingClientRect().right,
        }));
        expect(fit).toEqual({ rects: 1, clipped: false });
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

      test('header and disclaimer stay pinned after scrolling, header does not overflow', async ({ page }) => {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await expect(page.getByTestId('disclaimer').getByText(lang === 'id' ? DISCLAIMER_ID : DISCLAIMER_EN, { exact: true })).toBeInViewport({
          ratio: 1,
        });
        const overflow = await page.locator('header').evaluate((h) => h.scrollWidth - h.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      });

      test('open menus never cover the disclaimer and stay on screen', async ({ page }) => {
        const bar = (await page.getByTestId('disclaimer').boundingBox())!;
        await openTools(page);
        for (const menu of ['lang', 'theme']) {
          await page.locator(`.${menu}-button`).click();
          const popup = page.locator(`[data-menu=${menu}] .menu`);
          for (const item of await popup.getByRole('menuitemradio').all()) await expect(item).toBeInViewport({ ratio: 1 });
          const box = (await popup.boundingBox())!;
          expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
          await page.keyboard.press('Escape');
        }
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      });

      test('disclaimer shows once and never covers the footer at the end of the page', async ({ page }) => {
        // The bar, and once more in the footer beside the project mark (decision 405).
        const line = lang === 'id' ? DISCLAIMER_ID : DISCLAIMER_EN;
        await expect(page.getByText(line, { exact: true }).filter({ visible: true })).toHaveCount(2);
        await expect(page.locator('footer').getByText(line, { exact: true }).filter({ visible: true })).toHaveCount(1);
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        const [footer, bar] = await Promise.all([page.locator('footer').boundingBox(), page.getByTestId('disclaimer').boundingBox()]);
        expect(footer!.y + footer!.height).toBeLessThanOrEqual(bar!.y + 1);
      });
    });
  }
}

for (const viewport of [...VIEWPORTS, { width: 1680, height: 1050 }]) {
  test(`404 page: the disclaimer bar sits at the bottom, below the footer ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/no-such-page');
    const bar = (await page.getByTestId('disclaimer').boundingBox())!;
    expect(Math.abs(bar.y + bar.height - viewport.height)).toBeLessThanOrEqual(1);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const footer = (await page.locator('footer').boundingBox())!;
    expect(Math.abs(footer.y + footer.height - (await page.getByTestId('disclaimer').boundingBox())!.y)).toBeLessThanOrEqual(1);
  });
}

// Decision 151: below 360 px the line may wrap (two lines at most) in the normal condensed cut; never cut, never overflowing.
for (const lang of ['id', 'en'] as const) {
  test(`disclaimer at 320 px may wrap but stays whole, ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await skipSplash(page);
    await setLang(page, lang);
    await page.goto('/');
    const bar = page.getByTestId('disclaimer');
    await expect(bar).toHaveCSS('white-space', 'normal');
    const box = (await bar.boundingBox())!;
    expect(Math.abs(box.y + box.height - 700)).toBeLessThanOrEqual(1);
    const line = bar.getByText(lang === 'id' ? DISCLAIMER_ID : DISCLAIMER_EN, { exact: true });
    await expect(line).toBeInViewport({ ratio: 1 });
    await expect(line).toHaveCSS('font-stretch', '75%');
    const fit = await line.evaluate((el) => ({
      lines: new Set([...el.getClientRects()].map((r) => Math.round(r.top))).size,
      clipped: el.getBoundingClientRect().right > el.parentElement!.getBoundingClientRect().right,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(fit.lines).toBeLessThanOrEqual(2);
    expect({ clipped: fit.clipped, overflow: fit.overflow }).toEqual({ clipped: false, overflow: 0 });
  });
}

for (const viewport of VIEWPORTS) {
  test(`splash shows the ID disclaimer only in ID ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await holdSplash(page);
    await page.setViewportSize(viewport);
    await page.goto('/');
    const splash = page.locator('.splash');
    await expect(splash).toBeVisible();
    await expect(splash.getByText(DISCLAIMER_ID, { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(splash.getByText(DISCLAIMER_EN, { exact: true })).toBeHidden();
  });

  test(`splash shows EN disclaimer only in EN ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await holdSplash(page);
    await page.setViewportSize(viewport);
    await setLang(page, 'en');
    await page.goto('/');
    const splash = page.locator('.splash');
    await expect(splash).toBeVisible();
    await expect(splash.getByText(DISCLAIMER_EN, { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(splash.getByText(DISCLAIMER_ID, { exact: true })).toBeHidden();
  });
}

test('header is 52 px with one project mark per theme', async ({ page }) => {
  await skipSplash(page);
  await page.goto('/');
  await expect(page.locator('.header')).toHaveCSS('height', '52px');
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme });
    const mark = page.locator('header img:visible');
    await expect(mark).toHaveCount(1);
    await expect(mark).toHaveClass(`logo-${theme}`);
    await expect(mark).toHaveAttribute('alt', 'MRT3D Sim');
    expect((await mark.boundingBox())!.height).toBeGreaterThanOrEqual(20);
  }
});

test('focus ring is 2 px in the focus colour with a 2 px offset', async ({ page }) => {
  await skipSplash(page);
  await page.goto('/');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const focused = page.locator('header :focus-visible');
  await expect(focused).toHaveCount(1);
  await expect(focused).toHaveCSS('outline-color', 'rgb(8, 106, 113)');
  await expect(focused).toHaveCSS('outline-width', '2px');
  await expect(focused).toHaveCSS('outline-offset', '2px');
});

test('meta description follows the language menu', async ({ page }) => {
  await skipSplash(page);
  await page.goto('/');
  const meta = page.locator('meta[name=description]');
  await expect(meta).toHaveAttribute('content', t('id', 'meta.description'));
  await pick(page, 'lang', 'English');
  await expect(meta).toHaveAttribute('content', t('en', 'meta.description'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(meta).toHaveAttribute('content', t('en', 'meta.description'));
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
