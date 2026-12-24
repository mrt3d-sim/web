import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DISCUSSIONS } from '../src/config/links';
import { PAGES, type PageKey } from '../src/i18n/addresses';
import { t } from '../src/i18n/catalog';
import { LANGS } from '../src/i18n/lang';
import { setPrefs } from './helpers';

const band = '.call';
/** The band of the 404 page speaks Indonesian; the English form has a link in the text of that page. */
const ASKING = [
  ...(Object.keys(PAGES) as PageKey[]).filter((key) => key !== 'feedback').flatMap((key) => LANGS.map((lang) => [PAGES[key][lang], lang] as const)),
  ['/no-such-page', 'id'] as const,
];

for (const [address, lang] of ASKING) {
  test(`${address} asks for feedback above the footer, whole from 320 to 1440 px, also with the largest text`, async ({ page }) => {
    for (const text of ['', 'larger']) {
      await setPrefs(page, `text=${text}`);
      await page.goto(address);
      const call = page.getByRole('region', { name: t(lang, 'feedback.call.title') });
      await expect(call).toHaveCount(1);
      await expect(call.getByRole('link', { name: t(lang, 'feedback.title'), exact: true })).toHaveAttribute('href', PAGES.feedback[lang]);
      await expect(call.getByRole('link', { name: t(lang, 'feedback.call.discuss'), exact: true })).toHaveAttribute('href', DISCUSSIONS);
      for (const width of [320, 390, 600, 899, 900, 1280, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        const seen = await call.evaluate((el) => {
          const sheet = el.firstElementChild!.getBoundingClientRect();
          const inside = (r: DOMRect) => r.left >= sheet.left && r.right <= sheet.right && r.top >= sheet.top && r.bottom <= sheet.bottom;
          const words = (node: Element) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return range.getBoundingClientRect();
          };
          const buttons = [...el.querySelectorAll('a')];
          return {
            page: document.documentElement.scrollWidth - innerWidth,
            // Nothing leaves the band, and no label its button.
            out: [...el.querySelectorAll('h2, p, a')].filter((node) => !inside(node.getBoundingClientRect()) || !inside(words(node))).map((node) => node.textContent),
            cut: buttons.filter((a) => words(a).left < a.getBoundingClientRect().left || words(a).right > a.getBoundingClientRect().right || words(a).height > a.clientHeight).map((a) => a.textContent),
            small: buttons.filter((a) => a.getBoundingClientRect().height < 44).length,
            icons: buttons.filter((a) => a.querySelector('svg')).length,
            // One of them is the primary one, and no line of the paper runs through the words of either.
            grounds: new Set(buttons.map((a) => getComputedStyle(a).backgroundColor).filter((ground) => ground !== 'rgba(0, 0, 0, 0)')).size,
            footer: el.nextElementSibling!.tagName,
          };
        });
        expect(seen, `${width} px, text=${text}`).toEqual({ page: 0, out: [], cut: [], small: 0, icons: 2, grounds: 2, footer: 'FOOTER' });
      }
    }
  });
}

test('the feedback page does not ask for what it is there for', async ({ page }) => {
  for (const lang of LANGS) {
    await page.goto(PAGES.feedback[lang]);
    await expect(page.locator('footer')).toBeVisible();
    await expect(page.locator(band)).toHaveCount(0);
  }
});

/** The lines of the graph paper, and the border that stands in for them. */
const edge = (page: Page) =>
  page.locator('.sheet').evaluate((el) => ({ lines: getComputedStyle(el, '::before').content !== 'none', border: getComputedStyle(el).borderTopColor !== 'rgba(0, 0, 0, 0)' }));

test('in forced colours the band has a border instead of its ground and its lines', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/no-such-page');
  expect(await edge(page)).toEqual({ lines: false, border: true });
});

// The other pages have their own, for the whole page.
for (const cookie of ['theme=light', 'theme=dark', 'theme=light&contrast=more', 'theme=dark&contrast=more']) {
  test(`axe finds no WCAG A/AA violations at the end of the 404 page: ${cookie}`, async ({ page }) => {
    await setPrefs(page, cookie);
    await page.goto('/no-such-page');
    const { violations } = await new AxeBuilder({ page })
      .include(band)
      .include('footer')
      .options({ rules: { 'color-contrast-enhanced': { enabled: cookie.includes('contrast=more') } } })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    const isMore = cookie.includes('contrast=more');
    expect(await edge(page)).toEqual({ lines: !isMore, border: isMore });
  });
}
