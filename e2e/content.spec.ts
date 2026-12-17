import { expect, test } from '@playwright/test';
import { openTools, pick, setLang, skipSplash } from './helpers';

test.beforeEach(async ({ page }) => {
  await skipSplash(page);
  await page.goto('/');
});

test('all landing sections are present', async ({ page }) => {
  for (const id of ['what', 'why', 'how', 'architecture', 'facts', 'links']) {
    await expect(page.locator(`#${id}`), id).toBeVisible();
  }
});

test('app links use the local defaults and open in the same tab', async ({ page }) => {
  const expected = {
    'link-dashboard': 'http://localhost:5173',
    'link-viewer': 'http://localhost:5174',
    'link-api-docs': 'http://localhost:4322',
  };
  for (const [testid, href] of Object.entries(expected)) {
    const link = page.getByTestId(testid);
    await expect(link).toHaveAttribute('href', href);
    await expect(link).not.toHaveAttribute('target', /.+/);
  }
});

test('3D viewer is the first and only primary app link', async ({ page }) => {
  const cards = page.locator('#links .card');
  await expect(cards.first()).toHaveAttribute('data-testid', 'link-viewer');
  await expect(page.locator('#links .card.primary')).toHaveCount(1);
  await expect(page.getByTestId('link-viewer')).toHaveCSS('background-color', 'rgb(8, 106, 113)');
});

test('footer links the apps, the source repo and the licences', async ({ page }) => {
  const footer = page.locator('footer');
  for (const href of ['http://localhost:5174', 'http://localhost:5173', 'http://localhost:4322']) {
    await expect(footer.locator(`a[href="${href}"]`)).toHaveCount(1);
  }
  await expect(footer.getByRole('link', { name: 'Kode sumber' })).toHaveAttribute('href', 'https://github.com/mrt3d-sim/web');
  await expect(footer.getByRole('link', { name: /Lisensi/ })).toHaveAttribute('href', /\/blob\/main\/README\.md#licence$/);
});

test('no raw URL is printed on the page', async ({ page }) => {
  for (const lang of ['Bahasa Indonesia', 'English']) {
    await pick(page, 'lang', lang);
    await expect(page.locator('body')).not.toContainText(/https?:\/\/|localhost/);
  }
});

test('architecture diagram has 8 nodes, a labelled role and a flow list', async ({ page }) => {
  const diagram = page.getByTestId('arch-diagram');
  await expect(diagram).toHaveAttribute('role', 'img');
  await expect(diagram).toHaveAttribute('aria-label', /Diagram arsitektur/);
  await expect(page.getByTestId('arch-node')).toHaveCount(8);
  await expect(page.getByTestId('arch-flow').locator('li')).toHaveCount(12);
});

test('every station fact row has a public source and its accessed date, in both languages', async ({ page }) => {
  const rows = page.locator('#facts [data-testid=fact-row]');
  expect(await rows.count()).toBeGreaterThanOrEqual(10);
  for (const [lang, date] of [
    ['Bahasa Indonesia', /diakses 17 Des 2026/],
    ['English', /accessed 17 Dec 2026/],
  ] as const) {
    await pick(page, 'lang', lang);
    for (const row of await rows.all()) {
      await expect(row.locator('a')).toHaveAttribute('href', /^https:\/\/(www\.jakartamrt\.co\.id\/layanan-pelanggan\/stasiun\/bundaran-hi-bank-jakarta|bisnis\.jakartamrt\.co\.id\/location\/details\/12)$/);
      await expect(row.locator('.source')).toHaveText(date, { useInnerText: true });
    }
  }
  await expect(page.locator('#facts')).not.toContainText(/metromini|tentang stasiun/i);
  for (const row of await rows.all()) await expect(row).not.toContainText(/300|33[.,]8/);
});

test('depths are shown with the finished-floor assumption', async ({ page }) => {
  for (const [fact, value] of [
    ['concourse-depth', 'Sekitar 10 m di bawah jalan'],
    ['platform-depth', 'Sekitar 18 m di bawah jalan'],
  ] as const) {
    const row = page.locator(`[data-fact=${fact}]`);
    await expect(row.getByText(value)).toBeVisible();
    await expect(row.getByText('Asumsi: diukur sampai permukaan lantai jadi.')).toBeVisible();
  }
});

test('in-page links land below the sticky header', async ({ page }) => {
  for (const id of ['how', 'architecture', 'facts']) {
    await page.locator(`.jump a[href="#${id}"]`).click();
    const gap = await page.evaluate(
      (target) => document.querySelector(`#${target} h2`)!.getBoundingClientRect().top - document.querySelector('header')!.getBoundingClientRect().bottom,
      id,
    );
    expect(gap, id).toBeGreaterThanOrEqual(0);
  }
});

test('English changes section titles and facts text', async ({ page }) => {
  await expect(page.locator('#what h2')).toHaveText('Apa ini', {
    useInnerText: true,
  });
  await pick(page, 'lang', 'English');
  await expect(page.locator('#what h2')).toHaveText('What it is', {
    useInnerText: true,
  });
  await expect(page.locator('#architecture h2')).toHaveText('Architecture', {
    useInnerText: true,
  });
  await expect(page.locator('#facts h2')).toHaveText('Bundaran HI Bank Jakarta station facts', { useInnerText: true });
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
    await setLang(page, lang);
    await page.goto('/');
    for (const width of [599, 600, 604, 605, 639, 640, 900, 916, 917, 959, 960, 1079, 1080, 1199, 1399, 1400]) {
      await page.setViewportSize({ width, height: 800 });
      const problems = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll('.brand, .station-chip, .header-control')]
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
    const visible = [...document.querySelectorAll('.station-name, .app-nav a > span, .lang-button .current')];
    return {
      gap: box('.header-tools-wrap').left - box('.station-chip').right,
      labels: visible.map((el) => el.getBoundingClientRect().width).filter((w) => w > 1),
    };
  });
  expect(labels).toHaveLength(5);
  expect(gap).toBeGreaterThanOrEqual(labels.reduce((a, b) => a + b, 0) / 4);
});

