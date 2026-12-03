import { expect, test } from '@playwright/test';
import { skipSplash } from './helpers';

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
  await expect(page.getByTestId('link-viewer')).toHaveCSS('background-color', 'rgb(0, 85, 184)');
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
  for (const lang of ['ID', 'EN']) {
    await page.getByRole('radio', { name: lang === 'ID' ? 'Bahasa Indonesia' : 'English' }).click();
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

test('every station fact row has a public MRT Jakarta source and accessed date', async ({ page }) => {
  const rows = page.locator('#facts [data-testid=fact-row]');
  expect(await rows.count()).toBeGreaterThanOrEqual(10);
  for (const row of await rows.all()) {
    await expect(row.locator('a[href^="https://www.jakartamrt.co.id/"]')).toHaveCount(1);
    await expect(row).not.toContainText('Diakses');
  }
  await expect(page.getByTestId('facts-accessed')).toHaveText(
    'Diakses 19 Nov 2026 · dicatat pemilik dari halaman publik',
    { useInnerText: true },
  );
  await expect(page.locator('#facts')).not.toContainText(/metromini|tentang stasiun/i);
});

test('facts show the accessed date in English too', async ({ page }) => {
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByTestId('facts-accessed')).toHaveText('Accessed 19 Nov 2026 · owner capture of the public page', {
    useInnerText: true,
  });
  for (const row of await page.locator('#facts [data-testid=fact-row]').all()) {
    await expect(row.locator('a[href^="https://www.jakartamrt.co.id/"]')).toHaveCount(1);
  }
});

test('English toggle changes section titles and facts text', async ({ page }) => {
  await expect(page.locator('#what h2')).toHaveText('Apa ini', {
    useInnerText: true,
  });
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.locator('#what h2')).toHaveText('What it is', {
    useInnerText: true,
  });
  await expect(page.locator('#architecture h2')).toHaveText('Architecture', {
    useInnerText: true,
  });
  await expect(page.locator('#facts')).toContainText('owner capture of the public page');
  await expect(page.getByTestId('arch-diagram')).toHaveAttribute('aria-label', /Architecture diagram/);
});

test('page has no horizontal overflow', async ({ page }) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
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
