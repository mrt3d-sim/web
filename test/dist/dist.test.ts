import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import bundle from '../../src/content/bundle.json';
import { BUILT, PAGES } from '../../src/i18n/addresses';
import { messages, t, type MessageKey } from '../../src/i18n/catalog';
import { LANGS } from '../../src/i18n/lang';
import { decode, meta } from './html';

const DIST = join(import.meta.dirname, '..', '..', 'dist');
const DISCLAIMER_ID = 'Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.';
const DISCLAIMER_EN = 'Concept/demo — not an official MRT Jakarta product; data simulated.';

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

const files = existsSync(DIST) ? walk(DIST) : [];
const html = files.filter((f) => extname(f) === '.html');
const js = files.filter((f) => ['.js', '.mjs'].includes(extname(f)));
const css = files.filter((f) => extname(f) === '.css');
const own = [...html, ...css, ...js];
const read = (f: string) => readFileSync(f, 'utf8');
const at = (address: string) => (existsSync(join(DIST, address, 'index.html')) ? read(join(DIST, address, 'index.html')) : '');
/** Every page in every language. */
const ALL_PAGES = BUILT.flatMap((key) => LANGS.map((lang) => ({ key, lang, address: PAGES[key][lang], page: at(PAGES[key][lang]) })));
const index = at(PAGES.home.id);

