import { expect, type Page } from '@playwright/test';

export const DISCLAIMER_EN = 'Concept/demo — not an official MRT Jakarta product; data simulated.';
export const DISCLAIMER_ID = 'Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.';
export const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 720, height: 800 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
] as const;

export async function skipSplash(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('splashSeen', '1'));
}

/** Holds the 1.2 s splash open, so a slow machine cannot miss it; a skip still ends it. */
export async function holdSplash(page: Page): Promise<void> {
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      const splash = document.querySelector<HTMLElement>('.splash');
      if (!splash) return;
      splash.style.animationDelay = '60s';
      observer.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
}

export async function setLang(page: Page, lang: 'id' | 'en'): Promise<void> {
  await page.addInitScript((l) => localStorage.setItem('lang', l), lang);
}

/** Below 1080 px the menus sit in a panel behind the header's menu button. */
export async function openTools(page: Page): Promise<void> {
  const toggle = page.locator('.header-toggle');
  if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}

export async function pick(page: Page, menu: 'lang' | 'theme', item: string): Promise<void> {
  await openTools(page);
  await page.locator(`.${menu}-button`).click();
  await page.getByRole('menuitemradio', { name: item, exact: true }).click();
  await expect(page.locator(`.${menu}-button`)).toHaveAttribute('aria-expanded', 'false');
}
