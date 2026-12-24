import { expect, test } from '@playwright/test';
import { footer } from '../src/content/content';
import { profileGroups, profileLinks } from '../src/content/profiles';
import { BUILT, PAGES } from '../src/i18n/addresses';
import { t } from '../src/i18n/catalog';
import { HOME, setPrefs } from './helpers';

const profiles = profileLinks(footer.profiles);
const owners = profileGroups(footer.profiles);
const groups = footer.groups.filter((g) => g.visible && g.links.some((l) => l.visible));

test.use({ viewport: { width: 390, height: 844 } });

for (const lang of ['id', 'en'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`footer on a phone, ${lang}, ${theme}: mark, profile links and two columns per row`, async ({ page }) => {
      await page.addInitScript((th) => localStorage.setItem('theme', th), theme);
      await page.goto(HOME[lang]);
      const foot = page.locator('footer');
      await foot.scrollIntoViewIfNeeded();

      await expect(foot.locator(`.logo-${theme}`)).toBeVisible();
      await expect(foot.locator(`.logo-${theme === 'light' ? 'dark' : 'light'}`)).toBeHidden();
      await expect(foot.locator('.note')).toHaveText(footer.note[lang], { useInnerText: true });

      const icons = foot.locator('a.profile');
      await expect(icons).toHaveCount(profiles.length);
      for (const [i, p] of profiles.entries()) {
        const icon = icons.nth(i);
        await expect(icon).toBeVisible();
        await expect(icon).toHaveAttribute('href', p.href);
        await expect(icon).toHaveAttribute('rel', 'me noopener');
        await expect(icon).toHaveAttribute('aria-label', t(lang, p.labelKey));
        // WCAG 2.5.3: the name holds the visible text.
        await expect(icon).toHaveText(p.network, { useInnerText: true });
        expect(t(lang, p.labelKey)).toContain(p.network);
        const box = (await icon.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        await icon.focus();
        await expect(icon).toBeFocused();
        await expect(icon).toHaveCSS('outline-style', 'solid');
      }

      // Lists, not landmarks: a column of the bundle may be called "Proyek" too.
      for (const g of owners) await expect(foot.getByRole('list', { name: t(lang, g.titleKey), exact: true }).locator('a.profile')).toHaveCount(g.links.length);
      await expect(foot.locator('.whose')).toHaveText(owners.map((g) => t(lang, g.titleKey)), { useInnerText: true });

      await expect(foot.locator('nav h2')).toHaveText(groups.map((g) => g.title[lang]), { useInnerText: true });
      const tops = await foot.locator('nav').evaluateAll((navs) => navs.map((n) => Math.round(n.getBoundingClientRect().top)));
      if (tops.length > 1) expect(tops[1]).toBe(tops[0]);
      if (tops.length > 2) expect(tops[2]).toBeGreaterThan(tops[0]!);

      // The other pages of the site, as soon as they are there; the way to the feedback page is the band above.
      const pages = foot.getByRole('list', { name: t(lang, 'footer.pages'), exact: true }).getByRole('link');
      expect(await pages.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(BUILT.filter((key) => key !== 'home' && key !== 'feedback').map((key) => PAGES[key][lang]));
      for (const link of await pages.all()) {
        const box = (await link.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        expect((await page.request.get((await link.getAttribute('href'))!)).status()).toBe(200);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `test-results/footer-390-${lang}-${theme}.png`, fullPage: false });
    });
  }
}

for (const width of [320, 360, 390, 430, 599, 600, 720, 1280, 1440]) {
  test(`profiles at ${width} px: one style and no row with a link left over`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const lists = page.locator('footer .profiles ul');
    await expect(lists).toHaveCount(owners.length);
    // Also with fewer profiles: the last link goes until one is left.
    for (let left = Math.max(0, ...owners.map((g) => g.links.length)); left > 0; left--) {
      const seen = await lists.evaluateAll((uls, max) =>
        uls.map((ul) => {
          while (ul.children.length > max) ul.lastElementChild!.remove();
          const links = [...ul.querySelectorAll('a')];
          const rows = Map.groupBy(links, (a) => Math.round(a.getBoundingClientRect().top));
          return {
            perRow: [...rows.values()].map((row) => row.length),
            count: links.length,
            small: links.filter((a) => a.getBoundingClientRect().width < 44 || a.getBoundingClientRect().height < 44).length,
            styles: links.map((a) => {
              const [icon, text] = [a.querySelector('svg')!.getBoundingClientRect(), a.querySelector('span')!.getBoundingClientRect()];
              const { color, fontSize, fontWeight } = getComputedStyle(a);
              const offset = Math.round(icon.top + icon.height / 2 - (text.top + text.height / 2));
              return [icon.width, icon.height, Math.round(text.left - icon.right), offset, color, fontSize, fontWeight].join(' ');
            }),
          };
        }), left);
      for (const list of seen) {
        expect(list.perRow).toEqual(width < 600 ? Array(list.count).fill(1) : [list.count]);
        expect(list.small).toBe(0);
      }
      expect(new Set(seen.flatMap((list) => list.styles)).size).toBe(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}

for (const [width, text] of [[320, 'larger'], [390, ''], [599, 'larger'], [600, ''], [768, 'larger'], [1024, ''], [1280, ''], [1280, 'larger'], [1440, '']] as const) {
  test(`the other pages at ${width} px${text && ' with the largest text'}: links like the profiles, ${width < 600 ? 'below them' : 'at the end of their line if there is room'}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await setPrefs(page, `text=${text}`);
    await page.goto('/');
    const read = () =>
      page.locator('footer .last').evaluate((row) => {
        const box = (el: Element) => el.getBoundingClientRect();
        const look = (a: Element) => {
          const { color, fontSize, fontWeight, textDecorationLine } = getComputedStyle(a);
          const [icon, words] = [box(a.querySelector('svg')!), box(a.querySelector('span')!)];
          return [icon.width, icon.height, Math.round(words.left - icon.right), Math.abs(icon.top + icon.height / 2 - (words.top + words.height / 2)) <= 1, color, fontSize, fontWeight, textDecorationLine].join(' ');
        };
        const pages = [...row.querySelectorAll('.pages a')];
        const profile = [...row.querySelectorAll('.profile')].at(-1);
        return {
          looks: new Set([...row.querySelectorAll('a')].map(look)).size,
          small: pages.filter((a) => box(a).width < 44 || box(a).height < 44).length,
          below: profile && Math.round(box(pages[0]!).top - box(profile).top),
          start: Math.round(box(pages[0]!).left - box(row).left),
          end: Math.round(box(row).right - box(pages.at(-1)!).right),
          scroll: document.documentElement.scrollWidth - innerWidth,
        };
      });
    const { looks, small, below, start, end, scroll } = await read();
    expect({ looks, small, scroll }).toEqual({ looks: 1, small: 0, scroll: 0 });
    // One page more may need the next line with the largest text.
    if (width >= 1024 && (!text || below === 0)) expect({ below, end }).toEqual({ below: 0, end: 0 });
    else {
      expect(below).toBeGreaterThanOrEqual(44);
      expect(start).toBe(0);
    }
    // A release without a profile leaves no gap in front of them.
    await page.locator('footer .profiles').evaluate((el) => el.remove());
    expect(await read()).toMatchObject({ looks: 1, small: 0, start: 0, scroll: 0 });
  });
}
