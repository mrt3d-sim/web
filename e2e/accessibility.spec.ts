import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { t } from '../src/i18n/catalog';
import type { Lang } from '../src/i18n/lang';
import { DISCLAIMER_EN, DISCLAIMER_ID, HOME, openTools, pick, prefs, setPrefs } from './helpers';

const panel = (page: Page, lang: Lang = 'id') => page.getByRole('group', { name: t(lang, 'a11y.title') });
async function openPanel(page: Page): Promise<void> {
  await openTools(page);
  await page.locator('.a11y-button').click();
}
const focusTab = (page: Page) => page.evaluate(() => dispatchEvent(new Event('focus')));
const ALL = { text: 'larger', contrast: 'more', motion: 'less', links: 'underline', focus: 'strong', view: 'text' };
/** What counts on the page: the attributes that a11y.css reads. */
const shown = (page: Page) => page.evaluate((keys) => Object.fromEntries(Object.entries(document.documentElement.dataset).filter(([key]) => keys.includes(key))), Object.keys(ALL));

for (const lang of ['id', 'en'] as const) {
  test(`by keyboard: the button opens a named group with a heading, Escape closes it and gives the focus back, ${lang}`, async ({ page }) => {
    await page.goto(HOME[lang]);
    const button = page.getByRole('button', { name: t(lang, 'a11y.title') });
    await button.focus();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(panel(page, lang)).toBeHidden();
    await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(panel(page, lang).getByRole('heading', { name: t(lang, 'a11y.title') })).toBeVisible();

    await page.keyboard.press('Tab');
    const size = (key: 'normal' | 'large') => panel(page, lang).getByRole('group', { name: t(lang, 'a11y.text') }).getByRole('radio', { name: t(lang, `a11y.text.${key}`), exact: true });
    await expect(size('normal')).toBeFocused();
    await expect(size('normal')).toBeChecked();
    await page.keyboard.press('ArrowRight');
    await expect(size('large')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('checkbox', { name: t(lang, 'a11y.contrast') })).toBeFocused();
    await page.keyboard.press('Space');
    expect(await prefs(page)).toEqual({ text: 'large', contrast: 'more' });

    await page.keyboard.press('Escape');
    await expect(panel(page, lang)).toBeHidden();
    await expect(button).toBeFocused();
    expect(await shown(page)).toEqual({ text: 'large', contrast: 'more' });
  });
}

test('each choice goes into the cookie, holds before the first paint of every page, and leaves the other keys alone', async ({ page }) => {
  await setPrefs(page, 'theme=dark&announce=off');
  await page.goto('/');
  await openPanel(page);
  await panel(page).getByRole('radio', { name: t('id', 'a11y.text.larger') }).check();
  for (const box of await panel(page).getByRole('checkbox').all()) await box.check();
  const kept = { theme: 'dark', announce: 'off', ...ALL };
  expect(await prefs(page)).toEqual(kept);
  expect(await shown(page)).toEqual(ALL);
  await page.keyboard.press('Escape');
  await pick(page, 'theme', 'Terang');
  await pick(page, 'lang', 'English');
  expect(await prefs(page)).toEqual({ ...kept, theme: 'light', lang: 'en' });

  // Without the bundles only the head script can have set them.
  await page.route('**/_astro/*.js', (r) => r.abort());
  for (const path of ['/en/', '/no-such-page']) {
    await page.goto(path);
    expect(await shown(page), path).toEqual(ALL);
  }
  await page.unroute('**/_astro/*.js');
  await page.goto('/en/');
  await openPanel(page);
  for (const box of await panel(page, 'en').getByRole('checkbox').all()) await expect(box).toBeChecked();
  await expect(panel(page, 'en').getByRole('radio', { name: t('en', 'a11y.text.larger') })).toBeChecked();

  await panel(page, 'en').getByRole('button', { name: t('en', 'a11y.reset') }).click();
  await expect(panel(page, 'en').getByRole('status')).toHaveText(t('en', 'a11y.resetDone'));
  expect(await prefs(page)).toEqual({ theme: 'light', lang: 'en', announce: 'off' });
  expect(await shown(page)).toEqual({});
  await expect(panel(page, 'en').getByRole('radio', { name: t('en', 'a11y.text.normal') })).toBeChecked();
  for (const box of await panel(page, 'en').getByRole('checkbox').all()) await expect(box).not.toBeChecked();
});

test('unknown values are ignored', async ({ page }) => {
  await setPrefs(page, 'text=huge&contrast=1&motion=&links=none&focus=strong');
  await page.goto('/');
  expect(await shown(page)).toEqual({ focus: 'strong' });
});

