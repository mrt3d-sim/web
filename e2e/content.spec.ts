import { expect, test } from '@playwright/test';
import { carryPrefs, linkAttrs, readLinks } from '../src/config/links';
import { app_links, footer, type LinkTarget, navbar, story_order } from '../src/content/content';
import { STATION } from '../src/data/station-facts';
import { t } from '../src/i18n/catalog';
import type { Lang } from '../src/i18n/lang';
import { DISCLAIMER_EN, DISCLAIMER_ID, HOME, openTools, pick, setPrefs } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('all landing sections are present', async ({ page }) => {
  for (const id of ['what', 'why', 'how', 'architecture', 'facts', 'links']) {
    await expect(page.locator(`#${id}`), id).toBeVisible();
  }
});

// What is listed, its order and its words are content; a publish changes them without a change here.
const apps = readLinks({});
const shown = <T extends { visible: boolean }>(list: readonly T[]) => list.filter((l) => l.visible);
/** Decision 144: an app link carries the current theme and language. */
const expectedHref = (target: LinkTarget, lang: Lang) =>
  'app' in target ? carryPrefs(apps[target.app], 'system', lang) : linkAttrs(target, apps, HOME[lang]).href;

test('app cards are the visible ones of the bundle, in its order, and open in the same tab', async ({ page }) => {
  const cards = page.locator('#links .card');
  await expect(cards).toHaveCount(shown(app_links).length);
  for (const [i, card] of shown(app_links).entries()) {
    await expect(cards.nth(i)).toHaveAttribute('href', expectedHref(card.target, 'id'));
    await expect(cards.nth(i)).not.toHaveAttribute('target', /.+/);
    await expect(cards.nth(i).locator('.name')).toHaveText(card.label.id, { useInnerText: true });
    await expect(cards.nth(i).locator('.desc')).toHaveText(card.description.id, { useInnerText: true });
  }
});

test('the first app card is the only prominent one', async ({ page }) => {
  await expect(page.locator('#links .card.primary')).toHaveCount(1);
  await expect(page.locator('#links .card').first()).toHaveCSS('background-color', 'rgb(8, 106, 113)');
});

