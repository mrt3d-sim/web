import { expect, test } from '@playwright/test';
import { SOURCE } from '../src/config/links';
import { navbar } from '../src/content/content';
import { t } from '../src/i18n/catalog';
import { WORDS } from '../src/scripts/a11y.js';
import { HOME, openTools, pick, prefs, setPrefs } from './helpers';

const LIGHT = 'rgb(255, 255, 255)';
const DARK = 'rgb(16, 21, 20)';

test('language menu: flag only on the trigger, named and tooltipped; flag and endonym on every item', async ({ page }) => {
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Bahasa: Bahasa Indonesia' });
  await expect(button.locator('svg.flag:visible')).toHaveCount(1);
  await expect(button).not.toHaveAttribute('title');
  // Decision 143: the desktop trigger is the flag alone, no visible text.
  expect((await button.boundingBox())!.width).toBeLessThanOrEqual(44);
  await button.click();
  const items = page.getByRole('menu', { name: 'Bahasa' }).getByRole('menuitemradio');
  await expect(items).toHaveText(['Bahasa Indonesia', 'English']);
  for (const [i, lang] of (['id', 'en'] as const).entries()) {
    await expect(items.nth(i)).toHaveAttribute('lang', lang);
    await expect(items.nth(i)).toHaveJSProperty('pathname', HOME[lang]);
    await expect(items.nth(i)).toHaveAttribute('aria-checked', String(lang === 'id'));
    await expect(items.nth(i).locator('svg.flag')).toHaveCount(1);
  }
});

// Decisions 156, 788: language, theme, accessibility; language a 36 px framed square with a 20 × 14 flag, the others ghosts; app-drawn tooltips.
test('header controls: order, style and app-drawn tooltips', async ({ page }) => {
  await page.goto('/');
  const lang = page.locator('.lang-button');
  const theme = page.locator('.theme-button');
  const a11y = page.locator('.a11y-button');
  const [l, th, a] = [(await lang.boundingBox())!, (await theme.boundingBox())!, (await a11y.boundingBox())!];
  expect(l.x + l.width).toBeLessThanOrEqual(th.x);
  expect(th.x + th.width).toBeLessThanOrEqual(a.x);
  expect([l.width, l.height, th.width, th.height, a.width, a.height]).toEqual([36, 36, 36, 36, 36, 36]);
  const flag = (await lang.locator('svg.flag:visible').boundingBox())!;
  expect([flag.width, flag.height]).toEqual([20, 14]);
  const style = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.cssText = 'border: 1px solid var(--grid); background: var(--surface)';
    document.body.append(probe);
    const want = getComputedStyle(probe);
    const [lang, theme, a11y] = ['.lang-button', '.theme-button', '.a11y-button'].map((s) => getComputedStyle(document.querySelector(s)!));
    return {
      lang: [lang!.borderTopWidth, lang!.borderTopColor === want.borderTopColor, lang!.backgroundColor === want.backgroundColor],
      ghosts: [theme, a11y].flatMap((button) => [button!.borderTopColor, button!.backgroundColor]),
    };
  });
  expect(style).toEqual({ lang: ['1px', true, true], ghosts: Array(4).fill('rgba(0, 0, 0, 0)') });
  for (const button of [lang, theme, a11y]) await expect(button).not.toHaveAttribute('title');
  await expect(lang.locator('.tip')).toBeHidden();
  await lang.focus();
  await expect(lang.locator('.tip')).toBeVisible();
  await expect(lang.locator('.tip')).toHaveText('Bahasa: Bahasa Indonesia', { useInnerText: true });
  await theme.hover();
  await expect(theme.locator('.tip')).toBeVisible();
  await expect(theme.locator('.tip')).toHaveText('Tema: Ikuti sistem', { useInnerText: true });
  await theme.click();
  await expect(theme.locator('.tip')).toBeHidden();
  await a11y.hover();
  await expect(a11y.locator('.tip')).toHaveText(WORDS.id.title!, { useInnerText: true });
});

