import { expect, type Page, test } from '@playwright/test';
import { app_links, footer, navbar } from '../src/content/content';
import { STACK } from '../src/data/stack';
import { STATION } from '../src/data/station-facts';
import { messages, t, type MessageKey } from '../src/i18n/catalog';
import { LANGS } from '../src/i18n/lang';
import { WORDS } from '../src/scripts/a11y.js';
import { DISCLAIMER_EN, DISCLAIMER_ID, HOME, pick, prefs, setPrefs, VIEWPORTS } from './helpers';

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
  test(`${HOME[lang]} is the ${lang} page without a cookie, whatever the browser prefers or an own copy says`, async ({ browser }) => {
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

/** Where the page stands, and that it is not on its way to another one. */
const at = (page: Page) => page.evaluate(() => [location.pathname + location.search + location.hash, document.documentElement.lang, getComputedStyle(document.documentElement).visibility]);

// Decision 581: the choice of English in any app counts at `/`, for who comes from outside the site.
test('/ leads to /en/ when the cookie says English and the page is opened from outside, with its section', async ({ page }) => {
  await setPrefs(page, 'lang=en');
  for (const referer of [undefined, 'http://localhost:5173/', 'https://elsewhere.example.test/']) {
    await page.goto('/?focus=esc-2#facts', { referer });
    await page.waitForURL((url) => url.pathname === '/en/');
    expect(await at(page), referer).toEqual(['/en/?focus=esc-2#facts', 'en', 'visible']);
  }
  // A parameter wins over the cookie.
  await page.goto('/?lang=id');
  expect(await at(page)).toEqual(['/', 'id', 'visible']);
  // Chosen in another app while the page is open.
  await setPrefs(page, 'lang=en');
  await page.reload();
  await page.waitForURL((url) => url.pathname === '/en/');
});

// The report link of the 3D view brings what the form is filled in with. It stays in the address while the form is closed.
const service = '**/api/v1/feedback**';
const report = 'kind=looks_wrong&app=viewer&floor=concourse&camera=12.5%2C3.2%2C-40%2C12.5%2C1.4%2C-52&sim_time=1766363700&version=a5b3975';

test('the other pages follow the same rule: an Indonesian one opened from outside leads to its English one, with everything but the language', async ({ page }) => {
  await page.route(service, (route) => route.abort());
  await page.goto(`/masukan/?${report}`);
  expect(await at(page)).toEqual([`/masukan/?${report}`, 'id', 'visible']);
  await page.goto(`/masukan/?${report}&theme=dark&lang=en#main`);
  await page.waitForURL((url) => url.pathname === '/en/feedback/' && !url.searchParams.has('theme'));
  expect(await at(page)).toEqual([`/en/feedback/?${report}#main`, 'en', 'visible']);
  expect(await prefs(page)).toEqual({ theme: 'dark', lang: 'en' });
  await page.goto('about:blank');
  await page.goto(`/masukan/?${report}`, { referer: 'http://localhost:5174/' });
  await page.waitForURL((url) => url.pathname === '/en/feedback/');
  expect(await at(page)).toEqual([`/en/feedback/?${report}`, 'en', 'visible']);
  await setPrefs(page, 'lang=id');
  await page.goto('/en/feedback/');
  expect(await at(page)).toEqual(['/en/feedback/', 'en', 'visible']);
  await page.goto('/en/feedback/?lang=id');
  await page.waitForURL((url) => url.pathname === '/masukan/');
  expect(await at(page)).toEqual(['/masukan/', 'id', 'visible']);
});

test('the language menu of another page opens that page in the other language, and its header leads home', async ({ page }) => {
  await page.route(service, (route) => route.abort());
  await page.goto(`/masukan/?${report}`);
  await pick(page, 'lang', 'English');
  expect(await at(page)).toEqual([`/en/feedback/?${report}`, 'en', 'visible']);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('en', 'feedback.title'));
  await pick(page, 'lang', 'Bahasa Indonesia');
  expect(await at(page)).toEqual([`/masukan/?${report}`, 'id', 'visible']);
  await page.locator('.brand').click();
  await page.waitForURL((url) => url.pathname === '/');
});

test('/en/ stays, whatever the cookie says', async ({ page }) => {
  await setPrefs(page, 'lang=id');
  await page.goto('/en/#facts');
  expect(await at(page)).toEqual(['/en/#facts', 'en', 'visible']);
});

test('nobody who chose English is held on /en/: its menu, Back and a link inside the site open /', async ({ page }) => {
  await page.goto('/');
  await pick(page, 'lang', 'English');
  expect(await prefs(page)).toEqual({ lang: 'en' });
  await page.goBack();
  expect(await at(page)).toEqual(['/', 'id', 'visible']);
  await page.goto('/no-such-page');
  await page.locator('main').getByRole('link', { name: t('id', 'notFound.home') }).click();
  await page.waitForURL((url) => url.pathname === '/');
  expect(await at(page)).toEqual(['/', 'id', 'visible']);
  await page.goto('/en/');
  await pick(page, 'lang', 'Bahasa Indonesia');
  expect(await at(page)).toEqual(['/', 'id', 'visible']);
  expect(await prefs(page)).toEqual({ lang: 'id' });
  await page.goto('/');
  expect(await at(page)).toEqual(['/', 'id', 'visible']);
});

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
    ...Object.entries(WORDS.id).map(([key, text]) => [text, WORDS.en[key]]),
    ...[...navbar, ...app_links, ...footer.groups.flatMap((g) => g.links)].map((l) => [l.label.id, l.label.en]),
    ...footer.groups.map((g) => [g.title.id, g.title.en]),
    ...STATION.groups.flatMap((g) => [g.title, ...g.facts.flatMap((f) => [f.label, f.value])]).map((p) => [p.id, p.en]),
    ...STATION.sources.map((s) => [s.label.id, s.label.en]),
    ...STACK.map((s) => [s.name, s.name]),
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