test('footer shows the visible groups and links of the bundle, in both languages', async ({ page }) => {
  const groups = shown(footer.groups)
    .map((g) => ({ ...g, links: shown(g.links) }))
    .filter((g) => g.links.length > 0);
  const links = groups.flatMap((g) => g.links);
  for (const [lang, name] of [['id', 'Bahasa Indonesia'], ['en', 'English']] as const) {
    await pick(page, 'lang', name);
    await expect(page.locator('footer .note')).toHaveText(footer.note[lang], { useInnerText: true });
    expect(await page.locator('footer nav').evaluateAll((navs) => navs.map((n) => n.ariaLabel))).toEqual(groups.map((g) => g.title[lang]));
    await expect(page.locator('footer nav h2')).toHaveText(groups.map((g) => g.title[lang]), { useInnerText: true });
    await expect(page.locator('footer nav a')).toHaveText(links.map((l) => l.label[lang]), { useInnerText: true });
    expect(await page.locator('footer nav a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(links.map((l) => expectedHref(l.target, lang)));
  }
});

test('no raw URL is printed on the page', async ({ page }) => {
  for (const lang of ['Bahasa Indonesia', 'English']) {
    await pick(page, 'lang', lang);
    await expect(page.locator('body')).not.toContainText(/https?:\/\/|localhost/);
  }
});

test('architecture diagram has 15 nodes, a labelled role and a flow list', async ({ page }) => {
  const diagram = page.getByTestId('arch-diagram');
  await expect(diagram).toHaveAttribute('role', 'img');
  await expect(diagram).toHaveAttribute('aria-label', /Diagram arsitektur: .*Layanan masuk \(auth\).*Pintu masuk \(Caddy\)/);
  await expect(page.getByTestId('arch-diagram').getByTestId('arch-node')).toHaveCount(15);
  await expect(page.getByTestId('arch-diagram-tall').getByTestId('arch-node')).toHaveCount(15);
  await expect(page.getByTestId('arch-flow').locator('li')).toHaveCount(25);
  await page.goto(HOME.en);
  await expect(diagram).toHaveAttribute('aria-label', /Architecture diagram: .*Sign-in service \(auth\)/);
});

test('the data flow list names the arrows of both diagrams, in their order', async ({ page }) => {
  const pairs = (items: string) =>
    page.locator(items).evaluateAll((els) => els.map((el) => `${el.getAttribute('data-from')}>${el.getAttribute('data-to')}`));
  const flow = await pairs('[data-testid=arch-flow] li');
  expect(flow).toHaveLength(25);
  expect(await pairs('[data-testid=arch-diagram] [data-testid=arch-edge]')).toEqual(flow);
  expect(await pairs('[data-testid=arch-diagram-tall] [data-testid=arch-edge]')).toEqual(flow);
  await expect(page.getByTestId('arch-flow')).toContainText('Layanan konten → Situs web: Rilis, diambil tiap 30 dtk');
});

// Decision 410: no decorative line pattern in any section, at any width, in either theme. The owner asked for one exception (batch A7.5):
// the graph paper of the band above the footer, which is a background and stands in none of these.
// Icons and flags are small; a hidden SVG wider than 120 px would be a pattern.
for (const theme of ['light', 'dark']) {
  for (const width of [390, 1280]) {
    test(`no line pattern: ${theme} at ${width} px`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.setViewportSize({ width, height: 844 });
      await page.reload();
      for (const where of ['.hero', '#what', '#facts', '#links', 'footer']) {
        await expect(page.locator(where).first(), where).toBeVisible();
        const wide = await page
          .locator(`${where} svg[aria-hidden=true]`)
          .evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().width > 120).length);
        expect(wide, where).toBe(0);
      }
    });
  }
}

test('every station fact row has a public source and its accessed date, in both languages', async ({ page }) => {
  const rows = page.locator('#facts [data-testid=fact-row]');
  await expect(rows).toHaveCount(STATION.groups.flatMap((g) => g.facts).length);
  for (const [lang, date] of [
    ['Bahasa Indonesia', /diakses \d{1,2} \S{3} \d{4}/],
    ['English', /accessed \d{1,2} \S{3} \d{4}/],
  ] as const) {
    await pick(page, 'lang', lang);
    for (const row of await rows.all()) {
      await expect(row.locator('a')).toHaveAttribute('href', /^https:\/\/(www|bisnis)\.jakartamrt\.co\.id\//);
      await expect(row.locator('.source')).toHaveText(date, { useInnerText: true });
    }
  }
  await expect(page.locator('#facts')).not.toContainText(/metromini|tentang stasiun/i);
  // The superseded box size may be quoted in a note, never shown as a value.
  for (const v of await page.locator('#facts .value').allTextContents()) expect(v).not.toMatch(/300|33[.,]8/);
});

test('depths are shown with the finished-floor assumption', async ({ page }) => {
  for (const [fact, value] of [
    ['concourse-depth', /10 m/],
    ['platform-depth', /18 m/],
  ] as const) {
    const row = page.locator(`[data-fact=${fact}]`);
    await expect(row.locator('.value')).toHaveText(value);
    await expect(row.locator('.value')).toHaveText(/\*/, { useInnerText: true });
    await expect(page.locator(`[data-note=${fact}] dd`)).toHaveText(/^Asumsi:.*lantai jadi/);
  }
});

test('the flow list and the notes open by keyboard under a sentence that always shows', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const [id, sentence, content] of [
    ['architecture', t('id', 'architecture.flow.summary', { n: 25 }), '[data-testid=arch-flow]'],
    ['facts', t('id', 'facts.notes'), '[data-note]'],
  ] as const) {
    const summary = page.locator(`#${id} summary`);
    await expect(summary).toHaveText(sentence, { useInnerText: true });
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const hidden = page.locator(`#${id} ${content}`).first();
    await expect(hidden).toBeHidden();
    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(hidden).toBeVisible();
  }
});

