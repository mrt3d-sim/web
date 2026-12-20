import { describe, expect, it } from 'vitest';
import { app_links, footer, navbar, story_order } from '../src/content/content';
import { linkAttrs, readLinks } from '../src/config/links';
import { LANGS } from '../src/i18n/lang';
import { navbar_labels, visible_needed } from './content-rules.json' with { type: 'json' };

// What the type cannot check in a JSON file; `cms` refuses these too, but it commits without a review here.
describe('links and order of the bundle', () => {
  const lists = { navbar, app_links, footer: footer.groups, ...Object.fromEntries(footer.groups.map((g) => [`footer ${g.key}`, g.links])) };

  it('go to a known app, an https address or a path on the site', () => {
    for (const link of [...navbar, ...app_links, ...footer.groups.flatMap((g) => g.links)]) {
      expect(linkAttrs(link.target, readLinks({}), '/').href, link.key).toMatch(/^(https:\/\/[^\s\\]+|http:\/\/localhost:\d+|\/([^\s/\\][^\s\\]*)?)$/);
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
