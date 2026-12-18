import type { Locator } from '@playwright/test';
import { expect, test } from '@playwright/test';

const frame = (canvas: Locator) => canvas.screenshot().then((b) => b.toString('base64'));

test.use({ viewport: { width: 1280, height: 800 } });

test('plays via local wasm, animates, ends within 3.5 s of navigation', async ({ page, baseURL }) => {
  const wasm: number[] = [];
  page.on('response', (r) => {
    const u = new URL(r.url());
    if (u.origin === baseURL && u.pathname.endsWith('.wasm')) wasm.push(r.status());
  });
  await page.addInitScript(() => {
    let present = false;
    const seen = () => {
      if (document.querySelector('.splash')) {
        present = true;
        return;
      }
      if (!present) return;
      (window as unknown as { __gone?: number }).__gone ??= performance.now();
    };
    new MutationObserver(seen).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/');
  const splash = page.locator('.splash');
  await expect(splash).toBeVisible();
  await expect(splash).toHaveAttribute('role', 'region');
  await expect(splash).toHaveAttribute('aria-label', 'Memuat');
  const canvas = splash.locator('canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box!.width).toBeGreaterThan(0);
  const first = await frame(canvas);
  await expect.poll(() => frame(canvas), { timeout: 2000, intervals: [100] }).not.toBe(first);
  await expect(splash).toHaveCount(0, { timeout: 3500 });
  const gone = await page.evaluate(() => (window as unknown as { __gone?: number }).__gone);
  expect(gone).toBeGreaterThan(0);
  expect(gone).toBeLessThanOrEqual(3500);
  await expect(page.locator('header')).toBeVisible();
  expect(wasm.length).toBeGreaterThan(0);
  expect(wasm.every((s) => s === 200)).toBe(true);
});

for (const [theme, stored, os, ground] of [
  ['light', 'light', 'dark', 'rgb(242, 244, 243)'],
  ['dark', 'dark', 'light', 'rgb(16, 21, 20)'],
  ['dark', 'system', 'dark', 'rgb(16, 21, 20)'],
] as const) {
  test(`splash uses the ${theme} variant and ground for ${stored} on a ${os} OS`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: os });
    await page.addInitScript((t) => localStorage.setItem('theme', t), stored);
    const lottie = page.waitForRequest(/splash-\w+\.lottie$/);
    await page.goto('/');
    await expect(page.locator('.splash')).toHaveCSS('background-color', ground);
    expect((await lottie).url()).toMatch(new RegExp(`splash-${theme}\\.lottie$`));
  });
}

test('Escape skips the splash', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.splash')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
});

test('fades out over its transition time before it is removed', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __fade: { from?: number; to?: number } };
    w.__fade = {};
    new MutationObserver(() => {
      if (document.querySelector('.splash-out')) w.__fade.from ??= performance.now();
      else if (w.__fade.from) w.__fade.to ??= performance.now();
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
  await page.goto('/');
  await page.keyboard.press('Escape');
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
  const { from, to } = await page.evaluate(() => (window as unknown as { __fade: { from: number; to: number } }).__fade);
  expect(to - from).toBeGreaterThanOrEqual(190);
});

for (const width of [390, 320, 1280]) {
  test(`skip button stays above the disclaimer at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const gap = await page.evaluate(
      () => document.querySelector('.splash .bar')!.getBoundingClientRect().top - document.querySelector('.splash .skip')!.getBoundingClientRect().bottom,
    );
    expect(gap).toBeGreaterThanOrEqual(8);
  });
}

test('page behind the splash is inert until it ends', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.splash')).toBeVisible();
  for (const sel of ['main', 'header', 'footer']) await expect(page.locator(sel)).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
  for (const sel of ['main', 'header', 'footer']) await expect(page.locator(sel)).not.toHaveAttribute('inert');
});

test('Lewati button skips the splash', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Lewati' }).click();
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
});

test('Skip button is English in EN mode', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'en'));
  await page.goto('/');
  await expect(page.locator('.splash')).toHaveAttribute('aria-label', 'Loading');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
});

test('not shown again in the same session', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Escape');
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
  await page.reload();
  await expect(page.locator('header')).toBeVisible();
  await expect(page.locator('.splash')).toBeHidden();
});

test('missing lottie file still dismisses within 3.5 s', async ({ page }) => {
  await page.route('**/splash-*.lottie', (r) => r.fulfill({ status: 404 }));
  await page.goto('/');
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 3500 });
});

test('splash script failing to load still dismisses within 3.5 s', async ({ page }) => {
  await page.route('**/_astro/*.js', (r) => r.abort());
  await page.goto('/');
  await expect(page.locator('.splash')).toBeHidden({ timeout: 3500 });
  await expect(page.locator('header')).toBeVisible();
  await expect(page.getByTestId('disclaimer')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bahasa: Bahasa Indonesia' })).toBeVisible();
});

test('stalled lottie request still dismisses within 3.5 s', async ({ page }) => {
  await page.route('**/splash-*.lottie', () => new Promise(() => {}));
  await page.goto('/');
  await expect(page.locator('.splash')).toBeHidden({ timeout: 3500 });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('static frame, then dismisses', async ({ page }) => {
    await page.goto('/');
    const splash = page.locator('.splash');
    const canvas = splash.locator('canvas');
    await expect(canvas).toBeVisible();
    // The static frame is set when the player has loaded, which takes longer on a busy machine.
    await expect(splash).toHaveAttribute('data-ready', '');
    await page.waitForTimeout(300);
    const first = await frame(canvas);
    let same = true;
    const until = Date.now() + 700;
    // A late load leaves less of the 1.5 s cap: sample until the splash starts to leave (`splash-out`, no fade here).
    const staying = () => splash.evaluate((el) => !el.classList.contains('splash-out')).catch(() => false);
    while (Date.now() < until && (await staying())) {
      const next = await frame(canvas).catch(() => first);
      if (next !== first && (await staying())) same = false;
    }
    expect(same).toBe(true);
    await expect(splash).toHaveCount(0, { timeout: 3000 });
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
