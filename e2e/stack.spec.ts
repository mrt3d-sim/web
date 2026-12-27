import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { SOURCE } from '../src/config/links';
import { hasLogo, STACK } from '../src/data/stack';
import { t } from '../src/i18n/catalog';
import { LANGS, type Lang } from '../src/i18n/lang';
import { WORDS } from '../src/scripts/a11y.js';
import { colour, HOME, openPanel, panel, setPrefs } from './helpers';
import { fakeVoice, listen } from './voice';

const WIDTHS = [320, 360, 390, 600, 768, 900, 1080, 1280, 1440];
const LINKS = STACK.flatMap((s) => ('href' in s ? [s] : []));

const band = (page: Page, lang: Lang = 'id') => {
  const region = page.getByRole('region', { name: t(lang, 'stack.title') });
  const track = region.locator('.track');
  return {
    region,
    window: region.locator('.window'),
    lists: track.locator('ul'),
    pause: region.getByRole('checkbox', { name: t(lang, 'stack.pause') }),
    left: () => track.evaluate((el) => el.getBoundingClientRect().left),
    /** `running`, `paused`, or nothing where nothing can move. */
    motion: () => track.evaluate((el) => el.getAnimations().map((a) => a.playState)),
  };
};

for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
    test.use({ javaScriptEnabled });

    test('the logos move, and stand still under the pointer and with the pause button', async ({ page }) => {
      await page.goto('/');
      const { region, window, pause, left, motion } = band(page);
      await region.scrollIntoViewIfNeeded();
      const start = await left();
      await expect.poll(left).toBeLessThan(start);
      await expect(window).toHaveCSS('mask-image', /^linear-gradient/);

      await window.hover();
      await expect.poll(motion).toEqual(['paused']);
      await page.mouse.move(0, 0);
      await expect.poll(motion).toEqual(['running']);

      await expect(pause).not.toBeChecked();
      await pause.click();
      await page.mouse.move(0, 0);
      await expect(pause).toBeChecked();
      const rest = await left();
      await expect.poll(motion).toEqual(['paused']);
      await page.waitForTimeout(200);
      expect(await left()).toBe(rest);
      await pause.press('Space');
      await expect.poll(motion).toEqual(['running']);
      const box = (await pause.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    });

    test('with less motion on the device nothing moves', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await expectStill(page);
    });
  });
}

/** No motion, no copy, no button, and every item whole in the window. */
async function expectStill(page: Page, lang: Lang = 'id'): Promise<void> {
  const { window, lists, pause, motion } = band(page, lang);
  expect(await motion()).toEqual([]);
  await expect(window).toHaveCSS('mask-image', 'none');
  await expect(lists.last()).toBeHidden();
  await expect(pause).toBeHidden();
  const cut = await window.evaluate((el) => {
    const edge = el.getBoundingClientRect();
    return [...el.querySelectorAll('ul:first-child p')].filter((p) => {
      const text = document.createRange();
      text.selectNodeContents(p);
      const box = text.getBoundingClientRect();
      return box.width === 0 || box.left < edge.left || box.right > edge.right || box.top < edge.top || box.bottom > edge.bottom;
    }).length;
  });
  expect(cut).toBe(0);
}

test('less motion chosen in the panel stops it at once, and the items stand in rows at every width and size of text', async ({ page }) => {
  await page.goto('/');
  await openPanel(page);
  await panel(page).getByRole('switch', { name: WORDS.id.motion }).check();
  await expectStill(page);
  for (const lang of LANGS) {
    for (const text of ['', 'larger']) {
      await setPrefs(page, `motion=less&text=${text}&lang=${lang}`);
      await page.goto(HOME[lang]);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        await expectStill(page, lang);
      }
    }
  }
});

test('one round takes 70 s and ends where it began', async ({ page }) => {
  await page.goto('/');
  const { lists, region } = band(page);
  const [first, second] = await lists.evaluateAll((all) => all.map((ul) => ul.getBoundingClientRect()));
  const round = await region.locator('.track').evaluate((el) => {
    const [animation] = el.getAnimations();
    animation!.pause();
    const at = (time: number) => {
      animation!.currentTime = time;
      return el.getBoundingClientRect().left;
    };
    return { timing: animation!.effect!.getTiming(), length: at(0) - at(69_999.99) };
  });
  expect(round.timing).toMatchObject({ duration: 70_000, iterations: Infinity, easing: 'linear' });
  expect(round.length).toBeCloseTo(second!.left - first!.left, 0);
  // From the last item to the copy of the first it is as far as between two neighbours.
  const gaps = await lists.locator('li').evaluateAll((all) => {
    const boxes = all.map((li) => li.getBoundingClientRect());
    return boxes.slice(1).map((box, i) => box.left - boxes[i]!.right);
  });
  expect(gaps).toHaveLength(2 * STACK.length - 1);
  expect(Math.min(...gaps)).toBeGreaterThan(24);
  expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.1);
});