test('what the device asks for is on, cannot be switched off and is not kept as a choice', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
  await page.goto('/');
  expect(await shown(page)).toEqual({ contrast: 'more', motion: 'less' });
  await openPanel(page);
  for (const key of ['a11y.contrast', 'a11y.motion'] as const) {
    const box = panel(page).getByRole('checkbox', { name: `${t('id', key)} ${t('id', 'a11y.device')}` });
    await expect(box).toBeChecked();
    await expect(box).toBeDisabled();
  }
  await panel(page).getByRole('button', { name: t('id', 'a11y.reset') }).click();
  expect(await shown(page)).toEqual({ contrast: 'more', motion: 'less' });

  // Switched off there while the page is open and keeps the focus: nobody chose it here.
  await page.emulateMedia({ reducedMotion: 'no-preference', contrast: 'no-preference' });
  await expect.poll(() => shown(page)).toEqual({});
  await expect(panel(page).getByRole('checkbox', { name: t('id', 'a11y.motion'), exact: true })).toBeEnabled();
});

test('an open tab follows a choice made elsewhere', async ({ page }) => {
  await page.goto('/');
  await setPrefs(page, 'text=large&links=underline');
  await focusTab(page);
  expect(await shown(page)).toEqual({ text: 'large', links: 'underline' });
  await setPrefs(page, 'text=larger');
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  expect(await shown(page)).toEqual({ text: 'larger' });
  await openPanel(page);
  await expect(panel(page).getByRole('radio', { name: t('id', 'a11y.text.larger') })).toBeChecked();
});

test('a choice on /en/ opened by its address does not change the language that its links carry', async ({ page }) => {
  await setPrefs(page, 'lang=id');
  await page.goto('/en/');
  await openPanel(page);
  await panel(page, 'en').getByRole('checkbox', { name: t('en', 'a11y.links') }).check();
  await focusTab(page);
  await expect(page.getByTestId('hero-viewer')).toHaveAttribute('href', /lang=en$/);
});

test('without cookies a choice holds while the page is open', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(document, 'cookie', { get: () => '', set: () => {} }));
  await page.goto('/');
  await openPanel(page);
  await panel(page).getByRole('radio', { name: t('id', 'a11y.text.large'), exact: true }).check();
  await panel(page).getByRole('checkbox', { name: t('id', 'a11y.focus') }).check();
  await focusTab(page);
  expect(await shown(page)).toEqual({ text: 'large', focus: 'strong' });
});

test('less motion: the film stops and starts only by a press, nothing waits for a reveal, a theme does not fade', async ({ page }) => {
  await page.goto('/');
  const video = page.locator('.media video');
  const paused = () => video.evaluate((v: HTMLVideoElement) => v.paused);
  await expect.poll(paused).toBe(false);
  await openPanel(page);
  await panel(page).getByRole('checkbox', { name: t('id', 'a11y.motion') }).check();
  await expect.poll(paused).toBe(true);
  expect(new Set(await page.locator('[data-reveal]').evaluateAll((els) => els.map((el) => getComputedStyle(el).clipPath)))).toEqual(new Set(['none']));
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: t('id', 'hero.play') }).click();
  await expect.poll(paused).toBe(false);
  // A fade would swallow the choice here.
  await page.evaluate(() => (document.startViewTransition = () => ({}) as never));
  await pick(page, 'theme', 'Gelap');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await focusTab(page);
  await expect.poll(paused).toBe(false);

  await page.reload();
  await expect(page.getByRole('button', { name: t('id', 'hero.play') })).toBeVisible();
  expect(await paused()).toBe(true);
});

