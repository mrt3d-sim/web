import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { STACK } from '../src/data/stack';
import { t } from '../src/i18n/catalog';
import { LANGS, type Lang } from '../src/i18n/lang';
import { WORDS } from '../src/scripts/a11y.js';
import { HOME, openPanel, panel, setPrefs } from './helpers';

const WIDTHS = [320, 360, 390, 600, 768, 900, 1080, 1280, 1440];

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

test('every item begins with a drawing of one size in the colour of its text, a logo or an icon', async ({ page }) => {
  await page.goto('/');
  const drawn = await band(page).lists.first().locator('li').evaluateAll((all) =>
    all.map((li) => {
      const [svg, ...more] = li.querySelectorAll('svg');
      // Not the measured box: it is a hair off while the row moves.
      const { width, height, marginTop, fill, stroke } = getComputedStyle(svg!);
      return { width, height, marginTop, more: more.length, isOfTheText: [fill, stroke].includes(getComputedStyle(li).color) };
    }),
  );
  expect(drawn).toEqual(STACK.map(() => ({ width: '28px', height: '28px', marginTop: '5px', more: 0, isOfTheText: true })));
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
  test(`a screen reader gets each thing once with what it does, and no links, ${lang}`, async ({ page }) => {
    await page.goto(HOME[lang]);
    const { region } = band(page, lang);
    await expect(region.getByRole('listitem')).toHaveText(STACK.map((s) => s.name + t(lang, `stack.${s.key}`)));
    await expect(region.getByRole('link')).toHaveCount(0);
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