for (const cookie of ['theme=light', 'theme=dark', 'theme=light&contrast=more', 'theme=dark&contrast=more']) {
  test(`every item looks the same, a link too: its logo, and at its right the name over the line, in the grey of the page: ${cookie}`, async ({ page }) => {
    await setPrefs(page, cookie);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      const items = await band(page).lists.first().locator('li').evaluateAll((all) =>
        all.map((li) => {
          const corner = li.getBoundingClientRect();
          const parts = [...li.querySelectorAll('svg, img, p')].map((part) => {
            const { left, top, right, bottom } = part.getBoundingClientRect();
            const style = getComputedStyle(part);
            if (part.localName === 'p') return { at: [left - corner.left, top - corner.top].map(Math.round), colour: style.color };
            // `scale` makes a logo larger or smaller around its middle; its size is the one before that.
            return { middle: [(left + right) / 2 - corner.left, (top + bottom) / 2 - corner.top].map(Math.round), size: [style.width, style.height], colour: style.fill };
          });
          return { height: corner.height, underline: getComputedStyle(li.querySelector('.item')!).textDecorationLine, parts };
        }),
      );
      const grey = await colour(page, 'var(--text-muted)');
      const logo = { middle: [14, 19], size: ['28px', '28px'], colour: grey };
      const texts = (left: number) => [0, 20].map((top) => ({ at: [left, top], colour: grey }));
      expect(items, `${width} px`).toEqual(STACK.map((s) => ({ height: 38, underline: 'none', parts: hasLogo(s) ? [logo, ...texts(40)] : texts(0) })));
    }
  });
}

for (const [width, text] of [[320, 'larger'], [390, ''], [1280, '']] as const) {
  test(`the keyboard stops the row and brings each link to its middle, whole with a strong ring, ${width} px`, async ({ page }) => {
    await setPrefs(page, `text=${text}&focus=strong`);
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    const { window, lists, pause, motion } = band(page);
    await pause.focus();
    for (const { name } of LINKS.toReversed()) {
      await page.keyboard.press('Shift+Tab');
      const link = lists.first().getByRole('link', { name });
      await expect(link).toBeFocused();
      expect(await motion(), name).toEqual([]);
      const [seen, box] = await Promise.all([window, link].map((part) => part.boundingBox()));
      const off = box!.x + box!.width / 2 - seen!.x - seen!.width / 2;
      // The row cannot go back further than to its start, where a wide window shows React left of its middle.
      const isAtStart = await window.evaluate((el) => el.scrollLeft === 0);
      expect(isAtStart ? off : Math.abs(off), name).toBeLessThan(2);
      // Clear of the fade at both ends, and room for the ring above and below.
      const fade = width < 600 ? 24 : 48;
      expect(box!.x, name).toBeGreaterThan(seen!.x + fade);
      expect(box!.x + box!.width, name).toBeLessThan(seen!.x + seen!.width - fade);
      expect(box!.y, name).toBeGreaterThanOrEqual(seen!.y + 6);
      expect(box!.y + box!.height, name).toBeLessThanOrEqual(seen!.y + seen!.height - 6);
    }
    await page.keyboard.press('Shift+Tab');
    await expect.poll(motion).toEqual(['running']);
  });
}