// 640 × 400 is a window of 1280 × 800 at 200 %.
for (const viewport of [{ width: 320, height: 640 }, { width: 640, height: 400 }, { width: 1080, height: 400 }]) {
  test(`every choice can be reached above the disclaimer with the largest text, ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await setPrefs(page, 'text=larger');
    await page.goto('/');
    await openPanel(page);
    await expect(page.locator('.a11y-button')).toBeInViewport({ ratio: 1 });
    const bar = (await page.getByTestId('disclaimer').boundingBox())!;
    for (const control of await panel(page).locator('input, button').all()) {
      await control.focus();
      const box = (await control.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(52);
      expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    }
    expect(await panel(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
}

for (const text of ['large', 'larger'] as const) {
  for (const lang of ['id', 'en'] as const) {
    test(`text size ${text}: header, page and disclaimer hold from 320 to 1440 px, ${lang}`, async ({ page }) => {
      await setPrefs(page, `text=${text}`);
      await page.goto(HOME[lang]);
      const line = page.getByTestId('disclaimer').getByText(lang === 'id' ? DISCLAIMER_ID : DISCLAIMER_EN, { exact: true });
      for (const width of [320, 360, 390, 599, 600, 640, 768, 900, 1079, 1080, 1280, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        const problems = await page.evaluate(() => {
          const end = document.documentElement.clientWidth;
          const header = document.querySelector('.header')!;
          const boxes = [...document.querySelectorAll('.brand, .header-control')].map((el) => el.getBoundingClientRect()).filter((b) => b.width > 0);
          const bar = document.querySelector('.disclaimer')!.getBoundingClientRect();
          const said = document.querySelector('.disclaimer span')!.getBoundingClientRect();
          return {
            page: document.documentElement.scrollWidth - window.innerWidth,
            header: header.scrollWidth - header.clientWidth,
            controls: boxes.filter((b, i) => b.right > end || (i > 0 && b.left < boxes[i - 1]!.right)).length,
            disclaimer: said.right > bar.right || said.top < bar.top || said.bottom > bar.bottom || Math.abs(bar.bottom - window.innerHeight) > 1,
            // Not by scrollWidth: a number may use the padding of its block, and one without room is below it.
            trains: [...document.querySelectorAll('.graph .block > span')].filter((el) => { const [n, block] = [el.getBoundingClientRect(), el.parentElement!.getBoundingClientRect()]; return n.top < block.bottom && n.right > block.right; }).map((el) => el.textContent),
          };
        });
        expect(problems, `${width} px`).toEqual({ page: 0, header: 0, controls: 0, disclaimer: false, trains: [] });
        await expect(line).toBeInViewport({ ratio: 1 });
      }
    });
  }
}

const withoutNumber = (page: Page) =>
  page.locator('.graph .block:not(.short) > span').evaluateAll((all) => all.filter((el) => !el.checkVisibility() || el.getBoundingClientRect().top >= el.parentElement!.getBoundingClientRect().bottom).map((el) => el.textContent));

// Opened at each width: a page that only gets narrower has its fonts already.
test('at the normal text size every train that has left keeps its number in the graph, from 320 px on', async ({ page }) => {
  for (const width of [320, 390, 720, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    expect(await withoutNumber(page), `${width} px`).toEqual([]);
  }
});

test.describe('on a phone', () => {
  // On a coarse screen Linux rounds each letter up to a whole pixel, and the numbers have no room for that.
  test.use({ viewport: { width: 395, height: 800 }, deviceScaleFactor: 3 });

  test('with the largest text every train that has left keeps its number in the graph', async ({ page }) => {
    await setPrefs(page, 'text=larger');
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    expect(await withoutNumber(page)).toEqual([]);
  });
});

for (const viewport of [{ width: 320, height: 640 }, { width: 1280, height: 800 }]) {
  test(`the strong focus ring is whole on every control, ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await setPrefs(page, 'focus=strong');
    await page.goto('/');
    await openPanel(page);
    const cut = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('a, button, input, summary, [tabindex="-1"][role]')) {
        if (!el.checkVisibility()) continue;
        el.focus({ focusVisible: true } as FocusOptions);
        const { outlineWidth, outlineOffset } = getComputedStyle(el);
        const reach = parseFloat(outlineWidth) + parseFloat(outlineOffset);
        const box = el.getBoundingClientRect();
        const ring = { left: box.left - reach, right: box.right + reach, top: box.top - reach, bottom: box.bottom + reach };
        let whole = outlineWidth === '4px' && ring.left >= 0 && ring.right <= innerWidth && ring.top >= 0;
        for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
          if (getComputedStyle(up).overflow === 'visible') continue;
          const edge = up.getBoundingClientRect();
          whole &&= ring.left >= edge.left && ring.right <= edge.right && ring.top >= edge.top && ring.bottom <= edge.bottom;
        }
        if (!whole) out.push(`${el.className} ${el.textContent!.trim()} ${JSON.stringify(ring)}`);
      }
      return out;
    });
    expect(cut).toEqual([]);
  });
}

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
for (const lang of ['id', 'en'] as const) {
  for (const cookie of ['theme=light', 'theme=dark', 'theme=light&contrast=more', 'theme=dark&contrast=more']) {
    test(`axe finds no WCAG A/AA violations on ${HOME[lang]} with the panel open: ${cookie}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await setPrefs(page, `${cookie}&lang=${lang}`);
      await page.goto(HOME[lang]);
      await openPanel(page);
      const { violations } = await new AxeBuilder({ page })
        .options({ rules: { 'color-contrast-enhanced': { enabled: cookie.includes('contrast=more') } } })
        .withTags(TAGS)
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }
}
