import { existsSync } from 'node:fs';
import { LANGS } from './lang';

/**
 * The pages and their address in each language (WEB-13). A new page needs its file, `src/pages/[...<key>].astro`, and an icon in
 * `Footer.astro`: from then on it is built, and it stands in the footer and in the sitemap.
 */
export const PAGES = {
  home: { id: '/', en: '/en/' },
  feedback: { id: '/masukan/', en: '/en/feedback/' },
  accessibility: { id: '/aksesibilitas/', en: '/en/accessibility/' },
  about: { id: '/tentang/', en: '/en/about/' },
} as const;

export type PageKey = keyof typeof PAGES;

const KEYS = Object.keys(PAGES) as PageKey[];

/** The pages whose file is there. */
export const BUILT = KEYS.filter((key) => key === 'home' || existsSync(`src/pages/[...${key}].astro`));

/** For `getStaticPaths` in `[...<key>].astro`. */
export const staticPaths = (key: PageKey) => LANGS.map((lang) => ({ params: { [key]: PAGES[key][lang].slice(1, -1) } }));

/** The page at an address; none for the 404 page, which answers for any address. */
export const pageAt = (path: string) => KEYS.find((key) => LANGS.some((lang) => PAGES[key][lang] === path.replace(/\/?$/, '/')));

/** A page in each language, the same list in both and in the sitemap. Who speaks neither gets the Indonesian one. */
export const alternates = (key: PageKey, site: URL | undefined) =>
  ([...LANGS.map((lang) => [lang, lang]), ['x-default', 'id']] as const).map(([hreflang, lang]) => ({ hreflang, href: new URL(PAGES[key][lang], site).href }));
