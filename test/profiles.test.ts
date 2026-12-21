import { describe, expect, it } from 'vitest';
import { footer } from '../src/content/content';
import { profileLinks } from '../src/content/profiles';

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

  it('never take an address that is not https', () => {
    expect(profileLinks({ github: 'javascript:alert(1)', linkedin: 'http://www.linkedin.com/in/x' })).toEqual([]);
  });

  it('of the released bundle are the org and the author on GitHub, LinkedIn, Threads and Instagram', () => {
    expect(names(footer.profiles)).toEqual([
      ['github_org', 'https://github.com/mrt3d-sim'],
      ['github', 'https://github.com/didapatria'],
      ['linkedin', 'https://www.linkedin.com/in/didapatria'],
      ['threads', 'https://www.threads.com/@didapatria'],
      ['instagram', 'https://www.instagram.com/didapatria'],
    ]);
  });
});
