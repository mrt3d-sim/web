import { expect, test } from '@playwright/test';
import { footer } from '../src/content/content';
import { profileLinks } from '../src/content/profiles';
import { t } from '../src/i18n/catalog';
import { setLang } from './helpers';

const profiles = profileLinks(footer.profiles);
const groups = footer.groups.filter((g) => g.visible && g.links.some((l) => l.visible));

test.use({ viewport: { width: 390, height: 844 } });

for (const lang of ['id', 'en'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`footer on a phone, ${lang}, ${theme}: mark, profile icons and two columns per row`, async ({ page }) => {
      await setLang(page, lang);
      await page.addInitScript((th) => localStorage.setItem('theme', th), theme);
      await page.goto('/');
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
        // Two links go to GitHub: a visible text, part of the name, tells them apart.
        const text = 'textKey' in p ? t(lang, p.textKey) : '';
        await expect(icon).toHaveText(text, { useInnerText: true });
        expect(t(lang, p.labelKey).toLowerCase()).toContain(text.toLowerCase());
        const box = (await icon.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        await icon.focus();
        await expect(icon).toBeFocused();
        await expect(icon).toHaveCSS('outline-style', 'solid');
      }

      await expect(foot.locator('nav h2')).toHaveText(groups.map((g) => g.title[lang]), { useInnerText: true });
      const tops = await foot.locator('nav').evaluateAll((navs) => navs.map((n) => Math.round(n.getBoundingClientRect().top)));
      if (tops.length > 1) expect(tops[1]).toBe(tops[0]);
      if (tops.length > 2) expect(tops[2]).toBeGreaterThan(tops[0]!);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `test-results/footer-390-${lang}-${theme}.png`, fullPage: false });
    });
  }
}
