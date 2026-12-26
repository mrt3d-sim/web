import { expect, type Page, test } from '@playwright/test';
import { app_links, footer, navbar } from '../src/content/content';
import { WORDS } from '../src/scripts/a11y.js';
import { openPanel, openTools, panel, pick, prefs, setPrefs } from './helpers';

// Decisions 144, 580: theme and language travel between the apps as `?theme=&lang=` and stand in one cookie.
test('parameters win once: they lead to the page of the language, go into the cookie and leave the address bar; others stay', async ({ page }) => {
  const html = page.locator('html');
  for (const [from, theme, to] of [
    ['/?focus=esc-2&theme=dark&lang=en#facts', 'dark', '/en/?focus=esc-2#facts'],
    ['/en/?theme=light&lang=id&focus=esc-2#facts', 'light', '/?focus=esc-2#facts'],
    ['/?theme=dark&lang=id#facts', 'dark', '/#facts'],
    ['/en/?theme=light&lang=en', 'light', '/en/'],
    ['/?lang=en', 'light', '/en/'],
  ] as const) {
    await page.goto(from);
    await page.waitForURL((url) => url.pathname + url.search + url.hash === to);
    const lang = to.startsWith('/en/') ? 'en' : 'id';
    await expect(html).toHaveAttribute('lang', lang);
    await expect(html).toHaveAttribute('data-theme', theme);
    expect(await prefs(page)).toEqual({ theme, lang });
    expect(await page.evaluate(() => [localStorage.getItem('theme'), localStorage.getItem('lang')])).toEqual([theme, null]);
  }
});

for (const [by, cookie, from, to] of [
  ['a parameter', '', '/en/?theme=dark&lang=id', '/'],
  ['the cookie', 'lang=en', '/?theme=dark', '/en/'],
] as const) {
  test(`the way to the other language by ${by} shows nothing of the first page and leaves no step back to it`, async ({ page }) => {
    await page.goto('/en/');
    if (cookie) await setPrefs(page, cookie);
    await page.addInitScript((first) => {
      if (location.pathname + location.search !== first) return;
      new MutationObserver(() => {
        if (document.body) sessionStorage.setItem('first', getComputedStyle(document.body).visibility);
        // WebKit shows an empty window in this colour until the other page is there.
        sessionStorage.setItem('ground', document.documentElement.style.colorScheme);
      }).observe(document, { attributes: true, childList: true, subtree: true });
    }, from);
    // Slow, so the first page is there while the other one is on its way.
    await page.route((url) => url.pathname + url.search === `${to}?theme=dark`, async (route) => {
      await new Promise((done) => setTimeout(done, 500));
      await route.continue();
    });
    await page.goto(from).catch(() => undefined);
    await page.waitForURL((url) => url.pathname + url.search === to);
    // Chromium does not even make a body for it; another browser may.
    expect([null, 'hidden']).toContain(await page.evaluate(() => sessionStorage.getItem('first')));
    expect(await page.evaluate(() => sessionStorage.getItem('ground'))).toBe('dark');
    await expect(page.locator('html')).toHaveCSS('visibility', 'visible');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.goBack();
    await expect(page).toHaveURL(/\/en\/$/);
  });
}

test('system from a parameter replaces a stored theme', async ({ page }) => {
  await page.addInitScript(() => {
    if (!location.search) localStorage.setItem('theme', 'light');
  });
  await page.goto('/?theme=system');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('system');
  expect(new URL(page.url()).search).toBe('');
});

test('unknown values are ignored and still stripped', async ({ page }) => {
  await page.goto('/?theme=pink&lang=fr');
  const html = page.locator('html');
  await expect(html).not.toHaveAttribute('data-theme');
  await expect(html).toHaveAttribute('lang', 'id');
  expect(await page.evaluate(() => [localStorage.getItem('theme'), localStorage.getItem('lang')])).toEqual([null, null]);
  expect(await prefs(page)).toBeNull();
  expect(new URL(page.url()).search).toBe('');
});

test('the cookie of all apps counts before the own copy, and nonsense in either is skipped', async ({ page }) => {
  await page.goto('/');
  for (const [cookie, own, theme, kept] of [
    ['theme=dark&lang=id', 'light', 'dark', 'dark'],
    ['theme=system', 'light', null, 'system'],
    ['lang=id', 'light', 'light', 'light'],
    ['theme=pink&lang=fr', 'dark', 'dark', 'dark'],
    // Only the viewer follows the simulated day.
    ['theme=sim', 'light', 'light', 'light'],
    ['%E0%A4%A=&&=', 'pink', null, 'pink'],
  ] as const) {
    await setPrefs(page, cookie);
    await page.evaluate((t) => localStorage.setItem('theme', t), own);
    await page.goto('/');
    expect(await page.evaluate(() => [location.pathname, document.documentElement.getAttribute('data-theme'), localStorage.getItem('theme')]), cookie).toEqual(['/', theme, kept]);
  }
});

test('a page that is only shown writes no cookie, not even for a theme of its own from before', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
  for (const path of ['/', '/en/', '/masukan/', '/no-such-page']) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.context().cookies(), path).toEqual([]);
  }
});

