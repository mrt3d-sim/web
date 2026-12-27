import { expect, type Page } from '@playwright/test';
import type { Lang } from '../src/i18n/lang';
import { WORDS } from '../src/scripts/a11y.js';

export const DISCLAIMER_EN = 'Concept/demo — not an official MRT Jakarta product; data simulated.';
export const DISCLAIMER_ID = 'Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.';
export const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 720, height: 800 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
] as const;

/** Each language is a page of its own (WEB-13). */
export const HOME = { id: '/', en: '/en/' } as const;

/** Below 1080 px the menus sit in a panel behind the header's menu button. */
export async function openTools(page: Page): Promise<void> {
  const toggle = page.locator('.header-toggle');
  if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}

/** The accessibility panel under its button, which stands in the header itself; the accessibility page has it once more, open. */
export const panel = (page: Page, lang: Lang = 'id') => page.getByRole('dialog', { name: WORDS[lang].title });
export const openPanel = (page: Page) => page.locator('.a11y-button').click();

/** What stands in the cookie of all apps (decision 580); `null` without one. */
export async function prefs(page: Page): Promise<Record<string, string> | null> {
  const cookie = (await page.context().cookies()).find((c) => c.name === 'mrt3d_prefs');
  return cookie ? Object.fromEntries(new URLSearchParams(cookie.value)) : null;
}

/** As if another app had written it. */
export const setPrefs = (page: Page, value: string) => page.context().addCookies([{ name: 'mrt3d_prefs', value, domain: 'localhost', path: '/' }]);

/** What the browser makes of a colour, a token or a system colour. */
export const colour = (page: Page, value: string) =>
  page.evaluate((value) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.cssText = `color: ${value}; forced-color-adjust: none`;
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }, value);

/** A language is a link: its page is open when this returns. */
export async function pick(page: Page, menu: 'lang' | 'theme', item: string): Promise<void> {
  await openTools(page);
  await page.locator(`.${menu}-button`).click();
  const entry = page.getByRole('menuitemradio', { name: item, exact: true });
  const path = menu === 'lang' && (await entry.evaluate((a: HTMLAnchorElement) => a.pathname));
  await entry.click();
  if (path) await page.waitForURL((url) => url.pathname === path);
  await expect(page.locator(`.${menu}-button`)).toHaveAttribute('aria-expanded', 'false');
}