test('in-page links land below the sticky header', async ({ page }) => {
  for (const id of ['what', 'how', 'architecture', 'facts', 'links']) {
    await page.goto(`/#${id}`);
    const gap = await page.evaluate(
      (target) => document.querySelector(`#${target} h2`)!.getBoundingClientRect().top - document.querySelector('header')!.getBoundingClientRect().bottom,
      id,
    );
    expect(gap, id).toBeGreaterThanOrEqual(0);
  }
});

test('hero: primary action opens the 3D view, media labelled as simulation', async ({ page }) => {
  await expect(page.getByTestId('hero-viewer')).toHaveAttribute('href', 'http://localhost:5174/?theme=system&lang=id');
  await expect(page.getByTestId('hero-viewer')).toHaveText(t('id', 'hero.primary'), { useInnerText: true });
  await expect(page.locator('.hero .sim-chip')).toHaveText(t('id', 'hero.chip'), { useInnerText: true });
  await expect(page.locator('.hero img:visible')).toHaveAttribute('alt', t('id', 'hero.still.alt'));
  await pick(page, 'lang', 'English');
  await expect(page.getByTestId('hero-viewer')).toHaveText(t('en', 'hero.primary'), { useInnerText: true });
  await expect(page.locator('.hero img:visible')).toHaveAttribute('alt', t('en', 'hero.still.alt'));
});

test('story: the chapters in the order of the bundle, the clock shows WIB time', async ({ page }) => {
  expect(await page.locator('#what .chapter').evaluateAll((all) => all.map((c) => c.getAttribute('aria-labelledby')))).toEqual(story_order.map((id) => `story-${id}`));
  await expect(page.locator('[data-wib-clock] time')).toHaveText(/^\d{2}\.\d{2}\.\d{2}$/);
  // The four pictures of Entrance A show streets from OpenStreetMap (ODbL).
  await expect(page.locator('.daylight + .map-credit a[href="https://www.openstreetmap.org/copyright"]')).toHaveText(t('id', 'map.credit'), { useInnerText: true });
  await pick(page, 'lang', 'English');
  await expect(page.locator('[data-wib-clock] time')).toHaveText(/^\d{2}:\d{2}:\d{2}$/);
});

// Decision 140: the hero follows the theme; only the active still and clip are fetched, and a change swaps both.
for (const [theme, width, clip] of [
  ['light', 1440, 'hero-light-1600.mp4'],
  ['dark', 1440, 'hero-dark-1600.mp4'],
  ['dark', 390, 'hero-dark-1080.mp4'],
] as const) {
  test(`hero: ${theme} at ${width} px loads only its own still and clip`, async ({ context }) => {
    const page = await context.newPage();
    await page.setViewportSize({ width, height: 844 });
    const fetched: string[] = [];
    page.on('request', (r) => {
      const m = /\/(hero-(?:light|dark))[.-]/.exec(r.url());
      if (m) fetched.push(r.url().includes('.mp4') ? r.url().split('/').pop()! : m[1]!);
    });
    await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
    await page.goto('/');
    const video = page.locator('.media video');
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused)).toBe(true);
    expect(await video.evaluate((v: HTMLVideoElement) => v.src)).toContain(clip);
    const still = page.locator('.hero img:visible');
    await expect(still).toHaveCount(1);
    expect(await page.locator('.hero img').evaluateAll((all) => all.map((i) => (i as HTMLImageElement).loading))).toEqual(theme === 'light' ? ['eager', 'lazy'] : ['lazy', 'eager']);
    await expect.poll(() => still.evaluate((i: HTMLImageElement) => i.currentSrc)).toContain(`hero-${theme}`);
    expect(new Set(fetched.map((f) => f.replace(/-(1600|1080)\.mp4$/, '')))).toEqual(new Set([`hero-${theme}`]));
  });
}

