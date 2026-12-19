import { expect, test } from '@playwright/test';
import { app_links, footer, navbar } from '../src/content/content';
import { pick, skipSplash } from './helpers';

// Decision 144: theme and language travel between the apps as `?theme=&lang=`.
test.beforeEach(async ({ page }) => {
  await skipSplash(page);
});

test('parameters apply before first paint, are stored and leave the address bar; others stay', async ({ page }) => {
  await page.goto('/?focus=esc-2&theme=dark&lang=en#facts');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveAttribute('lang', 'en');
  expect(new URL(page.url()).search).toBe('?focus=esc-2');
  expect(new URL(page.url()).hash).toBe('#facts');
  expect(await page.evaluate(() => [localStorage.getItem('theme'), localStorage.getItem('lang')])).toEqual(['dark', 'en']);
  await page.goto('/');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveAttribute('lang', 'en');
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
  await pick(page, 'lang', 'English');
  expect(new Set(await params())).toEqual(new Set(['theme=dark&lang=en']));
  await expect(page.getByTestId('hero-viewer')).toHaveAttribute('href', /^http:\/\/localhost:5174\/\?theme=dark&lang=en$/);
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
