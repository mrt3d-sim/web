import { expect, type Page, test } from '@playwright/test';
import { app_links, footer, navbar } from '../src/content/content';
import { STATION } from '../src/data/station-facts';
import { messages, t, type MessageKey } from '../src/i18n/catalog';
import { LANGS } from '../src/i18n/lang';
import { DISCLAIMER_EN, DISCLAIMER_ID, HOME, pick, VIEWPORTS } from './helpers';

const DISCLAIMER = { id: DISCLAIMER_ID, en: DISCLAIMER_EN };
const texts = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent!.trim();
      if (text && !n.parentElement!.closest('script, style, noscript')) out.push(text);
    }
    return out;
  });

for (const lang of LANGS) {
  test(`${HOME[lang]} is the ${lang} page, whatever the browser prefers or was stored before`, async ({ browser }) => {
    const context = await browser.newContext({ locale: lang === 'id' ? 'en-GB' : 'id-ID' });
    const page = await context.newPage();
    await page.addInitScript((other) => localStorage.setItem('lang', other), lang === 'id' ? 'en' : 'id');
    await page.goto(HOME[lang]);
    expect(new URL(page.url()).pathname).toBe(HOME[lang]);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t(lang, 'hero.title'));
    await expect(page).toHaveTitle(t(lang, 'meta.title'));
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', t(lang, 'meta.description'));
    await context.close();
  });
}

test('the language menu opens the other page at the same section, and Back returns', async ({ page }) => {
  await page.goto('/#facts');
  await pick(page, 'lang', 'English');
  expect(new URL(page.url()).hash).toBe('#facts');
  await expect(page.locator('#facts h2')).toBeInViewport();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('en', 'hero.title'));
  await page.getByRole('button', { name: 'Language: English' }).click();
  await expect(page.getByRole('menuitemradio', { name: 'English' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('menuitemradio', { name: 'Bahasa Indonesia' })).toHaveAttribute('aria-checked', 'false');
  await page.goBack();
  await expect(page).toHaveURL(/\/#facts$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  // Also a place that was reached after the page had loaded.
  await page.locator('.jump a[href="#architecture"]').click();
  await pick(page, 'lang', 'English');
  await expect(page).toHaveURL(/\/en\/#architecture$/);
});

test('every text comes from the bundle or the catalogs: what both pages say is the same word in both languages', async ({ page }) => {
  await page.goto(HOME.id);
  const id = new Set(await texts(page));
  await page.goto(HOME.en);
  const both = [...new Set(await texts(page))].filter((text) => id.has(text));
  const pairs = [
    ...Object.entries(messages.id).map(([key, text]) => [text, t('en', key as MessageKey)]),
    ...[...navbar, ...app_links, ...footer.groups.flatMap((g) => g.links)].map((l) => [l.label.id, l.label.en]),
    ...footer.groups.map((g) => [g.title.id, g.title.en]),
    ...STATION.groups.flatMap((g) => [g.title, ...g.facts.flatMap((f) => [f.label, f.value])]).map((p) => [p.id, p.en]),
    ...STATION.sources.map((s) => [s.label.id, s.label.en]),
  ];
  // Figures, train numbers, the time zone and names.
  const free = /^([\d.,:′″\s*–-]+|TS-\d+|WIB|GitHub|LinkedIn|Threads|Instagram)$/;
  // The figures of a fact and the brackets of a name stand apart, so a part of a text counts too.
  const offenders = both.filter((text) => !free.test(text) && !pairs.some((pair) => pair.every((p) => p!.includes(text))));
  expect(offenders).toEqual([]);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const viewport of VIEWPORTS) {
    for (const lang of LANGS) {
      test(`${HOME[lang]} is complete and links to the other language ${viewport.width}x${viewport.height}`, async ({ page }) => {
        const [other, name] = lang === 'id' ? (['en', 'English'] as const) : (['id', 'Bahasa Indonesia'] as const);
        await page.setViewportSize(viewport);
        await page.goto(HOME[lang]);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(t(lang, 'hero.title'));
        for (const id of ['what', 'why', 'how', 'architecture', 'facts', 'links']) await expect(page.locator(`#${id}`), id).toBeVisible();
        await expect(page.getByTestId('disclaimer').getByText(DISCLAIMER[lang], { exact: true })).toBeInViewport({ ratio: 1 });
        // Nothing that only a script could use.
        await expect(page.locator('button:visible')).toHaveCount(0);
        const link = page.locator('header').getByText(name, { exact: true });
        await expect(link).toBeInViewport({ ratio: 1 });
        if (viewport.width < 600) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        await link.focus();
        await page.keyboard.press('Enter');
        await page.waitForURL((url) => url.pathname === HOME[other]);
        await expect(page.locator('html')).toHaveAttribute('lang', other);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(t(other, 'hero.title'));
      });
    }
  }
});