test('hero: a theme change swaps the clip and keeps it playing', async ({ page }) => {
  const video = page.locator('.media video');
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused)).toBe(true);
  await pick(page, 'theme', 'Gelap');
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.src)).toContain('hero-dark-');
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused)).toBe(true);
  await expect(page.locator('.hero img:visible')).toHaveCount(1);
  await expect.poll(() => page.locator('.hero img:visible').evaluate((i: HTMLImageElement) => i.currentSrc)).toContain('hero-dark');
});

test('hero video plays muted and can be paused', async ({ page }) => {
  const video = page.locator('.media video');
  await expect(video).toHaveJSProperty('muted', true);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused)).toBe(true);
  await page.getByRole('button', { name: t('id', 'hero.pause') }).click();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await expect(page.getByRole('button', { name: t('id', 'hero.play') })).toBeVisible();
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('shows the still, no autoplay, nothing clipped', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).not.toHaveClass(/motion/);
    await expect(page.getByRole('button', { name: t('id', 'hero.play') })).toBeVisible();
    expect(await page.locator('.media video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
    const clips = await page.locator('[data-reveal]').evaluateAll((els) => els.map((el) => getComputedStyle(el).clipPath));
    expect(new Set(clips)).toEqual(new Set(['none']));
  });
});

test('a picture reveals when a jump lands past its top edge', async ({ page }) => {
  const shot = page.getByTestId('shot-dashboard');
  await shot.evaluate((el) => scrollTo({ top: el.getBoundingClientRect().top + scrollY + 60, behavior: 'instant' }));
  await expect(shot).toHaveClass(/\bin\b/);
});

