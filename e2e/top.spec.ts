import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { PAGES } from '../src/i18n/addresses';
import { t } from '../src/i18n/catalog';
import { HOME, openPanel, openTools, setPrefs } from './helpers';

const button = (page: Page, lang: 'id' | 'en' = 'id') => page.getByRole('link', { name: t(lang, 'top.back'), exact: true });

/** What the button does at each place from `from` to `to`, and which links or focused control it lies on there. */
const walk = (page: Page, from: number, to = from, step = 1) =>
  page.evaluate(
    async ([start, last, by]) => {
      const link = document.querySelector('.to-top')!;
      const places = [];
      for (let y = start!; y <= last!; y += by!) {
        scrollTo({ top: y, behavior: 'instant' });
        // The scroll event comes before the callbacks of a frame.
        await new Promise(requestAnimationFrame);
        const box = link.getBoundingClientRect();
        const under = (el: Element) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && box.left < r.right && box.right > r.left && box.top < r.bottom && box.bottom > r.top;
        };
        const covers = [...document.querySelectorAll('.call a, footer a, :focus:not(main, .to-top)')].filter(under).map((el) => el.textContent!.trim());
        places.push({ y, shown: link.checkVisibility({ visibilityProperty: true }), covers });
      }
      return places;
    },
    [from, to, step],
  );
const at = async (page: Page, y: number) => (await walk(page, y))[0]!;
const length = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight);

// 640 × 400 is a window of 1280 × 800 at 200 %; the widest one has room beside the footer.
const SIZES = [[1280, 800, ''], [1600, 900, ''], [390, 844, ''], [320, 640, ''], [320, 640, 'larger'], [640, 400, 'larger']] as const;

for (const [width, height, text] of SIZES) {
  const name = `${width}x${height}${text && ', largest text'}`;

  test(`from one screen of scrolling on, never on a link at the end of the page, and there at its end: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await setPrefs(page, `text=${text}`);
    await page.goto('/');
    const end = (await length(page)) - height;
    expect(await at(page, height - 1)).toMatchObject({ shown: false });
    expect(await at(page, height)).toMatchObject({ shown: true });
    const foot = (await page.locator('footer').boundingBox())!.height;
    const places = await walk(page, end - foot - height, end, 14);
    expect(places.filter((p) => p.shown && p.covers.length > 0)).toEqual([]);
    expect(places[0]).toMatchObject({ shown: true });
    // Beside the footer it stays, on it it goes.
    expect(places.some((p) => !p.shown)).toBe(width < 1600);
    expect(await at(page, end)).toMatchObject({ shown: true, covers: [] });
  });

  test(`by keyboard: never on what has the focus, the stop after the last link, and it leads to the first one: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await setPrefs(page, `text=${text}&motion=less`);
    await page.goto(HOME.en);
    const link = page.locator('.to-top');
    let shown = 0;
    for (let i = await page.locator('a, button, input, summary').count(); i > 0; i--) {
      await page.keyboard.press('Tab');
      if (await link.evaluate((el) => el === document.activeElement)) break;
      const place = await at(page, await page.evaluate(() => scrollY));
      if (!place.shown) continue;
      expect(place.covers).toEqual([]);
      shown++;
    }
    expect(shown).toBeGreaterThan(0);
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 1 });
    await expect(link.locator('.tip')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('link', { name: t('en', 'skip.main') })).toBeFocused();
    await expect(page.locator('.skip-link')).toBeInViewport({ ratio: 1 });
    await expect(link).toBeHidden();
    expect(await page.evaluate(() => [scrollY, location.hash])).toEqual([0, '']);
  });
}

test('the stop after the last link too when the way down begins in the footer and the browser scrolls no further than it has to', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  const links = page.locator('footer a');
  await links.nth((await links.count()) - 6).focus();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  await expect(page.locator('.to-top')).toBeFocused();
});

test('the other pages: at the end of each that is longer than two screens, never on a shorter one', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const longer = [];
  for (const address of [PAGES.about.en, PAGES.accessibility.id, PAGES.feedback.id, '/no-such-page']) {
    await page.goto(address);
    const all = await length(page);
    expect(await at(page, all - 1000), address).toMatchObject({ shown: all >= 2000, covers: [] });
    longer.push(all >= 2000);
  }
  expect([longer[0], longer.at(-1)]).toEqual([true, false]);
});

for (const lang of ['id', 'en'] as const) {
  test(`round, 44 px, above the bar however high that is, ${lang}`, async ({ page }) => {
    for (const [width, text] of [[1280, ''], [320, ''], [320, 'larger']] as const) {
      await page.setViewportSize({ width, height: 700 });
      await setPrefs(page, `text=${text}`);
      await page.goto(HOME[lang]);
      await at(page, 1500);
      const box = (await button(page, lang).boundingBox())!;
      const bar = (await page.getByTestId('disclaimer').boundingBox())!;
      expect([box.width, box.height]).toEqual([44, 44]);
      expect(bar.y - (box.y + box.height)).toBeCloseTo(12, 0);
      expect(width - (box.x + box.width)).toBeCloseTo(16, 0);
      expect(bar.y + bar.height).toBeCloseTo(700, 0);
      await expect(button(page, lang)).toHaveCSS('border-radius', '50%');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
}

test('it glides, but not with less motion, whoever asked for that; a mouse does not bring out the skip link', async ({ page }) => {
  /** Where the page is right after the press. */
  const press = async () => {
    await at(page, 2000);
    return button(page).evaluate((el: HTMLElement) => (el.click(), scrollY));
  };
  await page.goto('/');
  expect(await press()).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await setPrefs(page, 'motion=less');
  await page.reload();
  expect(await press()).toBe(0);
  await setPrefs(page, 'motion=');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  expect(await press()).toBe(0);

  await at(page, 2000);
  await button(page).click();
  await expect(page.locator('.skip-link')).toBeFocused();
  await expect(page.locator('.skip-link')).not.toBeInViewport();
});

test('it is not there without a script, on paper, nor over an open menu or the accessibility panel', async ({ page, browser }) => {
  for (const [width, open] of [[390, openTools], [1280, openPanel], [320, openPanel]] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await at(page, 2000);
    await expect(button(page)).toBeVisible();
    await open(page);
    await expect(page.locator('.to-top')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(button(page)).toBeVisible();
  }
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.to-top')).toBeHidden();

  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto('/');
  await plain.mouse.wheel(0, 3000);
  await expect(plain.locator('.to-top')).toBeHidden();
  await plain.close();
});

for (const cookie of ['theme=light', 'theme=dark', 'theme=light&contrast=more', 'theme=dark&contrast=more']) {
  test(`axe finds nothing on the button, and its edge stands out: ${cookie}`, async ({ page }) => {
    await setPrefs(page, `${cookie}&motion=less`);
    await page.goto('/');
    await at(page, 2000);
    await button(page).hover();
    await expect(button(page).locator('.tip')).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).include('.bottom').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
    await page.emulateMedia({ forcedColors: 'active' });
    expect(await button(page).evaluate((el) => { const s = getComputedStyle(el); return [s.borderTopStyle, s.borderTopWidth, s.borderTopColor !== s.backgroundColor]; })).toEqual(['solid', '1px', true]);
  });
}