describe('dist output (WEB-07, NFR-17)', () => {
  it('has a page per language and healthz', () => {
    for (const { address, page } of ALL_PAGES) expect(page, address).not.toBe('');
    expect(read(join(DIST, 'healthz')).trim()).toBe('ok');
  });

  it('names the bundle it was built from by its sha256, for cms (ADR 0016)', () => {
    const bundle = readFileSync(join(DIST, '..', 'src/content/bundle.json'));
    expect(read(join(DIST, 'bundle.sha256'))).toBe(createHash('sha256').update(bundle).digest('hex'));
  });

  it('ships the favicon, touch icon and social image, and points the page at them', () => {
    for (const f of ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'og.png']) expect(existsSync(join(DIST, f)), f).toBe(true);
    expect(index).toMatch(/<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml"/);
    expect(index).toMatch(/<meta property="og:image" content="http:\/\/localhost:4321\/og\.png"/);
  });

  it('serves the hero clip locally per theme in two sizes, at most 6 MB each', () => {
    for (const f of ['hero-light-1600.mp4', 'hero-light-1080.mp4', 'hero-dark-1600.mp4', 'hero-dark-1080.mp4']) {
      const path = join(DIST, 'capture', f);
      expect(existsSync(path), f).toBe(true);
      expect(statSync(path).size, f).toBeLessThanOrEqual(6_000_000);
    }
  });

  it('has no player, no wasm, no lottie file or reference (decision 189)', () => {
    expect(files.filter((f) => /\.(wasm|lottie)$/.test(f))).toEqual([]);
    for (const f of own) expect(read(f), f).not.toMatch(/lottie/i);
  });

  it('has a 404 page with the disclaimers and a way home, served by httpd', () => {
    const page = read(join(DIST, '404.html'));
    for (const text of [DISCLAIMER_ID, DISCLAIMER_EN]) expect(page).toContain(text);
    expect(page).toMatch(/<a class="home"[^>]* href="\/"/);
    expect(read(join(DIST, '..', 'httpd.conf'))).toMatch(/^E404:\/www\/404\.html$/m);
  });

  it('sets the theme and follows a language in the head before any stylesheet (no flash)', () => {
    for (const { page } of ALL_PAGES) {
      const rest = page.replace(/<noscript>[\s\S]*?<\/noscript>/g, '');
      const firstCss = rest.search(/<link[^>]+rel="?stylesheet|<style/);
      expect(firstCss).toBeGreaterThan(-1);
      for (const code of ['mrt3d_prefs=', "localStorage.getItem('theme')", 'location.replace(']) {
        expect(rest).toContain(code);
        expect(rest.indexOf(code)).toBeLessThan(firstCss);
      }
      // Only the cookie of all apps holds a language (decision 581); a search result shows everybody else what it promises.
      expect(page).not.toMatch(/localStorage\.\w+\('lang'|navigator\.language/);
    }
  });

  it('self-hosts Archivo and Sometype Mono and no other font', () => {
    const fonts = files.filter((f) => /\.(woff2?|ttf|otf)$/.test(f)).map((f) => f.split('/').pop()!);
    for (const name of ['archivo-latin-', 'sometype-mono-latin-']) expect(fonts.some((f) => f.startsWith(name)), name).toBe(true);
    for (const f of fonts) expect(f).toMatch(/^(archivo|sometype-mono)-/);
  });

  it('has no WebSocket, XHR, backend port or API path in any file', () => {
    for (const f of own) {
      const text = read(f);
      expect(text, f).not.toMatch(/new\s+WebSocket/);
      expect(text, f).not.toContain('XMLHttpRequest');
      expect(text, f).not.toContain(':8080');
      expect(text, f).not.toContain('/api/v1');
      expect(text, f).not.toContain('jakartamrt.co.id/api');
    }
  });

  it('has no fetch in HTML or CSS; bundles only fetch same-origin literals', () => {
    for (const f of [...html, ...css]) expect(read(f), f).not.toContain('fetch(');
    for (const f of js) {
      const text = read(f);
      expect(text, f).not.toMatch(/fetch\(\s*["'`]https?:/);
    }
  });

  it('loads no resource from another origin', () => {
    for (const { page } of ALL_PAGES) {
      expect(page).not.toMatch(/<script[^>]+src=["']?(https?:)?\/\//i);
      // A canonical link and one to the other language are addresses, not resources.
      expect(page).not.toMatch(/<link(?! rel="(?:canonical|alternate)")[^>]+href=["']?(https?:)?\/\//i);
      expect(page).not.toMatch(/<img[^>]+src=["']?(https?:)?\/\//i);
    }
    for (const f of [...html, ...css, ...js]) {
      const text = read(f);
      expect(text, f).not.toContain('fonts.googleapis');
      expect(text, f).not.toContain('fonts.gstatic');
    }
    for (const f of css) expect(read(f), f).not.toMatch(/url\(\s*["']?https?:/);
  });

  it('only references jakartamrt.co.id as anchor hrefs', () => {
    for (const f of html) {
      const stripped = read(f).replace(/href="https:\/\/(www|bisnis)\.jakartamrt\.co\.id\/[^"]*"/g, '');
      expect(stripped, f).not.toContain('jakartamrt.co.id');
    }
    for (const f of [...css, ...js]) expect(read(f), f).not.toContain('jakartamrt.co.id');
  });
});

it('the about page has every part in both languages, and no e-mail address (WEB-16)', () => {
  for (const lang of LANGS) {
    const page = at(PAGES.about[lang]);
    expect([...page.matchAll(/<section id="(\w+)"/g)].map((m) => m[1]), lang).toEqual(['built', 'state', 'differences', 'sources', 'changes', 'contact']);
    expect(page, lang).not.toMatch(/mailto:|[\w.+-]+@[\w-]+\.\w/);
  }
});

describe('a page per language, complete without a script (WEB-13)', () => {
  type Pair = Record<(typeof LANGS)[number], string>;
  const pairs = (value: unknown): Pair[] => {
    if (typeof value !== 'object' || value === null) return [];
    if ('id' in value && 'en' in value) return [value as Pair];
    return Object.values(value).flatMap(pairs);
  };
  const ALL = [...pairs(bundle), ...Object.keys(messages.id).map((key) => ({ id: messages.id[key]!, en: messages.en[key]! }))];
  const DISCLAIMER = { id: DISCLAIMER_ID, en: DISCLAIMER_EN };
  const LOCALE = { id: 'id_ID', en: 'en_GB' };

  for (const { key, lang, address, page } of ALL_PAGES) {
    const other = lang === 'id' ? 'en' : 'id';
    const text = (name: string) => t(lang, (key === 'home' ? `meta.${name}` : `${key}.meta.${name}`) as MessageKey);
    const body = page.slice(page.indexOf('<body')).replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/g, '');

    it(`${address}: language, one h1, title, description and link preview`, () => {
      expect(page).toMatch(new RegExp(`^<!DOCTYPE html><html lang="${lang}"`));
      expect(page.match(/<h1\b/g)).toHaveLength(1);
      expect(decode(/<title>([^<]*)<\/title>/.exec(page)![1]!)).toBe(text('title'));
      expect(meta(page, 'description')).toBe(text('description'));
      expect(meta(page, 'og:title')).toBe(text('title'));
      expect(meta(page, 'og:description')).toBe(text('description'));
      expect(meta(page, 'og:image:alt')).toBe(t(lang, 'meta.ogAlt'));
      expect([meta(page, 'og:locale'), meta(page, 'og:locale:alternate')]).toEqual([LOCALE[lang], LOCALE[other]]);
      expect(body).toContain(DISCLAIMER[lang]);
    });

    it(`${address}: no text of the other language, only its name in the menu`, () => {
      const own = new Set(ALL.map((pair) => pair[lang]));
      const foreign = ALL.map((pair) => pair[other]).filter((text) => !own.has(text));
      expect(foreign.length).toBeGreaterThan(200);
      const whole = decode([page.slice(0, page.indexOf('<body')), body].join('').replace(/<[^>]+>/g, ''));
      const parts = new Set(
        [...page.matchAll(/ (?:alt|aria-label|title|content)="([^"]*)"/g), ...body.matchAll(/>([^<]+)</g)].map((m) => decode(m[1]!).trim()),
      );
      // A short word may be in both languages by chance, a sentence not; a figure in a text stands in an element of its own.
      expect(foreign.filter((text) => parts.has(text) || (text.length > 25 && whole.includes(text)))).toEqual([]);
      expect(body).not.toContain(DISCLAIMER[other]);
    });
  }
});
