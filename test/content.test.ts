import { describe, expect, it } from 'vitest';
import { app_links, footer, navbar, story_order } from '../src/content/content';
import { linkAttrs, readLinks } from '../src/config/links';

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

  it('name every chapter of the story once', () => {
    expect([...story_order].sort()).toEqual(['clock', 'dashboard', 'incident', 'view']);
  });
});
