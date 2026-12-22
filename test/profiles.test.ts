import { describe, expect, it } from 'vitest';
import { footer } from '../src/content/content';
import { profileGroups, profileLinks } from '../src/content/profiles';

const names = (profiles: Parameters<typeof profileLinks>[0]) => profileLinks(profiles).map((p) => [p.name, p.href]);

describe('profile links of the footer', () => {
  it('are none for a bundle without profiles or with empty ones', () => {
    expect(profileLinks()).toEqual([]);
    expect(profileLinks({})).toEqual([]);
    expect(profileLinks({ github_org: '', linkedin: '' })).toEqual([]);
  });

  it('are the set ones, in a fixed order, with their label key', () => {
    const all = profileLinks({
      instagram: 'https://www.instagram.com/x',
      threads: 'https://www.threads.com/@x',
      linkedin: 'https://www.linkedin.com/in/x',
      github: 'https://github.com/x',
      github_org: 'https://github.com/mrt3d-sim',
    });
    expect(all.map((p) => p.name)).toEqual(['github_org', 'github', 'linkedin', 'threads', 'instagram']);
    expect(all.map((p) => p.labelKey)).toEqual(all.map((p) => `footer.profile.${p.name}`));
    expect(names({ threads: 'https://www.threads.net/@x' })).toEqual([['threads', 'https://www.threads.net/@x']]);
  });

  it('stand under whose they are; a group without one is left out', () => {
    const grouped = (profiles: Parameters<typeof profileGroups>[0]) => profileGroups(profiles).map((g) => [g.key, g.links.map((p) => p.name)]);
    const org = { github_org: 'https://github.com/mrt3d-sim' };
    const author = { instagram: 'https://www.instagram.com/x', github: 'https://github.com/x' };
    expect(grouped({ ...author, ...org })).toEqual([['project', ['github_org']], ['author', ['github', 'instagram']]]);
    expect(grouped({ ...org, github: '' })).toEqual([['project', ['github_org']]]);
    expect(grouped(author)).toEqual([['author', ['github', 'instagram']]]);
    expect(grouped(undefined)).toEqual([]);
  });

  it('never take an address that is not https', () => {
    expect(profileLinks({ github: 'javascript:alert(1)', linkedin: 'http://www.linkedin.com/in/x' })).toEqual([]);
  });

  it('of the bundle are all shown: cms lets only https pages of their own site through', () => {
    const set = Object.entries(footer.profiles ?? {}).filter(([, href]) => href);
    expect(Object.fromEntries(names(footer.profiles))).toEqual(Object.fromEntries(set));
  });
});