// Decision 454: the title on two lines, the clip and the whole chart are the first screen of a desktop.
for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
]) {
  for (const lang of ['id', 'en'] as const) {
    test(`first screen holds title, actions, clip and chart ${viewport.width}x${viewport.height} ${lang}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(HOME[lang]);
      // As hosted, without the paragraph about a local computer; and with texts of our own, so a publish cannot turn this red.
      await page.locator('.hero').evaluate((hero) => {
        hero.querySelector('.local')?.remove();
        hero.querySelector('h1')!.textContent = 'Stasiun Bundaran\u00a0HI, disimulasikan dalam 3D';
        hero.querySelector('.lede')!.textContent = 'Satu simulasi menggerakkan kereta dan penumpang. '.repeat(3);
      });
      await page.evaluate(() => document.fonts.ready);
      const lines = await page.locator('.hero h1').evaluate((el) => {
        const text = document.createRange();
        text.selectNodeContents(el);
        return new Set([...text.getClientRects()].map((r) => Math.round(r.top))).size;
      });
      expect(lines).toBeLessThanOrEqual(2);
      const bar = (await page.getByTestId('disclaimer').boundingBox())!;
      const chart = (await page.locator('.graph .chart').boundingBox())!;
      const media = (await page.locator('.hero .media').boundingBox())!;
      expect(chart.y + chart.height).toBeLessThanOrEqual(bar.y);
      expect([media.x, media.width]).toEqual([chart.x, chart.width]);
      expect(media.height).toBeGreaterThan(300);
    });
  }
}

test('English changes section titles and facts text', async ({ page }) => {
  await expect(page.locator('#what h2')).toHaveText(t('id', 'what.title'), {
    useInnerText: true,
  });
  await pick(page, 'lang', 'English');
  await expect(page.locator('#what h2')).toHaveText(t('en', 'what.title'), {
    useInnerText: true,
  });
  await expect(page.locator('#architecture h2')).toHaveText(t('en', 'architecture.title'), {
    useInnerText: true,
  });
  await expect(page.locator('#facts h2')).toHaveText(t('en', 'facts.title'), { useInnerText: true });
  await expect(page.getByTestId('arch-diagram')).toHaveAttribute('aria-label', /Architecture diagram/);
});

for (const width of [1280, 768, 390, 320]) {
  test(`no horizontal overflow at ${width} px, in both languages`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const lang of ['Bahasa Indonesia', 'English']) {
      await pick(page, 'lang', lang);
      const overflow = await page.evaluate(() => {
        const header = document.querySelector('.header')!;
        return [document.documentElement.scrollWidth - window.innerWidth, header.scrollWidth - header.clientWidth];
      });
      expect(overflow, lang).toEqual([0, 0]);
    }
  });
}

// Around every header breakpoint (600, 1080, 1400), plus widths where the Indonesian row used to overflow.
for (const lang of ['id', 'en'] as const) {
  test(`header controls stay whole and apart at the critical widths, ${lang}`, async ({ page }) => {
    await page.goto(HOME[lang]);
    for (const width of [599, 600, 604, 605, 639, 640, 900, 916, 917, 959, 960, 1079, 1080, 1199, 1399, 1400]) {
      await page.setViewportSize({ width, height: 800 });
      const problems = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll('.brand, .header-control')]
          .map((el) => el.getBoundingClientRect())
          .filter((b) => b.width > 0);
        return boxes.filter((b, i) => b.right > document.documentElement.clientWidth || (i > 0 && b.left < boxes[i - 1]!.right)).length;
      });
      expect(problems, `${width} px`).toBe(0);
    }
  });
}

test('the row leaves Indonesian labels 25 % to grow at its narrowest', async ({ page }) => {
  await page.setViewportSize({ width: 1080, height: 800 });
  const { gap, labels } = await page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    const width = (el: Element) => {
      const text = document.createRange();
      text.selectNodeContents(el);
      return text.getBoundingClientRect().width;
    };
    return {
      gap: box('.header-tools-wrap').left - box('.brand').right,
      labels: [...document.querySelectorAll('.app-nav a, .lang-button .current')].map(width).filter((w) => w > 1),
    };
  });
  expect(labels).toHaveLength(shown(navbar).length + 1);
  expect(gap).toBeGreaterThanOrEqual(labels.reduce((a, b) => a + b, 0) / 4);
});

for (const lang of ['id', 'en'] as const) {
  test(`text lines hold at most 72 characters, ${lang}`, async ({ page }) => {
    for (const path of [HOME[lang], '/no-such-page']) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const long = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('main p')].flatMap((p) => {
          const lines = new Map<number, string>();
          const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            [...node.textContent!].forEach((char, i) => {
              const range = document.createRange();
              range.setStart(node, i);
              range.setEnd(node, i + 1);
              const rect = range.getClientRects()[0];
              if (rect?.width) lines.set(Math.round(rect.bottom), (lines.get(Math.round(rect.bottom)) ?? '') + char);
            });
          }
          return [...lines.values()].filter((line) => line.trim().length > 72);
        }),
      );
      expect(long, path).toEqual([]);
    }
  });
}

for (const path of ['/no-such-page', '/en/no-such-page']) {
  test(`404 page at ${path}: both languages at once, both disclaimers without scrolling, and a way home in each`, async ({ page }) => {
    for (const viewport of [{ width: 1280, height: 800 }, { width: 360, height: 740 }]) {
      await page.setViewportSize(viewport);
      const response = await page.goto(path);
      expect(response!.status()).toBe(404);
      await expect(page).toHaveTitle(`${t('id', 'notFound.title')} / ${t('en', 'notFound.title')}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('id', 'notFound.title'));
      await expect(page.locator('main [lang=en]').getByRole('heading', { level: 2 })).toHaveText(t('en', 'notFound.title'));
      await expect(page.getByTestId('disclaimer').getByText(DISCLAIMER_ID)).toBeInViewport({ ratio: 1 });
      await expect(page.locator('main').getByText(DISCLAIMER_EN)).toBeInViewport({ ratio: 1 });
    }
    for (const lang of ['id', 'en'] as const) {
      await page.goto(path);
      await page.locator('main').getByRole('link', { name: t(lang, 'notFound.home') }).click();
      await page.waitForURL((url) => url.pathname === HOME[lang]);
      await expect(page.locator('#facts')).toBeVisible();
    }
  });
}