test('header controls are 44 px below 600 px, without tooltips in the panel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await openTools(page);
  for (const sel of ['.lang-button', '.theme-button']) {
    const button = page.locator(sel);
    expect((await button.boundingBox())!.height).toBe(44);
    await button.hover();
    await expect(button.locator('.tip')).toBeHidden();
  }
});

for (const width of [1440, 1080, 390, 360, 320]) {
  test(`the source code is one press away in the header at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await page.goto('/');
    const link = page.locator('header').getByRole('link', { name: t('id', 'footer.profile.github_org') });
    await expect(link).toBeInViewport({ ratio: 1 });
    await expect(link).toHaveAttribute('href', SOURCE);
    // Its word gives way to the accessibility button on a narrow phone.
    await expect(link.getByText('GitHub')).toBeVisible({ visible: width >= 380 });
    await pick(page, 'lang', 'English');
    await expect(link).toHaveCount(0);
    await expect(page.locator('header').getByRole('link', { name: t('en', 'footer.profile.github_org') })).toBeVisible();
  });
}

test('keyboard: ↓ opens on the checked item, arrows wrap, Home/End jump, Enter selects', async ({ page }) => {
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Tema: Ikuti sistem' });
  await button.focus();
  await page.keyboard.press('ArrowDown');
  const item = (name: string) => page.getByRole('menuitemradio', { name });
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(item('Ikuti sistem')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(item('Terang')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(item('Ikuti sistem')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(item('Terang')).toBeFocused();
  await page.keyboard.press('End');
  await expect(item('Ikuti sistem')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  const after = page.getByRole('button', { name: 'Tema: Gelap' });
  await expect(after).toBeFocused();
  await expect(after).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('Space opens and selects; Escape closes without a change; Tab and an outside press close', async ({ page }) => {
  await page.goto('/');
  const button = page.locator('.lang-button');
  await button.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');

  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(button).toHaveAttribute('aria-expanded', 'false');

  await button.click();
  await page.locator('h1').click();
  await expect(button).toHaveAttribute('aria-expanded', 'false');

  // The language of this page: a choice like any other, but nothing opens.
  expect(await prefs(page)).toBeNull();
  await button.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(await prefs(page)).toEqual({ lang: 'id' });

  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await page.waitForURL((url) => url.pathname === HOME.en);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const english = page.getByRole('button', { name: 'Language: English' });
  await english.focus();
  await expect(english.locator('.tip')).toHaveText('Language: English', { useInnerText: true });
});

test('theme: light, dark and system apply, persist and follow the OS', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const body = page.locator('body');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  await expect(body).toHaveCSS('background-color', DARK);
  await pick(page, 'theme', 'Terang');
  await expect(body).toHaveCSS('background-color', LIGHT);
  await page.reload();
  await expect(body).toHaveCSS('background-color', LIGHT);
  await expect(page.getByRole('button', { name: 'Tema: Terang' })).toBeVisible();
  await pick(page, 'theme', 'Ikuti sistem');
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('system');
  await expect(body).toHaveCSS('background-color', DARK);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(body).toHaveCSS('background-color', LIGHT);
});

test('a page that comes to the front again, or back, takes what was chosen elsewhere since: the theme in place, the language for its links', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => ((window as unknown as { __same: boolean }).__same = true));
  for (const [event, cookie, own, theme, lang] of [
    ['focus', 'theme=dark&lang=en', 'light', 'dark', 'en'],
    ['pageshow', 'theme=system&lang=en', 'light', 'system', 'en'],
    // A browser that keeps no cookie has the own copy.
    ['pageshow', '', 'dark', 'dark', 'id'],
  ] as const) {
    if (cookie) await setPrefs(page, cookie);
    else await page.context().clearCookies();
    await page.evaluate((t) => localStorage.setItem('theme', t), own);
    // Playwright turns the back/forward cache off and gives every tab the focus, so both events are made here.
    await page.evaluate((type) => dispatchEvent(new PageTransitionEvent(type, { persisted: true })), event);
    expect(await page.evaluate(() => ['__same' in window, location.pathname, document.documentElement.dataset['theme'] ?? 'system'])).toEqual([true, '/', theme]);
    await expect(page.getByTestId('hero-viewer')).toHaveAttribute('href', `http://localhost:5174/?theme=${theme}&lang=${lang}`);
    await page.locator('.theme-button').click();
    await expect(page.locator('[data-menu=theme] [aria-checked=true]')).toHaveAttribute('data-value', theme);
    await page.keyboard.press('Escape');
  }
});

