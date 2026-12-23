import { expect, test } from '@playwright/test';
import { app_links, footer, navbar } from '../src/content/content';
import { pick } from './helpers';

// Decision 144: theme and language travel between the apps as `?theme=&lang=`.
test('parameters lead to the page of the language, the theme is stored, and both leave the address bar; others stay', async ({ page }) => {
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
    await expect(html).toHaveAttribute('lang', to.startsWith('/en/') ? 'en' : 'id');
    await expect(html).toHaveAttribute('data-theme', theme);
    expect(await page.evaluate(() => [localStorage.getItem('theme'), localStorage.getItem('lang')])).toEqual([theme, null]);
  }
});

test('the way to the other language shows nothing of the first page and leaves no step back to it', async ({ page }) => {
  await page.goto('/en/');
  await page.addInitScript(() => {
    if (!location.search.includes('lang=')) return;
    new MutationObserver(() => {
      if (document.body) sessionStorage.setItem('first', getComputedStyle(document.body).visibility);
    }).observe(document, { childList: true, subtree: true });
  });
  // Slow, so the first page is there while the other one is on its way.
  await page.route(/\/\?theme=dark$/, async (route) => {
    await new Promise((done) => setTimeout(done, 500));
    await route.continue();
  });
  await page.goto('/en/?theme=dark&lang=id').catch(() => undefined);
  await page.waitForURL((url) => url.pathname === '/');
  // Chromium does not even make a body for it; another browser may.
  expect([null, 'hidden']).toContain(await page.evaluate(() => sessionStorage.getItem('first')));
  await expect(page.locator('html')).toHaveCSS('visibility', 'visible');
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/$/);
});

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
  expect(new URL(page.url()).search).toBe('');
});

test('links to the other apps carry the current theme and language', async ({ page }) => {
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
  await pick(page, 'lang', 'English');
  await expect.poll(async () => [...new Set(await params())]).toEqual(['theme=dark&lang=en']);
  await expect(page.getByTestId('hero-viewer')).toHaveAttribute('href', /^http:\/\/localhost:5174\/\?theme=dark&lang=en$/);
});

test('the 404 page speaks both languages: it never leads away', async ({ page }) => {
  for (const path of ['/no-such-page?lang=en', '/en/no-such-page?lang=id']) {
    await page.goto(path);
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(path.replace(/\?.*/, ''));
  }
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
