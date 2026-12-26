import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readLinks } from '../src/config/links';
import { footer, pages } from '../src/content/content';
import { BUILT, PAGES } from '../src/i18n/addresses';
import { t } from '../src/i18n/catalog';
import { LANGS } from '../src/i18n/lang';
import { openTools, prefs, setPrefs } from './helpers';

// WCAG 1.4.12: what a reader's own style sheet may ask for.
const SPACED = '* { letter-spacing: 0.12em !important; word-spacing: 0.16em !important; line-height: 1.5 !important } p { margin-bottom: 2em !important }';
for (const key of BUILT) {
  for (const lang of LANGS) {
    test(`${PAGES[key][lang]}: with wider spacing of letters, words and lines it does not scroll sideways`, async ({ page }) => {
      for (const text of ['', 'larger']) {
        await setPrefs(page, `text=${text}&lang=${lang}`);
        await page.goto(PAGES[key][lang]);
        await page.addStyleTag({ content: SPACED });
        // The lists that a reader can open are the widest part of the diagram.
        await page.evaluate(() => { for (const list of document.querySelectorAll('details')) list.open = true; });
        for (const width of [320, 340, 360, 390, 430, 443, 600, 618]) {
          await page.setViewportSize({ width, height: 800 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width} px, text=${text}`).toBe(0);
        }
      }
    });
  }
}

// The same reader, on the graph, the facts, the diagram and what goes along with a report. The spacing after the last letter of a line does not count.
for (const lang of LANGS) {
  test(`with wider spacing no word is cut, leaves its box or lies over another one, ${lang}`, async ({ page }) => {
    // The form is there only while cms takes feedback.
    await page.route(`${readLinks({}).cms}/api/v1/feedback`, (route) => route.fulfill({ json: { open: true, site_key: 'test-key', rating: null, entries: [] }, headers: { 'access-control-allow-origin': '*' } }));
    await page.route('https://challenges.cloudflare.com/**', (route) => route.abort());
    for (const text of ['', 'large', 'larger']) {
      await setPrefs(page, `text=${text}&lang=${lang}`);
      for (const address of [PAGES.home[lang], `${PAGES.feedback[lang]}?app=viewer&floor=concourse&camera=12.5,3.2,-40,12.5,1.4,-52&sim_time=1766363700&version=a5b3975`]) {
        await page.goto(address);
        await page.addStyleTag({ content: SPACED });
        await page.evaluate(() => document.fonts.ready);
        if (address.includes('?')) await expect(page.locator('.along dl')).toBeVisible();
        for (const width of [320, 344, 360, 390, 430, 600, 720, 900, 1200]) {
          await page.setViewportSize({ width, height: 800 });
          const wrong = await page.evaluate(() => {
            const ink = (el: Element) => {
              const out: { left: number; right: number; top: number; bottom: number }[] = [];
              const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
              while (words.nextNode()) {
                const parent = words.currentNode.parentElement!;
                if (parent.closest('.sr-only') || !parent.checkVisibility()) continue;
                const range = document.createRange();
                range.selectNodeContents(words.currentNode);
                for (const r of range.getClientRects()) if (r.width > 1) out.push({ left: r.left, right: r.right - parseFloat(getComputedStyle(parent).letterSpacing), top: r.top + 3, bottom: r.bottom - 3 });
              }
              return out;
            };
            const beside = (el: Element, box: DOMRect) => ink(el).some((r) => r.top < box.bottom && (r.left < box.left - 0.5 || r.right > box.right + 0.5));
            const outside = (el: Element, box: DOMRect) => beside(el, box) || ink(el).some((r) => r.top < box.top || r.bottom > box.bottom);
            const over = (a: Element, b: Element) => ink(a).some((x) => ink(b).some((y) => x.right > y.left && x.left < y.right && x.bottom > y.top && x.top < y.bottom));
            const pairs = [...document.querySelectorAll('#facts .row, .along dl > div, .graph .row')].flatMap((row) => [...row.children].flatMap((a, i) => [...row.children].slice(i + 1).map((b) => [a, b] as const)));
            const times = [...document.querySelectorAll('.graph .tick')].filter((tick) => tick.checkVisibility());
            return [
              ...[...document.querySelectorAll('.graph .block > span')].filter((n) => beside(n, n.parentElement!.getBoundingClientRect())),
              ...[...document.querySelectorAll('.diagram .node')].filter((n) => n.checkVisibility() && outside(n, n.querySelector('.box')!.getBoundingClientRect())),
              ...[...document.querySelectorAll('.graph .row > :first-child')].filter((label) => label.checkVisibility() && ink(label).some((r) => r.right > label.nextElementSibling!.getBoundingClientRect().left)),
              ...pairs.filter(([a, b]) => over(a, b)).map(([a]) => a),
              ...times.filter((tick, i) => i > 0 && ink(tick)[0]!.left < ink(times[i - 1]!)[0]!.right + 4),
            ].map((el) => el.textContent!.trim());
          });
          expect(wrong, `${address} ${width} px, text=${text}`).toEqual([]);
        }
      }
    }
  });
}

// What every page of text beside the landing page has to keep.
for (const key of BUILT.filter((page) => page !== 'home')) {
  for (const lang of LANGS) {
    const address = PAGES[key][lang];

    test(`${address}: one h1, headings in order, every section named by its heading`, async ({ page }) => {
      await page.goto(address);
      const levels = await page.locator('main').evaluate((main) => [...main.querySelectorAll('h1, h2, h3, h4')].filter((h) => h.checkVisibility()).map((h) => Number(h.tagName[1])));
      expect(levels[0]).toBe(1);
      expect(levels.filter((level) => level === 1)).toHaveLength(1);
      expect(levels.filter((level, i) => i > 0 && level > levels[i - 1]! + 1)).toEqual([]);
      const nameless = await page.locator('main section').evaluateAll((sections) => sections.filter((s) => !s.querySelector(`h2#${s.getAttribute('aria-labelledby')}`)).map((s) => s.id));
      expect(nameless).toEqual([]);
    });

    test(`${address}: from 320 to 1440 px and with larger text nothing is cut off, and a line has at most 75 characters`, async ({ page }) => {
      for (const text of ['', 'larger']) {
        await setPrefs(page, `text=${text}&lang=${lang}`);
        await page.goto(address);
        for (const width of [320, 390, 640, 900, 1280, 1440]) {
          await page.setViewportSize({ width, height: 800 });
          const found = await page.evaluate(() => {
            const long: string[] = [];
            const wide: string[] = [];
            for (const el of document.querySelectorAll('main :is(p, li, blockquote, h1, h2, h3, h4, dd, dt)')) {
              if (!el.checkVisibility() || el.closest('.sr-only')) continue;
              const range = document.createRange();
              range.selectNodeContents(el);
              const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.bottom)));
              if (/^(P|LI|BLOCKQUOTE|DD)$/.test(el.tagName) && lines.size > 1 && el.textContent!.trim().length / lines.size > 75) long.push(el.textContent!.trim());
              if (range.getBoundingClientRect().right > document.documentElement.clientWidth) wide.push(el.textContent!.trim());
            }
            return { page: document.documentElement.scrollWidth - innerWidth, long, wide };
          });
          expect(found, `${width} px, text=${text}`).toEqual({ page: 0, long: [], wide: [] });
        }
      }
    });

    for (const cookie of ['theme=light', 'theme=dark', 'theme=light&contrast=more', 'theme=dark&contrast=more']) {
      test(`axe finds no WCAG A/AA violations on ${address}: ${cookie}`, async ({ page }) => {
        await setPrefs(page, `${cookie}&lang=${lang}`);
        await page.goto(address);
        // The accessibility page promises 7:1 with high contrast.
        const { violations } = await new AxeBuilder({ page })
          .options({ rules: { 'color-contrast-enhanced': { enabled: cookie.includes('contrast=more') } } })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      });
    }
  }
}