for (const [theme, os, ground, cookie] of [
  ['dark', 'light', DARK, ''],
  ['light', 'dark', LIGHT, ''],
  ['dark', 'light', DARK, 'theme=dark'],
  ['light', 'dark', LIGHT, 'theme=light'],
] as const) {
  test(`no flash: the ${theme} theme of ${cookie ? 'the cookie, not the own copy,' : 'the own copy'} is set before the body exists`, async ({ page }) => {
    if (cookie) await setPrefs(page, cookie);
    await page.emulateMedia({ colorScheme: os });
    await page.addInitScript((t) => {
      localStorage.setItem('theme', t);
      new MutationObserver((_, observer) => {
        if (!document.body) return;
        (window as unknown as { __first: unknown }).__first = document.documentElement.dataset['theme'];
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
    }, cookie ? os : theme);
    // Without the bundles only the inline head script can have set them.
    await page.route('**/_astro/*.js', (r) => r.abort());
    await page.goto('/');
    expect(await page.evaluate(() => (window as unknown as { __first: unknown }).__first)).toBe(theme);
    await expect(page.locator('body')).toHaveCSS('background-color', ground);
  });
}

for (const width of [390, 320]) {
  test(`at ${width} px the accessibility button stands in the header itself, before the menu button: 44 px, beside its neighbours, in both languages`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    for (const lang of ['id', 'en'] as const) {
      for (const choices of ['', 'text=larger&read=easy']) {
        await setPrefs(page, choices);
        await page.goto(HOME[lang]);
        const row = [page.locator('.brand'), page.locator('.github'), page.getByRole('button', { name: WORDS[lang].title }), page.locator('.header-toggle')];
        let end = 0;
        for (const one of row) {
          await expect(one).toBeInViewport({ ratio: 1 });
          const box = (await one.boundingBox())!;
          expect(box.x, `${lang} ${choices}`).toBeGreaterThanOrEqual(end);
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
          end = box.x + box.width;
        }
      }
    }
  });
}

for (const width of [390, 1079]) test.describe(`menu button at ${width} px`, () => {
  test.use({ viewport: { width, height: 844 } });

  test('panel holds app links, language and theme; Escape closes the inner menu first', async ({ page }) => {
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Menu' });
    const tools = page.locator('.header-tools');
    await expect(tools).toBeHidden();
    await openTools(page);
    // The panel stands before its button in the page, as on a desktop.
    await expect(tools.getByRole('link').first()).toBeFocused();
    await expect(page.locator('.theme-button')).toHaveText('Tema: Ikuti sistem', { useInnerText: true });
    await expect(page.locator('.theme-button .control-label')).toHaveCSS('clip-path', 'none');
    await expect(page.locator('.lang-button')).toHaveText('Bahasa: Bahasa Indonesia', { useInnerText: true });
    await expect(tools.getByRole('navigation').getByRole('link')).toHaveCount(navbar.filter((l) => l.visible).length);
    await page.locator('.theme-button').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.theme-button')).toHaveAttribute('aria-expanded', 'false');
    await expect(tools).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tools).toBeHidden();
    await expect(toggle).toBeFocused();
    await toggle.click();
    await page.locator('.theme-button').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('.a11y-button')).toBeFocused();
    await expect(tools).toBeHidden();
  });

  test('language and theme can be changed from the panel', async ({ page }) => {
    await page.goto('/');
    await pick(page, 'lang', 'English');
    await pick(page, 'theme', 'Dark');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('en', 'hero.title'), { useInnerText: true });
    await expect(page.locator('body')).toHaveCSS('background-color', DARK);
  });
});
