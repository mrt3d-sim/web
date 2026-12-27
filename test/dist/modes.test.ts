import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { linkAttrs, readLinks } from '../../src/config/links';
import bundle from '../../src/content/bundle.json';
import type { LinkTarget } from '../../src/content/content';
import { profileGroups, profileLinks } from '../../src/content/profiles';
import { STACK } from '../../src/data/stack';
import { BUILT, PAGES } from '../../src/i18n/addresses';
import { t } from '../../src/i18n/catalog';
import { LANGS } from '../../src/i18n/lang';
import { ogPicture } from '../../src/og/picture';
import { decode, meta } from './html';

const ROOT = resolve(import.meta.dirname, '../..');
const APPS = {
  viewer: 'https://viewer.example.test',
  dashboard: 'https://dashboard.example.test',
  'api-docs': 'https://docs.example.test',
  cms: 'https://cms.example.test',
};
const SITE = 'https://landing.example.test';
const link = (key: string, target: object, visible = true) => ({ key, label: { id: `${key} id`, en: `${key} en` }, target, visible });
const card = (...args: Parameters<typeof link>) => ({ ...link(...args), description: { id: 'Keterangan', en: 'Description' } });
const group = (key: string, links: object[], visible = true) => ({ key, title: { id: `${key} id`, en: `${key} en` }, links, visible });

const LOCAL_ONLY = ['hero.local', 'hero.runGuide', 'links.note', 'links.howToRun', 'links.localHint'] as const;

/** The released texts and facts with a subtitle and lists of our own, so a publish cannot change what is tested. */
const edited = {
  ...bundle,
  texts: {
    ...bundle.texts,
    'hero.lede': { id: 'Subjudul lain', en: 'Another subtitle' },
    ...Object.fromEntries(LOCAL_ONLY.map((key) => [key, { id: `local-only ${key} id`, en: `local-only ${key} en` }])),
  },
  navbar: [link('a', { app: 'cms' }), link('hidden-nav', { app: 'viewer' }, false), link('b', { href: '/#facts' }), link('c', { app: 'dashboard' })],
  story_order: ['dashboard', 'clock', 'view', 'incident'],
  app_links: [card('hidden-card', { app: 'viewer' }, false), card('d', { app: 'api-docs' }), card('e', { href: 'https://example.test/x' }), card('f', { app: 'viewer' })],
  footer: {
    ...bundle.footer,
    profiles: { linkedin: 'https://www.linkedin.com/in/someone' },
    groups: [
      group('hidden-group', [link('g', { app: 'viewer' })], false),
      group('second', [link('hidden-link', { app: 'viewer' }, false), link('h', { app: 'cms' }), link('i', { href: '/#why' })]),
      group('empty', [link('hidden-only', { app: 'viewer' }, false)]),
    ],
  },
};

/** Its logo goes with the one word in stack.ts; there is a credit for it on the about page too. */
const GONE = 'rust';

const build = (env: NodeJS.ProcessEnv) => execFileSync(join(ROOT, 'node_modules/.bin/astro'), ['build'], { cwd: dir, env, stdio: 'pipe' });

let dir: string;
/** Every page in every language, after the landing page in both and the 404 page. */
const FILES = ['/', '404.html', '/en/', ...BUILT.filter((key) => key !== 'home').flatMap((key) => LANGS.map((lang) => PAGES[key][lang]))];
let local: string[];
let hosted: string[];

beforeAll(() => {
  // A copy, so neither the bundle of the repo nor a local .env takes part.
  dir = mkdtempSync(join(tmpdir(), 'web-hosted-'));
  for (const name of ['src', 'public', 'astro.config.mjs', 'package.json', 'tsconfig.json']) cpSync(join(ROOT, name), join(dir, name), { recursive: true });
  symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
  writeFileSync(join(dir, 'src/content/bundle.json'), JSON.stringify(edited));
  const stack = join(dir, 'src/data/stack.ts');
  writeFileSync(stack, readFileSync(stack, 'utf8').replace(/(WITHOUT_LOGO[^=]*= )\[[^\]]*\]/, `$1['${GONE}']`));
  build({
    ...process.env,
    PUBLIC_VIEWER_URL: APPS.viewer,
    PUBLIC_DASHBOARD_URL: APPS.dashboard,
    PUBLIC_API_DOCS_URL: APPS['api-docs'],
    PUBLIC_CMS_URL: APPS.cms,
    PUBLIC_WEB_URL: SITE,
  });
  const pages = (dist: string) => FILES.map((f) => readFileSync(join(dist, f.replace(/\/$/, '/index.html')), 'utf8'));
  local = pages(join(ROOT, 'dist'));
  hosted = pages(join(dir, 'dist'));
}, 120_000);

