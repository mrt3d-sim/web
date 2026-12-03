import type { Page } from '@playwright/test';

export const DISCLAIMER_EN = 'Concept/demo — not an official MRT Jakarta product; data simulated.';
export const DISCLAIMER_ID = 'Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.';
export const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 720, height: 800 },
  { width: 390, height: 844 },
] as const;

export async function skipSplash(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('splashSeen', '1'));
}

export async function setLang(page: Page, lang: 'id' | 'en'): Promise<void> {
  await page.addInitScript((l) => localStorage.setItem('lang', l), lang);
}
