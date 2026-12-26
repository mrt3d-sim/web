import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { BUILT, PAGES } from '../src/i18n/addresses';
import { t } from '../src/i18n/catalog';
import { CHOICES, WORDS } from '../src/scripts/a11y.js';
import { DISCLAIMER_EN, DISCLAIMER_ID, HOME, openPanel, panel, pick, prefs, setPrefs } from './helpers';
import { fakeVoice, listen } from './voice';

const focusTab = (page: Page) => page.evaluate(() => dispatchEvent(new Event('focus')));
/** The last value of every choice there is. */
const ALL = Object.fromEntries(Object.entries(CHOICES).map(([name, values]) => [name, values.at(-1)!]));
/** What counts on the page: the attributes that a11y.css reads. */
const shown = (page: Page) => page.evaluate((keys) => Object.fromEntries(Object.entries(document.documentElement.dataset).filter(([key]) => keys.includes(key))), Object.keys(ALL));

for (const lang of ['id', 'en'] as const) {
  test(`by keyboard: the button opens a named panel with a heading, Escape closes it and gives the focus back, ${lang}`, async ({ page }) => {
    const words = WORDS[lang];
    await fakeVoice(page);
    await page.goto(HOME[lang]);
    const button = page.getByRole('button', { name: words.title });
    await button.focus();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(panel(page, lang)).toBeHidden();
    await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(panel(page, lang).getByRole('heading', { name: words.title })).toBeVisible();

    for (const [role, name] of [['button', words.close], ['button', words.start], ['radio', words.rate_], ['radio', words.text_]] as const) {
      await page.keyboard.press('Tab');
      await expect(panel(page, lang).getByRole(role, { name, exact: true })).toBeFocused();
    }
    await page.keyboard.press('ArrowRight');
    await expect(panel(page, lang).getByRole('radio', { name: words.text_large, exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(panel(page, lang).getByRole('switch', { name: words.read })).toBeFocused();
    await page.keyboard.press('Space');
    expect(await prefs(page)).toEqual({ text: 'large', read: 'easy' });

    await page.keyboard.press('Escape');
    await expect(panel(page, lang)).toBeHidden();
    await expect(button).toBeFocused();
    expect(await shown(page)).toEqual({ text: 'large', read: 'easy' });
  });
}

test('each choice goes into the cookie, holds before the first paint of every page, and leaves the other keys alone', async ({ page }) => {
  await setPrefs(page, 'theme=dark&other=1');
  await page.goto('/');
  await openPanel(page);
  await panel(page).getByRole('radio', { name: WORDS.id.text_larger }).check();
  // The announcements are on without a choice.
  for (const box of await panel(page).getByRole('switch').all()) await box.click();
  const kept = { theme: 'dark', other: '1', ...ALL };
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
  const switches = panel(page, 'en').getByRole('switch');
  const states = async () => Promise.all((await switches.all()).map((box) => box.isChecked()));
  expect(await states()).toEqual([true, true, true, true, true, true, false]);
  await expect(panel(page, 'en').getByRole('radio', { name: WORDS.en.text_larger })).toBeChecked();

  await panel(page, 'en').getByRole('button', { name: WORDS.en.reset }).click();
  await expect(panel(page, 'en').getByRole('status').last()).toHaveText(WORDS.en.reset_done!);
  expect(await prefs(page)).toEqual({ theme: 'light', lang: 'en', other: '1' });
  expect(await shown(page)).toEqual({});
  await expect(panel(page, 'en').getByRole('radio', { name: WORDS.en.text_ })).toBeChecked();
  expect(await states()).toEqual([false, false, false, false, false, false, true]);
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
  for (const name of ['contrast', 'motion']) {
    const box = panel(page).getByRole('switch', { name: WORDS.id[name] });
    await expect(box).toHaveAccessibleDescription(WORDS.id.device!);
    await expect(box).toHaveAttribute('aria-disabled', 'true');
    await box.focus();
    await page.keyboard.press('Space');
    await expect(box).toBeChecked();
  }
  await panel(page).getByRole('button', { name: WORDS.id.reset }).click();
  expect(await shown(page)).toEqual({ contrast: 'more', motion: 'less' });
  expect(await prefs(page)).toEqual({});

  // Switched off there while the page is open and keeps the focus: nobody chose it here.
  await page.emulateMedia({ reducedMotion: 'no-preference', contrast: 'no-preference' });
  await expect.poll(() => shown(page)).toEqual({});
  await expect(panel(page).getByRole('switch', { name: WORDS.id.motion })).not.toHaveAttribute('aria-disabled');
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
  await expect(panel(page).getByRole('radio', { name: WORDS.id.text_larger })).toBeChecked();
});

test('a choice on /en/ opened by its address does not change the language that its links carry', async ({ page }) => {
  await setPrefs(page, 'lang=id');
  await page.goto('/en/');
  await openPanel(page);
  await panel(page, 'en').getByRole('switch', { name: WORDS.en.links }).check();
  await focusTab(page);
  await expect(page.getByTestId('hero-viewer')).toHaveAttribute('href', /lang=en$/);
});

test('without cookies a choice holds while the page is open', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(document, 'cookie', { get: () => '', set: () => {} }));
  await page.goto('/');
  await openPanel(page);
  await panel(page).getByRole('radio', { name: WORDS.id.text_large, exact: true }).check();
  await panel(page).getByRole('switch', { name: WORDS.id.focus }).check();
  await focusTab(page);
  expect(await shown(page)).toEqual({ text: 'large', focus: 'strong' });
});

test('less motion: the film stops and starts only by a press, nothing waits for a reveal, a theme does not fade', async ({ page }) => {
  await page.goto('/');
  const video = page.locator('.media video');
  const paused = () => video.evaluate((v: HTMLVideoElement) => v.paused);
  await expect.poll(paused).toBe(false);
  await openPanel(page);
  await panel(page).getByRole('switch', { name: WORDS.id.motion }).check();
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
  test(`every choice can be reached above the disclaimer with the largest text, spaced wider, ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await fakeVoice(page);
    await page.setViewportSize(viewport);
    await setPrefs(page, 'text=larger&read=easy');
    await page.goto('/');
    await openPanel(page);
    await expect(page.locator('.a11y-button')).toBeInViewport({ ratio: 1 });
    const bar = (await page.getByTestId('disclaimer').boundingBox())!;
    for (const control of await panel(page).locator('input:visible, button:visible, a').all()) {
      await control.focus();
      const box = (await control.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(52);
      expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    }
    expect(await panel(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
}

for (const choices of ['text=large', 'text=larger', 'read=easy', 'text=larger&read=easy']) {
  for (const lang of ['id', 'en'] as const) {
    test(`${choices}: header, page and disclaimer hold from 320 to 1440 px, ${lang}`, async ({ page }) => {
      await setPrefs(page, choices);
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
            // What gets the focus stops above the bar, with the strong ring.
            focus: parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) < bar.height + 6,
            // Not by scrollWidth: a number may use the padding of its block, and one without room is below it.
            trains: [...document.querySelectorAll('.graph .block > span')].filter((el) => { const [n, block] = [el.getBoundingClientRect(), el.parentElement!.getBoundingClientRect()]; return n.top < block.bottom && n.right > block.right; }).map((el) => el.textContent),
          };
        });
        expect(problems, `${width} px`).toEqual({ page: 0, header: 0, controls: 0, disclaimer: false, focus: false, trains: [] });
        await expect(line).toBeInViewport({ ratio: 1 });
      }
    });
  }
}

// Opened at each width: a page that only gets narrower has its fonts already.
test('every train that has left keeps its number in the graph: from 320 px on, and with the largest text on a common phone', async ({ page }) => {
  for (const [width, choices] of [[320, ''], [390, ''], [720, ''], [1280, ''], [393, 'text=larger'], [320, 'read=easy'], [393, 'text=larger&read=easy']] as const) {
    await page.setViewportSize({ width, height: 800 });
    await setPrefs(page, choices);
    await page.goto('/');
    // Letters as wide as on a phone: Linux makes each of them a whole number of pixels wide.
    await page.addStyleTag({ content: '.graph { text-rendering: geometricPrecision }' });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.locator('.graph .block:not(.short) > span').evaluateAll((all) => all.filter((el) => !el.checkVisibility() || el.getBoundingClientRect().top >= el.parentElement!.getBoundingClientRect().bottom).map((el) => el.textContent)), `${width} px, ${choices}`).toEqual([]);
  }
});

// Decision 786. The landing page and the 404 page too, so not beside the other tests of the pages of text.
for (const lang of ['id', 'en'] as const) {
  test(`easier to read: upright words from the left, at most 70 characters in a line, and none beside the window, on every page, ${lang}`, async ({ page }) => {
    // Nothing moves through the window then.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const choices of ['read=easy', 'read=easy&text=larger']) {
      await setPrefs(page, `${choices}&lang=${lang}`);
      for (const address of [...BUILT.map((key) => PAGES[key][lang]), '/no-such-page']) {
        await page.goto(address);
        await page.evaluate(() => document.fonts.ready);
        for (const width of [320, 390, 640, 768, 1280]) {
          await page.setViewportSize({ width, height: 800 });
          const wrong = await page.evaluate(async () => {
            // Less motion is a transition of 0.01 ms: the new sizes are there a frame later.
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            const out: string[] = document.documentElement.scrollWidth > innerWidth ? ['wider than the window'] : [];
            const range = document.createRange();
            for (const el of document.querySelectorAll('main :is(p, li, dd, blockquote, figcaption, summary)')) {
              if (!el.checkVisibility()) continue;
              let line = '';
              let end = 0;
              const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
              while (nodes.nextNode()) {
                const text = nodes.currentNode as Text;
                if (text.parentElement!.closest('[role=img], .sr-only')) continue;
                const style = getComputedStyle(text.parentElement!);
                for (const word of text.data.matchAll(/\S+\s*/g)) {
                  range.setStart(text, word.index);
                  range.setEnd(text, word.index + word[0].trimEnd().length);
                  const box = range.getClientRects()[0];
                  if (!box?.width) continue;
                  // Farther to the left than the last word ended: a new line.
                  line = box.left < end ? word[0] : line + word[0];
                  end = box.right;
                  if (line.trimEnd().length > 70) out.push(`long: ${line}`);
                  if (box.left < 0 || end > innerWidth + 1) out.push(`cut: ${word[0]}`);
                  if (style.fontStyle !== 'normal' || style.textTransform !== 'none' || style.textAlign !== 'start') out.push(`look: ${word[0]}`);
                }
              }
            }
            return out;
          });
          expect(wrong, `${address} ${width} px, ${choices}`).toEqual([]);
        }
      }
    }
  });
}

for (const viewport of [{ width: 320, height: 640 }, { width: 1280, height: 800 }]) {
  test(`the strong focus ring is whole on every control, ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await fakeVoice(page);
    await page.setViewportSize(viewport);
    await setPrefs(page, 'focus=strong');
    await page.goto('/');
    await openPanel(page);
    const cut = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('a, button, input, summary, [tabindex="-1"][role]')) {
        if (!el.checkVisibility({ visibilityProperty: true })) continue;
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

test('in forced colours a switch is the box of the browser', async ({ page }) => {
  await page.goto('/');
  await openPanel(page);
  const box = panel(page).getByRole('switch', { name: WORDS.id.read });
  await expect(box).toHaveCSS('appearance', 'none');
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(box).toHaveCSS('appearance', 'auto');
});

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
for (const lang of ['id', 'en'] as const) {
  for (const look of ['theme=light', 'theme=dark', 'theme=light&contrast=more', 'theme=dark&contrast=more']) {
    test(`axe finds no WCAG A/AA violations on ${HOME[lang]} with the panel open while the page is read: ${look}`, async ({ page }) => {
      await fakeVoice(page, { waits: true });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await setPrefs(page, `${look}&lang=${lang}`);
      await page.goto(HOME[lang]);
      await listen(page, lang);
      await openPanel(page);
      await expect(page.locator('[data-spoken]')).toHaveCount(1);
      const { violations } = await new AxeBuilder({ page })
        .options({ rules: { 'color-contrast-enhanced': { enabled: look.includes('contrast=more') } } })
        .withTags(TAGS)
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }
}
