import { describe, expect, it } from 'vitest';
import { app_links, footer, navbar, pages, story_order, type TextBlock } from '../src/content/content';
import own from '../src/content/pages.json' with { type: 'json' };
import { DISCUSSIONS, linkAttrs, linkOnSite, readLinks } from '../src/config/links';
import { PAGES } from '../src/i18n/addresses';
import { t } from '../src/i18n/catalog';
import { LANGS } from '../src/i18n/lang';
import { navbar_labels, visible_needed } from './content-rules.json' with { type: 'json' };

// What the type cannot check in a JSON file; `cms` refuses these too, but it commits without a review here.
const ADDRESS = /^(https:\/\/[^\s\\]+|http:\/\/localhost:\d+|\/([^\s/\\][^\s\\]*)?)$/;

describe('links and order of the bundle', () => {
  const lists = { navbar, app_links, footer: footer.groups, ...Object.fromEntries(footer.groups.map((g) => [`footer ${g.key}`, g.links])) };

  it('go to a known app, an https address or a path on the site', () => {
    for (const link of [...navbar, ...app_links, ...footer.groups.flatMap((g) => g.links)]) {
      expect(linkAttrs(link.target, readLinks({}), '/').href, link.key).toMatch(ADDRESS);
    }
  });

  it('have keys that are unique in their list', () => {
    for (const [name, list] of Object.entries(lists)) expect(new Set(list.map((l) => l.key)).size, name).toBe(list.length);
  });

  it('show at least one entry where the shared rules need one', () => {
    const shown: Record<string, { visible: boolean }[]> = { navbar, app_links };
    for (const name of visible_needed.lists) expect(shown[name]!.some((l) => l.visible), name).toBe(true);
  });

  it('keep the shown labels of the navbar short enough for one line', () => {
    for (const lang of LANGS) {
      const labels = navbar.filter((l) => l.visible).map((l) => l.label[lang]);
      expect([...labels.join('')].length, lang).toBeLessThanOrEqual(navbar_labels.max);
    }
  });

  it('name every chapter of the story once', () => {
    expect([...story_order].sort()).toEqual(['clock', 'dashboard', 'incident', 'view']);
  });
});

const hrefs = (blocks: TextBlock[]) => blocks.flatMap((block) => (block.type === 'list' ? block.items : [block.text])).flatMap((line) => line.flatMap((span) => span.href ?? []));

describe('texts of the other pages', () => {
  // Of the release and our own, which come back as soon as a release is without them.
  it.each([['shown', pages], ['our own', own as typeof pages]] as const)('have every section once, in order, and links that lead somewhere: %s', (_, { about, accessibility }) => {
    expect(about.sections.map((s) => s.key)).toEqual(['built', 'state', 'differences', 'sources', 'changes']);
    expect(accessibility.sections.map((s) => s.key)).toEqual(['panel', 'works', 'missing', 'aim', 'report']);
    for (const lang of LANGS) {
      for (const text of [about, accessibility].flatMap((page) => [page.intro, ...page.sections.map((s) => s.body)])) {
        for (const href of hrefs(text[lang])) expect(linkOnSite(href, PAGES.home[lang])).toMatch(ADDRESS);
      }
    }
  });

  // Ours only: what the release says is up to who publishes it.
  it('of our own agree with the site: the way to report a problem, the name of the text view, no link to the private repo, at most ten changes', () => {
    const { about, accessibility } = own as typeof pages;
    const body = (page: typeof about, key: string) => page.sections.find((s) => s.key === key)!.body;
    for (const lang of LANGS) {
      expect(hrefs(body(accessibility, 'report')[lang])).toEqual([`${PAGES.feedback[lang]}?kind=bug&app=other`, DISCUSSIONS]);
      expect(JSON.stringify(body(accessibility, 'works')[lang])).toContain(`“${t(lang, 'a11y.view')}”`);
      const [changes] = body(about, 'changes')[lang];
      expect(changes!.type === 'list' && changes!.items.length).toBeLessThanOrEqual(10);
    }
    expect(JSON.stringify(own)).not.toMatch(/mrt3d-sim\/platform|mailto:|[\w.+-]+@[\w-]+\.\w/);
  });
});
