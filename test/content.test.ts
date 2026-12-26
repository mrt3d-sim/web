import { describe, expect, it } from 'vitest';
import { app_links, footer, navbar, pages, story_order, type TextBlock } from '../src/content/content';
import own from '../src/content/pages.json' with { type: 'json' };
import { DISCUSSIONS, linkAttrs, linkOnSite, readLinks } from '../src/config/links';
import { PAGES } from '../src/i18n/addresses';
import { LANGS } from '../src/i18n/lang';
import { WORDS } from '../src/scripts/a11y.js';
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
  it.each([['shown', pages], ['our own', own as typeof pages]] as const)('have every section and links that lead somewhere: %s', (_, { about, accessibility }) => {
    expect(Object.keys(about.sections).sort()).toEqual(['built', 'changes', 'differences', 'sources', 'state']);
    expect(Object.keys(accessibility.sections).sort()).toEqual(['aim', 'missing', 'panel', 'report', 'works']);
    for (const lang of LANGS) {
      for (const text of [about, accessibility].flatMap((page) => [page.intro, ...Object.values(page.sections).map((s) => s.body)])) {
        for (const href of hrefs(text[lang])) expect(linkOnSite(href, PAGES.home[lang])).toMatch(ADDRESS);
      }
    }
  });

  // Ours only: what the release says is up to who publishes it.
  it('of our own agree with the site: the way to report a problem, the names in the panel, no link to the private repo, at most ten changes in order', () => {
    const { about, accessibility } = own as typeof pages;
    for (const lang of LANGS) {
      expect(hrefs(accessibility.sections.report.body[lang])).toEqual([`${PAGES.feedback[lang]}?kind=bug&app=other`, DISCUSSIONS]);
      for (const name of ['read', 'speech', 'view']) expect(JSON.stringify(accessibility.sections.works.body[lang])).toContain(`“${WORDS[lang][name]}”`);
    }
    // The newest first, with the same day in both languages.
    const days = LANGS.map((lang) => {
      const [changes] = about.sections.changes.body[lang];
      const months = Array.from({ length: 12 }, (_, month) => new Date(2026, month).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { month: 'short' }));
      return (changes!.type === 'list' ? changes!.items : []).map(([first]) => {
        const [day, month, year] = first!.bold ? first!.text.split(' ') : [];
        return `${year}-${String(months.indexOf(month!) + 1).padStart(2, '0')}-${day?.padStart(2, '0')}`;
      });
    });
    expect(days[0]).toEqual(days[1]);
    expect(days[0]).toEqual(days[0]!.toSorted().reverse());
    expect(days[0]!.every((day) => /^20\d\d-(0[1-9]|1[0-2])-\d\d$/.test(day))).toBe(true);
    expect(days[0]!.length).toBeLessThanOrEqual(10);
    const kinds = JSON.stringify(own).match(/"type":"\w+"/g)!.map((kind) => kind.slice(8, -1));
    expect([...new Set(kinds)].filter((kind) => !['paragraph', 'heading', 'list', 'quote'].includes(kind))).toEqual([]);
    expect(JSON.stringify(own)).not.toMatch(/mrt3d-sim\/platform|mailto:|[\w.+-]+@[\w-]+\.\w/);
  });
});