test('phone targets are at least 44 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openTools(page);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a, button')]
      .filter((el) => el.getClientRects().length > 0 && !el.closest('.skip-link'))
      .map((el) => ({ text: el.innerText.trim(), box: el.getBoundingClientRect() }))
      .filter(({ box }) => box.width < 44 || box.height < 44)
      .map(({ text, box }) => `${text} ${box.width}x${box.height}`),
  );
  expect(small).toEqual([]);
});

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
]) {
  for (const lang of ['id', 'en'] as const) {
    test.describe(`architecture diagram legibility ${viewport.width}x${viewport.height} ${lang}`, () => {
      test.use({ viewport });

      test.beforeEach(async ({ page }) => {
        await page.goto(HOME[lang]);
      });

      test('text renders at 12 px or larger and labels do not collide', async ({ page }) => {
        const result = await page.evaluate(() => {
          const svg = document.querySelector<SVGSVGElement>('[data-testid=arch-diagram]')!;
          const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
          const visible = [...svg.querySelectorAll('text, .words > span')].filter(
            (el) => el.getClientRects().length > 0,
          );
          const sizes = visible.map((el) => parseFloat(getComputedStyle(el).fontSize) * scale);
          const box = (el: Element) => el.getBoundingClientRect();
          const hit = (a: DOMRect, b: DOMRect) =>
            a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
          // The Caddy label counts too: no line may cross it (batch 19).
          const labels = visible.filter((el) => el.classList.contains('edge-label') || el.closest('.band'));
          const overlaps: string[] = [];
          labels.forEach((a, i) => {
            labels.slice(i + 1).forEach((b) => {
              if (hit(box(a), box(b))) overlaps.push(`${a.textContent} x ${b.textContent}`);
            });
            svg.querySelectorAll('.box').forEach((n) => {
              if (hit(box(a), box(n))) overlaps.push(`${a.textContent} x node`);
            });
            const own = a.closest('.edge');
            svg.querySelectorAll<SVGPolylineElement>('.edge .line').forEach((l) => {
              if (l.closest('.edge') === own) return;
              const m = l.getScreenCTM()!;
              const r = box(a);
              const length = l.getTotalLength();
              // Every 2 units, so a short label on a long line is not stepped over.
              const crosses = Array.from({ length: Math.ceil(length / 2) + 1 }, (_, k) => Math.min(k * 2, length)).some((at) => {
                const { x, y } = l.getPointAtLength(at).matrixTransform(m);
                return x > r.left && x < r.right && y > r.top && y < r.bottom;
              });
              if (crosses) overlaps.push(`${a.textContent} x line ${l.closest('.edge')!.getAttribute('data-from')}-${l.closest('.edge')!.getAttribute('data-to')}`);
            });
          });
          const boxes = [...svg.querySelectorAll<SVGRectElement>('.box')].map((b) => b.getBBox());
          svg.querySelectorAll<SVGPolylineElement>('.edge .line').forEach((l) => {
            const points = Array.from({ length: 81 }, (_, k) => l.getPointAtLength((k / 80) * l.getTotalLength()));
            if (points.some((p) => boxes.some((b) => p.x > b.x && p.x < b.x + b.width && p.y > b.y && p.y < b.y + b.height))) {
              overlaps.push(`line ${l.closest('.edge')!.getAttribute('data-from')}-${l.closest('.edge')!.getAttribute('data-to')} x node`);
            }
          });
          return { count: visible.length, min: Math.min(...sizes), overlaps };
        });
        expect(result.count).toBeGreaterThan(20);
        expect(result.min).toBeGreaterThanOrEqual(12);
        expect(result.overlaps).toEqual([]);
      });
    });
  }
}

