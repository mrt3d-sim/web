import { readdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { STACK } from '../src/data/stack';
import { t } from '../src/i18n/catalog';
import { LANGS, type Lang } from '../src/i18n/lang';
import { WORDS } from '../src/scripts/a11y.js';
import { HOME, openPanel, panel, setPrefs } from './helpers';
import { fakeVoice, listen } from './voice';

const WIDTHS = [320, 360, 390, 600, 768, 900, 1080, 1280, 1440];
const LINKS = STACK.flatMap((s) => ('href' in s ? [s] : []));
/** `rust-light.svg` and `rust-dark.svg` are one logo; the `.DS_Store` of the Finder is none. */
const LOGOS = new Set(readdirSync('src/assets/stack').filter((file) => !file.startsWith('.')).map((file) => file.split(/[-.]/)[0]));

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

for (const theme of ['light', 'dark']) {
  test(`the logos of the ${theme} page stand there unstretched, at one optical height, and no others are fetched`, async ({ page }) => {
    const fetched: string[] = [];
    page.on('request', (request) => fetched.push(request.url()));
    await setPrefs(page, `theme=${theme}&motion=less`);
    await page.goto('/');
    const logos = band(page).lists.first().locator('.logo');
    const drawn = await logos.filter({ visible: true }).evaluateAll((all) =>
      Promise.all(
        all.map(async (logo) => {
          const img = logo.querySelector('img')!;
          img.scrollIntoView();
          await img.decode();
          const { width, height } = img.getBoundingClientRect();
          return { src: img.currentSrc, height: logo.getBoundingClientRect().height, stretch: width / height / (img.naturalWidth / img.naturalHeight) };
        }),
      ),
    );
    expect(drawn).toHaveLength(LOGOS.size);
    for (const { src, height, stretch } of drawn) {
      expect(height, src).toBeGreaterThanOrEqual(24);
      expect(height, src).toBeLessThanOrEqual(28);
      // The browser rounds the natural size to whole pixels.
      expect(Math.abs(stretch - 1), src).toBeLessThan(0.01);
    }
    const others = await logos.filter({ visible: false }).locator('img').evaluateAll((all) => all.map((img) => (img as HTMLImageElement).src));
    expect(others.length).toBeGreaterThan(0);
    expect(fetched.filter((url) => others.includes(url))).toEqual([]);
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
      expect(Math.abs(box!.x + box!.width / 2 - seen!.x - seen!.width / 2), name).toBeLessThan(2);
      // Clear of the fade at both ends, and room for the ring above and below.
      expect(box!.width, name).toBeLessThan(seen!.width - (width < 600 ? 48 : 96));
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
  test(`a screen reader gets each thing once with what it does, and only our four links, ${lang}`, async ({ page }) => {
    await page.goto(HOME[lang]);
    const { region } = band(page, lang);
    await expect(region.getByRole('listitem')).toHaveText(STACK.map((s) => s.name + t(lang, `stack.${s.key}`)));
    await expect(region.getByRole('link')).toHaveCount(LINKS.length);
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

test('in forced colours a logo keeps the ground of the theme it is for', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  await setPrefs(page, 'theme=light');
  await page.goto('/');
  const logos = await band(page).lists.first().locator('.logo').filter({ visible: true }).all();
  expect(logos).toHaveLength(LOGOS.size);
  for (const logo of logos) await expect(logo).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});