afterAll(() => rmSync(dir, { recursive: true }));

const between = (page: string, start: string, end: string) => page.slice(page.indexOf(start), page.indexOf(end, page.indexOf(start)));
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*?href="([^"]*)"/g)].map((m) => decode(m[1]!));
const nav = (page: string) => between(page, '<nav class="app-nav"', '</nav>');
const cards = (page: string) => between(page, '<ul class="cards"', '</ul>');
const footer = (page: string) => between(page, '<div class="columns"', '</div>');
const owners = (page: string) => [...page.matchAll(/id="profiles-(\w+)"/g)].map((m) => m[1]);
const profiles = (page: string) => [...page.matchAll(/<a class="profile"[^>]*>/g)].map((m) => m[0]);

describe('texts about a local computer (WEB-11, decision 256)', () => {
  it('are in the page in local mode', () => {
    for (const key of LOCAL_ONLY) for (const [lang, page] of [['id', local[0]!], ['en', local[2]!]] as const) expect(decode(page), key).toContain(bundle.texts[key][lang]);
  });

  it('are not in any page in hosted mode, nor is their link', () => {
    for (const page of hosted) {
      expect(page).not.toMatch(/local-only|panel-hint"/);
      // Addresses only: a text of the release may name localhost.
      expect(page).not.toMatch(/\/\/(localhost|127\.0\.0\.1|\[::1\])/);
    }
  });
});

describe('navigation, cards, footer and story follow the bundle (WEB-10)', () => {
  const chapters = (page: string) => [...page.matchAll(/class="chapter chapter-(\w+)\b/g)].map((m) => m[1]);

  it('as released', () => {
    const links = readLinks({});
    const expected = (list: { target: object; visible: boolean }[]) => list.filter((l) => l.visible).map((l) => linkAttrs(l.target as LinkTarget, links, '/').href);
    const page = local[0]!;
    expect(hrefs(nav(page))).toEqual(expected(bundle.navbar));
    expect(hrefs(cards(page))).toEqual(expected(bundle.app_links));
    expect(hrefs(footer(page))).toEqual(bundle.footer.groups.filter((g) => g.visible).flatMap((g) => expected(g.links)));
    expect(chapters(page)).toEqual(bundle.story_order);
  });

  it('in another order, without the hidden entries', () => {
    const page = hosted[0]!;
    expect(hrefs(nav(page))).toEqual([APPS.cms, '/#facts', APPS.dashboard]);
    expect(hrefs(cards(page))).toEqual([APPS['api-docs'], 'https://example.test/x', APPS.viewer]);
    expect(hrefs(footer(page))).toEqual([APPS.cms, '/#why']);
    expect(footer(page).match(/<nav /g)).toHaveLength(1);
    expect(chapters(page)).toEqual(edited.story_order);
    expect(page).not.toContain('hidden-');
  });

  it('on the English page too, with its own places', () => {
    const page = hosted[2]!;
    expect(hrefs(nav(page))).toEqual([APPS.cms, '/en/#facts', APPS.dashboard]);
    expect(hrefs(footer(page))).toEqual([APPS.cms, '/en/#why']);
    expect(chapters(page)).toEqual(edited.story_order);
    expect(nav(page)).toMatch(/>a en</);
    expect(page).not.toContain('hidden-');
  });

  it('leads from another page to the places of the landing page in its language', () => {
    for (const [address, home] of [['/masukan/', '/'], ['/en/feedback/', '/en/']] as const) {
      const page = hosted[FILES.indexOf(address)]!;
      expect(hrefs(nav(page))).toEqual([APPS.cms, `${home}#facts`, APPS.dashboard]);
      expect(hrefs(footer(page))).toEqual([APPS.cms, `${home}#why`]);
      expect(page).toMatch(new RegExp(`<a class="brand" href="${home}"`));
    }
  });

  it('with a link for each profile that is set, and no title for a group without one', () => {
    const attrs = (a: string) => ({ href: /href="([^"]*)"/.exec(a)![1], rel: /rel="([^"]*)"/.exec(a)![1], label: /aria-label="([^"]*)"/.exec(a)![1] });
    const shown = profileLinks(bundle.footer.profiles).map((p) => ({ href: p.href, rel: 'me noopener', label: t('id', p.labelKey) }));
    expect(profiles(local[0]!).map(attrs)).toEqual(shown);
    expect(profiles(hosted[0]!).map(attrs)).toEqual([{ href: 'https://www.linkedin.com/in/someone', rel: 'me noopener', label: 'LinkedIn: Dida Patria' }]);
    expect(owners(local[0]!)).toEqual(profileGroups(bundle.footer.profiles).map((g) => g.key));
    expect(owners(hosted[0]!)).toEqual(['author']);
  });

  it('with the first visible card as the only prominent one', () => {
    for (const page of [local[0]!, hosted[0]!]) {
      const classes = [...cards(page).matchAll(/<a class="(card[^"]*)"/g)].map((m) => m[1]!.includes('primary'));
      expect(classes.indexOf(true)).toBe(0);
      expect(classes.filter(Boolean)).toHaveLength(1);
    }
  });
});

describe('one word in stack.ts takes a logo away', () => {
  const others = STACK.filter((s) => s.key !== GONE);

  it('and leaves the name with its line, and the other fifteen as they are', () => {
    for (const [lang, page] of [['id', hosted[0]!], ['en', hosted[2]!]] as const) {
      expect([...page.matchAll(/<symbol id="logo-(\w+)"[^>]*><path d="([^"]*)"/g)].map((m) => [m[1], m[2]])).toEqual(others.map((s) => [s.key, s.shape]));
      const items = between(page, '<section class="stack"', '</section>').split('<li').slice(1);
      const shown = items.map((item) => [/<use href="#logo-(\w+)"/.exec(item)?.[1], ...[...item.matchAll(/<p\b[^>]*>([^<]*)/g)].map((m) => decode(m[1]!))]);
      expect(shown).toEqual([...STACK, ...STACK].map((s) => [s.key === GONE ? undefined : s.key, s.name, t(lang, `stack.${s.key}`)]));
    }
  });

  it('and with it its credit on the about page, but no other', () => {
    for (const address of Object.values(PAGES.about)) {
      const page = hosted[FILES.indexOf(address)]!;
      const credited = STACK.filter((s) => 'credit' in s && page.includes(`${s.name} (<a href="${s.credit.href}"`));
      expect(credited, address).toEqual(others.filter((s) => 'credit' in s));
    }
  });
});

it('draws the link preview from the subtitle of the bundle (WEB-12)', async () => {
  for (const [root, { texts }] of [[ROOT, bundle], [dir, edited]] as const) {
    expect(readFileSync(join(root, 'dist/og.png')).equals(await ogPicture(texts['hero.lede']))).toBe(true);
  }
});

describe('address of the site (decision 284)', () => {
  const MODES = () => [[ROOT, local, 'http://localhost:4321'], [dir, hosted, SITE]] as const;
  const links = (text: string) => [...text.matchAll(/hreflang="([^"]*)" href="(https?:[^"]*)"/g)].map((m) => [m[1], m[2]]);
  /** Every address, with the page there and the links between its languages. */
  const places = (pages: string[], site: string) =>
    BUILT.flatMap((key) => {
      const { id, en } = PAGES[key];
      const ways = [['id', `${site}${id}`], ['en', `${site}${en}`], ['x-default', `${site}${id}`]];
      return [id, en].map((path) => ({ address: `${site}${path}`, page: pages[FILES.indexOf(path)]!, ways }));
    });

  it('is the one of PUBLIC_WEB_URL in the canonical link, og:url and og:image', () => {
    for (const [, pages, site] of MODES()) {
      for (const { address, page } of places(pages, site)) {
        expect(page.match(/<link rel="canonical"/g)).toHaveLength(1);
        expect(page).toContain(`<link rel="canonical" href="${address}">`);
        expect(meta(page, 'og:url')).toBe(address);
      }
      for (const page of pages) expect(meta(page, 'og:image')).toBe(`${site}/og.png`);
      expect(pages[1]).not.toMatch(/rel="canonical"|og:url|rel="alternate"/);
    }
  });

  it('is in the links between the languages, the same on both pages and in the sitemap, which lists every page (WEB-13)', () => {
    for (const [root, pages, site] of MODES()) {
      const all = places(pages, site);
      for (const { address, page, ways } of all) expect(links(page), address).toEqual(ways);
      const sitemap = readFileSync(join(root, 'dist/sitemap.xml'), 'utf8');
      const entries = sitemap.split('<url>').slice(1);
      expect(entries.map((e) => /<loc>([^<]*)<\/loc>/.exec(e)![1])).toEqual(all.map((place) => place.address));
      for (const [i, entry] of entries.entries()) expect(links(entry)).toEqual(all[i]!.ways);
      expect(sitemap).not.toContain('lastmod');
    }
    // busybox httpd knows no type for it.
    expect(readFileSync(join(ROOT, 'httpd.conf'), 'utf8')).toMatch(/^\.xml:application\/xml$/m);
  });

  it('is in robots.txt, which allows everything and names the sitemap', () => {
    for (const [root, , site] of MODES()) {
      expect(readFileSync(join(root, 'dist/robots.txt'), 'utf8')).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
    }
  });

  it('leaves no local address in a hosted build', () => {
    for (const file of ['sitemap.xml', 'robots.txt']) expect(readFileSync(join(dir, 'dist', file), 'utf8')).not.toContain('localhost');
  });

  it('comes from .env too, and a wrong one stops the build with its name', () => {
    writeFileSync(join(dir, '.env'), 'PUBLIC_WEB_URL=landing.example.test\n');
    const env = { ...process.env };
    delete env['PUBLIC_WEB_URL'];
    expect(() => build(env)).toThrow(/PUBLIC_WEB_URL must be/);
  }, 120_000);
});

it('lets only its own scripts run: files of the site, and every inline one after the policy by its hash, in both modes', () => {
  const found = [...local, ...hosted].map((page) => {
    const policy = /<meta http-equiv="content-security-policy" content="([^"]*)">/.exec(page)!;
    const script = /script-src ([^;]*);/.exec(policy[1]!)![1]!;
    expect(script).not.toContain('unsafe');
    expect([...page.matchAll(/<script[^>]*\ssrc="([^"]*)"/g)].filter(([, src]) => !src!.startsWith('/_astro/'))).toEqual([]);
    const inline = [...page.slice(policy.index).matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
    for (const code of inline) {
      expect(script).toContain(`'sha256-${createHash('sha256').update(code).digest('base64')}'`);
    }
    return inline.length;
  });
  // Astro makes a file of a script that is too long to stand in every page, like the one of the header.
  expect(Math.max(...found)).toBeGreaterThan(0);
});

// start.sh puts the real domain in after the build: a script with an address in it would no longer match its hash, and be dead only there.
it('has no address of an app in a script or any other file it makes; a script reads one from the page', () => {
  const inline = hosted.flatMap((page, i) => [...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => [FILES[i]!, m[1]!] as const));
  const made = readdirSync(join(dir, 'dist/_astro')).map((f) => [f, readFileSync(join(dir, 'dist/_astro', f), 'latin1')] as const);
  expect(inline.length * made.length).toBeGreaterThan(0);
  expect([...inline, ...made].filter(([, code]) => /example\.test|base-domain\.invalid/.test(code)).map(([name]) => name)).toEqual([]);
});

it('has no sign-in control on any page (decision 251)', () => {
  for (const page of [...local, ...hosted]) {
    for (const [, text] of page.matchAll(/<(?:a|button)\b[^>]*>([\s\S]*?)<\/(?:a|button)>/g)) {
      expect(text!.replace(/<[^>]+>/g, ' ').trim()).not.toMatch(/^(masuk|sign in)\b/i);
    }
  }
});