// The shapes keep the colours of the theme there, so the words in them must too.
test('in forced colours the names in the diagram keep the colours of the drawing', async ({ page }) => {
  await setPrefs(page, 'theme=light&lang=id');
  await page.goto('/');
  const colours = () => page.locator('.words > span').evaluateAll((words) => words.map((el) => getComputedStyle(el).color));
  const usual = await colours();
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  expect(await colours()).toEqual(usual);
});

// Decision 401: the release poll runs on the inner network, so cms -> web never crosses the Caddy band.
for (const [width, id] of [
  [1280, 'arch-diagram'],
  [390, 'arch-diagram-tall'],
] as const) {
  test(`release line stays clear of the Caddy band at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const svg = page.getByTestId(id);
    await expect(svg).toBeVisible();
    const inside = await svg.evaluate((el: SVGSVGElement) => {
      const band = el.querySelector<SVGRectElement>('.band rect')!.getBBox();
      const line = el.querySelector<SVGPolylineElement>('[data-from=cms][data-to=web] .line')!;
      const length = line.getTotalLength();
      return Array.from({ length: Math.ceil(length) + 1 }, (_, k) => line.getPointAtLength(Math.min(k, length))).filter(
        (p) => p.x >= band.x && p.x <= band.x + band.width && p.y >= band.y && p.y <= band.y + band.height,
      ).length;
    });
    expect(inside).toBe(0);
  });
}

for (const viewport of [
  { width: 720, height: 800 },
  { width: 390, height: 844 },
]) {
  test.describe(`architecture diagram ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test('stacks into the tall layout with numbered edges, text 12 px or larger', async ({ page }) => {
      await expect(page.getByTestId('arch-diagram')).toBeHidden();
      const svg = page.getByTestId('arch-diagram-tall');
      await expect(svg).toBeVisible();
      const { scale, fits } = await svg.evaluate((el: SVGSVGElement) => {
        const r = el.getBoundingClientRect();
        return { scale: r.width / el.viewBox.baseVal.width, fits: r.right <= document.documentElement.clientWidth };
      });
      expect(scale).toBeGreaterThanOrEqual(1);
      expect(fits).toBe(true);
      await expect(svg.locator('.badge')).toHaveCount(25);
    });
  });
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  for (const lang of ['id', 'en'] as const) {
    test.describe(`occupancy graph ${viewport.width}x${viewport.height} ${lang}`, () => {
      test.use({ viewport });

      test('no label or block leaves its plot box or is cut, while and after it reveals', async ({ page }) => {
        await page.goto(HOME[lang]);
        const graph = page.locator('.graph');
        await graph.scrollIntoViewIfNeeded();
        const cut = () =>
          graph.evaluate((g) =>
            [...g.querySelectorAll<HTMLElement>('.lane, .gaps')].flatMap((plot) => {
              const box = plot.getBoundingClientRect();
              const clipped = getComputedStyle(plot).clipPath !== 'none' ? [`clip-path on ${plot.className}`] : [];
              return [
                ...clipped,
                ...[...plot.children]
                  .filter((el) => el.getClientRects().length > 0)
                  .filter((el) => {
                    const r = el.getBoundingClientRect();
                    return r.left < box.left - 0.5 || r.right > box.right + 0.5 || el.scrollWidth > el.clientWidth + 1;
                  })
                  .map((el) => (el as HTMLElement).innerText),
              ];
            }),
          );
        expect(await cut()).toEqual([]);
        await expect(graph).toHaveClass(/in/);
        await expect.poll(() => graph.locator('.block').last().evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
        expect(await cut()).toEqual([]);
      });
    });
  }
}

