import { expect, test } from '@playwright/test';
import { holdSplash } from './helpers';

test.use({ viewport: { width: 1280, height: 800 } });

test('ends 1.2 s after it starts, fetches nothing and shifts nothing', async ({ page }) => {
  const fetched: string[] = [];
  page.on('request', (r) => {
    if (/lottie|\.wasm/.test(r.url())) fetched.push(r.url());
  });
  await page.addInitScript(() => {
    const w = window as unknown as { __splash: { ends: number[]; shift: number } };
    w.__splash = { ends: [], shift: 0 };
    document.addEventListener('animationstart', (e) => {
      if (e.animationName !== 'splash-train') return;
      w.__splash.ends = document.querySelector('.splash')!.getAnimations({ subtree: true }).map((a) => Number(a.effect!.getComputedTiming().endTime));
    });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__splash.shift += (e as unknown as { value: number }).value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/');
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 3500 });
  // The timeline on the animations' own clock, so a busy machine cannot change the result.
  const { ends, shift } = await page.evaluate(() => (window as unknown as { __splash: { ends: number[]; shift: number } }).__splash);
  expect(ends).toHaveLength(4);
  expect(Math.max(...ends)).toBe(1200);
  expect(shift).toBeLessThan(0.01);
  await expect(page.locator('header')).toBeVisible();
  expect(fetched).toEqual([]);
});

test('the mark sits in a labelled region', async ({ page }) => {
  await holdSplash(page);
  await page.goto('/');
  const splash = page.locator('.splash');
  await expect(splash).toHaveAttribute('role', 'region');
  await expect(splash).toHaveAttribute('aria-label', 'Memuat');
  await expect(splash.locator('.mark')).toBeVisible();
  await expect(splash.locator('.mark path')).toHaveCount(3);
});

for (const [theme, stored, os, ground, ink, accent] of [
  ['light', 'light', 'dark', 'rgb(242, 244, 243)', 'rgb(22, 28, 27)', 'rgb(8, 106, 113)'],
  ['dark', 'dark', 'light', 'rgb(16, 21, 20)', 'rgb(229, 236, 233)', 'rgb(91, 196, 201)'],
  ['dark', 'system', 'dark', 'rgb(16, 21, 20)', 'rgb(229, 236, 233)', 'rgb(91, 196, 201)'],
] as const) {
  test(`splash uses the ${theme} ground and mark colours for ${stored} on a ${os} OS`, async ({ page }) => {
    await holdSplash(page);
    await page.emulateMedia({ colorScheme: os });
    await page.addInitScript((t) => localStorage.setItem('theme', t), stored);
    await page.goto('/');
    const colours = await page.evaluate(() =>
      [['.splash', 'backgroundColor'], ['.splash .train', 'fill'], ['.splash .word', 'fill'], ['.splash .line', 'fill']].map(
        ([sel, prop]) => getComputedStyle(document.querySelector(sel!)!)[prop as 'fill'],
      ),
    );
    expect(colours).toEqual([ground, ink, ink, accent]);
  });
}

test('Escape skips the splash', async ({ page }) => {
  await holdSplash(page);
  await page.goto('/');
  await expect(page.locator('.splash')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
});

test('a skip goes straight to the fade', async ({ page }) => {
  await holdSplash(page);
  await page.goto('/');
  const at = await page.evaluate(() => {
    const [exit] = document.querySelector('.splash')!.getAnimations();
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    return exit!.currentTime as number;
  });
  expect(at).toBe(60_000);
});

for (const width of [390, 320, 1280]) {
  test(`skip button stays above the disclaimer at ${width} px`, async ({ page }) => {
    await holdSplash(page);
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const gap = await page.evaluate(
      () => document.querySelector('.splash .bar')!.getBoundingClientRect().top - document.querySelector('.splash .skip')!.getBoundingClientRect().bottom,
    );
    expect(gap).toBeGreaterThanOrEqual(8);
  });
}

test('page behind the splash is inert until it ends', async ({ page }) => {
  await holdSplash(page);
  await page.goto('/');
  await expect(page.locator('.splash')).toBeVisible();
  for (const sel of ['main', 'header', 'footer']) await expect(page.locator(sel)).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
  for (const sel of ['main', 'header', 'footer']) await expect(page.locator(sel)).not.toHaveAttribute('inert');
});

test('Lewati button skips the splash', async ({ page }) => {
  await holdSplash(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Lewati' }).click();
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
});

test('Skip button is English in EN mode', async ({ page }) => {
  await holdSplash(page);
  await page.addInitScript(() => localStorage.setItem('lang', 'en'));
  await page.goto('/');
  await expect(page.locator('.splash')).toHaveAttribute('aria-label', 'Loading');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
});

test('not shown again in the same session', async ({ page }) => {
  await holdSplash(page);
  await page.goto('/');
  await page.keyboard.press('Escape');
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
  await page.reload();
  await expect(page.locator('header')).toBeVisible();
  await expect(page.locator('.splash')).toBeHidden();
});

test('ends in CSS alone when the script cannot drive it', async ({ page }) => {
  // The page script is inline, so it cannot fail to load; without animations to read it leaves the splash alone.
  await page.addInitScript(() => (Element.prototype.getAnimations = () => []));
  await page.goto('/');
  await expect(page.locator('.splash')).toBeHidden({ timeout: 3500 });
  await expect(page.locator('header')).toBeVisible();
  await expect(page.getByTestId('disclaimer')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bahasa: Bahasa Indonesia' })).toBeVisible();
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('no splash at all: the page is there at once', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.splash')).toBeHidden();
    await expect(page.locator('main')).not.toHaveAttribute('inert');
    await expect(page.getByTestId('disclaimer')).toBeInViewport({ ratio: 1 });
  });
});

test.describe('no javascript', () => {
  test.use({ javaScriptEnabled: false });

  test('splash is hidden', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.splash')).toBeHidden();
    await expect(page.locator('header')).toBeVisible();
  });
});