for (const lang of ['id', 'en'] as const) {
  test(`text lines hold at most 72 characters, ${lang}`, async ({ page }) => {
    await setLang(page, lang);
    for (const path of ['/', '/no-such-page']) {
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

test('404 page: header, disclaimer, both languages and a way home', async ({ page }) => {
  const response = await page.goto('/no-such-page');
  expect(response!.status()).toBe(404);
  await expect(page).toHaveTitle('Halaman tidak ditemukan');
  await expect(page.getByTestId('disclaimer')).toBeInViewport({ ratio: 1 });
  await pick(page, 'lang', 'English');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found', { useInnerText: true });
  await page.getByRole('link', { name: 'Go to the home page' }).click();
  await expect(page.locator('#facts')).toBeVisible();
});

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
        await page.addInitScript((l) => localStorage.setItem('lang', l), lang);
        await page.goto('/');
      });

      test('text renders at 12 px or larger and labels do not collide', async ({ page }) => {
        const result = await page.evaluate(() => {
          const svg = document.querySelector<SVGSVGElement>('[data-testid=arch-diagram]')!;
          const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
          const visible = [...svg.querySelectorAll<SVGTextElement>('text')].filter(
            (el) => el.getClientRects().length > 0,
          );
          const sizes = visible.map((el) => parseFloat(getComputedStyle(el).fontSize) * scale);
          const box = (el: Element) => el.getBoundingClientRect();
          const hit = (a: DOMRect, b: DOMRect) =>
            a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
          const labels = visible.filter((el) => el.classList.contains('edge-label'));
          const overlaps: string[] = [];
          labels.forEach((a, i) => {
            labels.slice(i + 1).forEach((b) => {
              if (hit(box(a), box(b))) overlaps.push(`${a.textContent} x ${b.textContent}`);
            });
            svg.querySelectorAll('.box').forEach((n) => {
              if (hit(box(a), box(n))) overlaps.push(`${a.textContent} x node`);
            });
            const own = a.closest('.edge');
            svg.querySelectorAll<SVGLineElement>('.edge .line').forEach((l) => {
              if (l.closest('.edge') === own) return;
              const m = l.getScreenCTM()!;
              const p = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(m);
              const p1 = p(l.x1.baseVal.value, l.y1.baseVal.value);
              const p2 = p(l.x2.baseVal.value, l.y2.baseVal.value);
              const r = box(a);
              const crosses = Array.from({ length: 41 }, (_, k) => k / 40).some((t) => {
                const x = p1.x + (p2.x - p1.x) * t;
                const y = p1.y + (p2.y - p1.y) * t;
                return x > r.left && x < r.right && y > r.top && y < r.bottom;
              });
              if (crosses) overlaps.push(`${a.textContent} x line ${l.closest('.edge')!.getAttribute('data-from')}-${l.closest('.edge')!.getAttribute('data-to')}`);
            });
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

for (const viewport of [
  { width: 720, height: 800 },
  { width: 390, height: 844 },
]) {
  test.describe(`architecture diagram ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test('scrolls sideways instead of shrinking text below 12 px', async ({ page }) => {
      const svg = page.getByTestId('arch-diagram');
      const scale = await svg.evaluate(
        (el: SVGSVGElement) => el.getBoundingClientRect().width / el.viewBox.baseVal.width,
      );
      expect(scale).toBeGreaterThanOrEqual(1);
      const scroller = page.locator('#architecture div[role=region]');
      await expect(scroller).toHaveAttribute('tabindex', '0');
      const canScroll = await scroller.evaluate((el) => el.scrollWidth > el.clientWidth);
      expect(canScroll).toBe(true);
    });
  });
}