test.describe('tall architecture diagram 390x844', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('lines and arrowheads clear the boxes and no badge hides most of its line', async ({ page }) => {
    const problems = await page.getByTestId('arch-diagram-tall').evaluate((svg: SVGSVGElement) => {
      const boxes = [...svg.querySelectorAll<SVGRectElement>('.box')].map((b) => b.getBBox());
      return [...svg.querySelectorAll<SVGGElement>('.edge')].flatMap((edge, i) => {
        const line = edge.querySelector<SVGPolylineElement>('.line')!;
        const c = edge.querySelector<SVGCircleElement>('.badge circle')!;
        const [cx, cy, r] = [c.cx, c.cy, c.r].map((a) => a.baseVal.value) as [number, number, number];
        const length = line.getTotalLength();
        const points = Array.from({ length: 41 }, (_, k) => line.getPointAtLength((k / 40) * length));
        // The arrowhead tip reaches ~1.2 px past the line end; keep at least 2 px of air beyond that.
        const inside = points.some((p) => boxes.some((b) => p.x > b.x - 3 && p.x < b.x + b.width + 3 && p.y > b.y - 3 && p.y < b.y + b.height + 3));
        const hidden = points.filter((p) => Math.hypot(p.x - cx, p.y - cy) < r + 1).length;
        return [...(inside ? [`edge ${i + 1} touches a box`] : []), ...(hidden > 20 ? [`edge ${i + 1} hidden by its badge`] : [])];
      });
    });
    expect(problems).toEqual([]);
  });

  test('no two badges overlap', async ({ page }) => {
    const overlaps = await page.getByTestId('arch-diagram-tall').evaluate((svg) => {
      const badges = [...svg.querySelectorAll<SVGCircleElement>('.badge circle')].map((c) => [c.cx.baseVal.value, c.cy.baseVal.value] as const);
      return badges.flatMap(([ax, ay], i) => badges.flatMap(([bx, by], j) => (j > i && Math.hypot(ax - bx, ay - by) < 20 ? [`${i + 1} x ${j + 1}`] : [])));
    });
    expect(overlaps).toEqual([]);
  });
});

// Decision 140: the dashboard pictures follow the theme and language; only the active variant is fetched.
for (const viewport of [
  { width: 1440, height: 900, crop: '' },
  { width: 390, height: 844, crop: '-phone' },
]) {
  for (const [theme, lang] of [
    ['light', 'id'],
    ['dark', 'en'],
  ] as const) {
    test(`dashboard pictures: ${theme} ${lang} at ${viewport.width} px, one variant loaded`, async ({ context }) => {
      // A fresh page: the one opened by beforeEach would fetch its own (light, id) pictures.
      const page = await context.newPage();
      await page.setViewportSize(viewport);
      const fetched: string[] = [];
      page.on('request', (r) => {
        const m = /\/(incident|dashboard)(-phone)?-(light|dark)-(id|en)\./.exec(r.url());
        if (m) fetched.push(m.slice(1).join(''));
      });
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.goto(HOME[lang]);
      for (const shot of ['incident', 'dashboard']) {
        const figure = page.getByTestId(`shot-${shot}`);
        await figure.scrollIntoViewIfNeeded();
        const img = figure.locator('img:visible');
        await expect(img).toHaveCount(1);
        await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
        expect(await img.evaluate((i: HTMLImageElement) => i.currentSrc)).toContain(`${shot}${viewport.crop}-${theme}-${lang}`);
      }
      expect(new Set(fetched)).toEqual(new Set([`incident${viewport.crop}${theme}${lang}`, `dashboard${viewport.crop}${theme}${lang}`]));
    });
  }
}

test('dashboard pictures follow a theme and language change', async ({ page }) => {
  const img = page.getByTestId('shot-incident').locator('img:visible');
  await page.getByTestId('shot-incident').scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.currentSrc)).toContain('incident-light-id');
  await pick(page, 'theme', 'Gelap');
  await pick(page, 'lang', 'English');
  await page.getByTestId('shot-incident').scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.currentSrc)).toContain('incident-dark-en');
});
