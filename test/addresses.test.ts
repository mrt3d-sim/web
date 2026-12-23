import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { alternates, BUILT, pageAt, PAGES, staticPaths, type PageKey } from '../src/i18n/addresses';

const ENTRIES = Object.entries(PAGES) as [PageKey, (typeof PAGES)[PageKey]][];

describe('the table of pages (WEB-13)', () => {
  it('gives every page an address of its own per language, with the slash at the end and English below /en/', () => {
    const all = ENTRIES.flatMap(([, address]) => Object.values(address));
    expect(new Set(all).size).toBe(all.length);
    for (const [key, { id, en }] of ENTRIES) {
      expect(id, key).toMatch(/^\/([a-z-]+\/)?$/);
      expect(en, key).toMatch(/^\/en\/([a-z-]+\/)?$/);
      expect(id, key).not.toBe('/en/');
    }
  });

  it('finds the page of an address, and none for an unknown one', () => {
    for (const [key, address] of ENTRIES) for (const path of Object.values(address)) expect(pageAt(path)).toBe(key);
    // The dev server also answers without the slash.
    expect([pageAt('/en'), pageAt('/en/feedback')]).toEqual(['home', 'feedback']);
    for (const path of ['/no-such-page/', '/feedback/', '/en/masukan/', '/404.html']) expect(pageAt(path), path).toBeUndefined();
  });

  it('counts a page as soon as its file is there', () => {
    expect(BUILT).toEqual(ENTRIES.map(([key]) => key).filter((key) => key === 'home' || existsSync(`src/pages/[...${key}].astro`)));
    expect(BUILT).toContain('feedback');
  });

  it('makes the paths of a page for its file', () => {
    expect(staticPaths('feedback')).toEqual([{ params: { feedback: 'masukan' } }, { params: { feedback: 'en/feedback' } }]);
  });

  it('names each language of a page and the Indonesian one for everybody else', () => {
    expect(alternates('about', new URL('https://landing.example.test'))).toEqual([
      { hreflang: 'id', href: 'https://landing.example.test/tentang/' },
      { hreflang: 'en', href: 'https://landing.example.test/en/about/' },
      { hreflang: 'x-default', href: 'https://landing.example.test/tentang/' },
    ]);
  });
});