test('"Bacakan" stops the row too, and what it reads is in view', async ({ page }) => {
  await fakeVoice(page, { waits: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  // Nothing else is read.
  await page.locator('main').evaluate((main) => main.replaceChildren(main.querySelector('.stack')!));
  const { lists, motion } = band(page);
  const finish = () => page.evaluate(() => window.finish());
  await listen(page);
  // The title.
  await finish();
  for (const { key } of STACK) {
    const item = lists.first().getByRole('listitem').filter({ hasText: t('id', `stack.${key}`) });
    for (const part of await item.locator('p').all()) {
      await expect(part, key).toHaveAttribute('data-spoken');
      await expect(part, key).toBeInViewport({ ratio: 1 });
      expect(await motion(), key).toEqual([]);
      await finish();
    }
  }
  await page.mouse.move(0, 0);
  await expect.poll(motion).toEqual(['running']);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('a tap on the row leaves it moving, and the button pauses it', async ({ page }) => {
    await page.goto('/');
    const { window, pause, motion } = band(page);
    await window.tap();
    await page.waitForTimeout(200);
    expect(await motion()).toEqual(['running']);
    await pause.tap();
    await expect.poll(motion).toEqual(['paused']);
  });
});

test('the pause button shows its name, whole on a narrow phone with the largest text', async ({ page }) => {
  await setPrefs(page, 'text=larger');
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  const { region, pause } = band(page);
  const tip = region.locator('.tip');
  await expect(tip).toBeHidden();
  await pause.press('Space');
  await expect(tip).toBeVisible();
  await expect(tip).toHaveText(t('id', 'stack.pause'));
  const box = (await tip.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
});

for (const lang of LANGS) {
  test(`a screen reader gets each thing once with what it does, and only our five links, ${lang}`, async ({ page }) => {
    await page.goto(HOME[lang]);
    const { region } = band(page, lang);
    await expect(region.getByRole('listitem')).toHaveText(STACK.map((s) => s.name + t(lang, `stack.${s.key}`)));
    expect(await region.getByRole('link').evaluateAll((all) => all.map((a) => a.getAttribute('href')))).toEqual([
      'https://react.dev/',
      'https://astro.build/',
      'https://www.openapis.org/',
      'https://www.blender.org/',
      SOURCE,
    ]);
    for (const s of LINKS) {
      await expect(region.getByRole('link', { name: `${s.name} ${t(lang, `stack.${s.key}`)}`, exact: true })).toHaveAttribute('href', s.href);
    }
  });

  test(`every item fits into the window with every size of text, ${lang}`, async ({ page }) => {
    for (const text of ['', 'larger']) {
      await setPrefs(page, `text=${text}&lang=${lang}`);
      await page.goto(HOME[lang]);
      const { region, window, lists, pause } = band(page, lang);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        const at = `${width} px, text=${text}`;
        const [title, seen, button] = await Promise.all([region.getByRole('heading'), window, pause].map((part) => part.boundingBox()));
        const widest = await lists.first().locator('li').evaluateAll((all) => Math.max(...all.map((li) => li.getBoundingClientRect().width)));
        expect(seen!.width, at).toBeGreaterThanOrEqual(widest);
        expect(title!.x + title!.width, at).toBeLessThanOrEqual(button!.x);
        // On a phone the row has a line of its own.
        if (width < 600) expect(seen!.y, at).toBeGreaterThanOrEqual(button!.y + button!.height);
        else {
          expect(title!.x + title!.width, at).toBeLessThan(seen!.x);
          expect(seen!.x + seen!.width, at).toBeLessThan(button!.x);
        }
        expect(button!.x + button!.width, at).toBeLessThanOrEqual(width);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), at).toBe(0);
      }
    }
  });
}

for (const cookie of ['theme=light', 'theme=dark', 'theme=light&contrast=more', 'theme=dark&contrast=more']) {
  test(`axe finds no WCAG A/AA violations in the moving row: ${cookie}`, async ({ page }) => {
    await setPrefs(page, cookie);
    await page.goto('/');
    const { violations } = await new AxeBuilder({ page }).include('.stack').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
}

test('in forced colours the button shows its frame and its state', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  const { pause } = band(page);
  await expect(pause).toHaveCSS('border-top-style', 'solid');
  const icon = () => page.locator('.stack .pause svg:visible').evaluateAll((all) => all.map((svg) => svg.classList.contains('rests')));
  expect(await icon()).toEqual([false]);
  await pause.check();
  expect(await icon()).toEqual([true]);
});

test('in forced colours a logo has the colour of the text beside it', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  await page.goto('/');
  const [plain, link] = [await colour(page, 'CanvasText'), await colour(page, 'LinkText')];
  const items = await band(page).lists.first().locator('.item').evaluateAll((all) =>
    all.map((item) => [...item.querySelectorAll('svg, p')].map((part) => getComputedStyle(part)[part.localName === 'svg' ? 'fill' : 'color'])),
  );
  expect(items).toEqual(STACK.map((s) => Array(hasLogo(s) ? 3 : 2).fill('href' in s ? link : plain)));
});