// The preview has neither a domain nor https, so its page is also shown as the one of a site with both.
for (const [site, domain, secure] of [
  ['', 'localhost', false],
  ['https://landing.example.test', '.landing.example.test', true],
] as const) {
  test(`the cookie holds for ${domain} and for a year${secure ? ', and only over https' : ''}`, async ({ page, request }) => {
    await page.route('https://landing.example.test/**', async (route) =>
      route.request().isNavigationRequest() ? route.fulfill({ response: await request.get('/') }) : route.abort(),
    );
    await page.goto(`${site}/?lang=id&theme=dark`);
    const cookies = await page.context().cookies();
    expect(cookies).toEqual([
      expect.objectContaining({ name: 'mrt3d_prefs', value: 'theme=dark&lang=id', domain, path: '/', sameSite: 'Lax', secure, httpOnly: false }),
    ]);
    expect(cookies[0]!.expires - Date.now() / 1000).toBeCloseTo(365 * 24 * 60 * 60, -2);
  });
}

test('a choice in a menu goes into the cookie, and links to the other apps carry the current theme and language', async ({ page }) => {
  await page.goto('/');
  const links = page.locator('a[data-app-link]');
  const listed = [...navbar, ...app_links, ...footer.groups.filter((g) => g.visible).flatMap((g) => g.links)].filter((l) => l.visible && 'app' in l.target);
  // And two in the hero, three in the story.
  await expect(links).toHaveCount(listed.length + 5);
  const params = () =>
    links.evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).searchParams.toString()));
  expect(new Set(await params())).toEqual(new Set(['theme=system&lang=id']));
  await pick(page, 'theme', 'Gelap');
  expect(new Set(await params())).toEqual(new Set(['theme=dark&lang=id']));
  // What was chosen, and nothing that was only shown.
  expect(await prefs(page)).toEqual({ theme: 'dark' });
  await pick(page, 'lang', 'English');
  await expect.poll(async () => [...new Set(await params())]).toEqual(['theme=dark&lang=en']);
  expect(await prefs(page)).toEqual({ theme: 'dark', lang: 'en' });
  await expect(page.getByTestId('hero-viewer')).toHaveAttribute('href', /^http:\/\/localhost:5174\/\?theme=dark&lang=en$/);
});

/** What the links to the other apps carry; the same for all, so one entry. */
const carried = (page: Page) =>
  page.locator('a[data-app-link]').evaluateAll((as) => [...new Set(as.map((a) => new URL((a as HTMLAnchorElement).href).searchParams.toString()))]);

test('a page that shows another language than the last choice does not undo it: its links carry the choice', async ({ page }) => {
  for (const [path, shown, chosen] of [
    ['/', 'id', 'en'],
    ['/en/', 'en', 'id'],
  ] as const) {
    await page.goto(path);
    await page.goto('/no-such-page');
    // In another app, before Back.
    await setPrefs(page, `lang=${chosen}`);
    await page.goBack();
    await expect(page.locator('html')).toHaveAttribute('lang', shown);
    expect(await carried(page), `Back to ${path}`).toEqual([`theme=system&lang=${chosen}`]);
  }
  // Opened by its address, `/en/` is a choice of its own, until somebody chooses in another tab.
  await page.goto('/en/');
  const focus = () => page.evaluate(() => dispatchEvent(new Event('focus')));
  await focus();
  expect(await carried(page)).toEqual(['theme=system&lang=en']);
  await setPrefs(page, 'theme=dark&lang=id');
  await focus();
  expect(await carried(page)).toEqual(['theme=dark&lang=id']);
  await setPrefs(page, 'lang=en');
  await page.goto('/no-such-page');
  await page.locator('.brand').click();
  await page.waitForURL((url) => url.pathname === '/');
  expect(await carried(page), 'a link inside the site').toEqual(['theme=dark&lang=en']);
});

test('the 404 page speaks both languages: it never leads away, and its links carry the language of the visitor', async ({ page }) => {
  for (const [path, lang] of [
    ['/no-such-page', 'id'],
    ['/no-such-page?lang=en', 'en'],
    ['/no-such-page', 'en'],
    ['/en/no-such-page?lang=id', 'id'],
  ] as const) {
    await page.goto(path);
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(path.replace(/\?.*/, ''));
    expect(await carried(page), path).toEqual([`theme=system&lang=${lang}`]);
  }
  // Chosen in another app, then Back.
  await setPrefs(page, 'lang=en');
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  expect(await carried(page)).toEqual(['theme=system&lang=en']);
  // The language that its menu shows as chosen.
  await openTools(page);
  await page.locator('.lang-button').click();
  await page.getByRole('menuitemradio', { name: 'Bahasa Indonesia' }).click();
  expect(await carried(page)).toEqual(['theme=system&lang=id']);
});

test('a browser that keeps nothing keeps what was chosen on this page when its tab comes back to the front', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'cookie', { get: () => '', set: () => {} });
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  await pick(page, 'theme', 'Gelap');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await openPanel(page);
  const speed = panel(page).getByRole('radio', { name: WORDS.id.rate_150 });
  await speed.check();
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await expect(speed).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await carried(page)).toEqual(['theme=dark&lang=id']);
});

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`a theme choice ${motion === 'reduce' ? 'switches at once under reduced motion' : 'cross-fades'}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.addInitScript(() => {
      const w = window as unknown as { __fades: number };
      w.__fades = 0;
      const start = document.startViewTransition?.bind(document);
      if (start) {
        document.startViewTransition = ((cb: () => void) => {
          w.__fades += 1;
          return start(cb);
        }) as typeof document.startViewTransition;
      }
    });
    await page.goto('/');
    expect(await page.evaluate(() => (window as unknown as { __fades: number }).__fades)).toBe(0);
    await pick(page, 'theme', 'Gelap');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => (window as unknown as { __fades: number }).__fades)).toBe(motion === 'reduce' ? 0 : 1);
  });
}