// The form of the feedback page has its own test.
for (const key of BUILT.filter((page) => page !== 'home' && page !== 'feedback')) {
  test(`${PAGES[key].id}: Tab reaches every control in order, between the header and the disclaimer`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await setPrefs(page, 'text=larger&focus=strong');
    await page.goto(PAGES[key].id);
    const controls = page.locator('main a:visible, main button:visible, main input:enabled:visible:not([type=radio]:not(:checked))');
    await page.locator('main').focus();
    for (const control of await controls.all()) {
      await page.keyboard.press('Tab');
      await expect(control).toBeFocused();
      const [box, header, bar] = [(await control.boundingBox())!, (await page.locator('.head').boundingBox())!, (await page.getByTestId('disclaimer').boundingBox())!];
      expect(box.y).toBeGreaterThanOrEqual(header.y + header.height);
      expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    }
    expect(await controls.count()).toBeGreaterThan(1);
  });
}

for (const lang of LANGS) {
  test(`accessibility page: the panel leads to it, and its open form and the panel show the same choices, ${lang}`, async ({ page }) => {
    await page.goto(PAGES.feedback[lang]);
    await openTools(page);
    await page.locator('.a11y-button').click();
    await page.getByRole('link', { name: t(lang, 'a11y.more') }).click();
    await expect(page).toHaveURL(PAGES.accessibility[lang]);
    await expect(page.getByRole('heading', { level: 1, name: pages.accessibility.title[lang] })).toBeVisible();

    const form = page.locator('#panel');
    await form.getByRole('radio', { name: t(lang, 'a11y.text.larger') }).check();
    await form.getByRole('checkbox', { name: t(lang, 'a11y.links') }).check();
    expect(await prefs(page)).toEqual({ text: 'larger', links: 'underline' });
    await expect(page.locator('html')).toHaveAttribute('data-text', 'larger');

    await openTools(page);
    await page.locator('.a11y-button').click();
    const panel = page.getByRole('group', { name: t(lang, 'a11y.title') });
    await expect(panel.getByRole('radio', { name: t(lang, 'a11y.text.larger') })).toBeChecked();
    await expect(panel.getByRole('checkbox', { name: t(lang, 'a11y.links') })).toBeChecked();
    await panel.getByRole('button', { name: t(lang, 'a11y.reset') }).click();
    await expect(form.getByRole('checkbox', { name: t(lang, 'a11y.links') })).not.toBeChecked();
    expect(await prefs(page)).toEqual({});
  });
}

for (const lang of LANGS) {
  test(`about page: contact by the feedback page, GitHub or LinkedIn, and no e-mail address, ${lang}`, async ({ page }) => {
    await page.goto(PAGES.about[lang]);
    const contact = page.locator('#contact');
    const { github_org, linkedin } = footer.profiles ?? {};
    expect(await contact.getByRole('link').evaluateAll((links) => links.map((a) => a.getAttribute('href')))).toEqual([PAGES.feedback[lang], github_org, linkedin].filter(Boolean));
    expect(await contact.innerHTML()).not.toMatch(/mailto:|[\w.+-]+@[\w-]+\.\w/);
  });
}

test.describe('without a script', () => {
  test.use({ javaScriptEnabled: false });
  test('the accessibility page says that the panel needs one, instead of showing choices that do nothing', async ({ page }) => {
    await page.goto(PAGES.accessibility.id);
    // By its element: the search for a text leaves out what stands in <noscript>.
    const note = page.locator('main noscript p');
    await expect(note).toBeVisible();
    await expect(note).toHaveText(t('id', 'accessibility.panel.noscript'));
    await expect(page.locator('input:visible, button:visible')).toHaveCount(0);
  });
});
