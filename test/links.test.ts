import { describe, expect, it } from 'vitest';
import { carryPrefs, isLocal, linkAttrs, readLinks, readSite } from '../src/config/links';

const defaults = {
  dashboard: 'http://localhost:5173',
  viewer: 'http://localhost:5174',
  'api-docs': 'http://localhost:4322',
  cms: 'http://localhost:8082',
};
const explicit = {
  PUBLIC_DASHBOARD_URL: 'http://localhost:5173',
  PUBLIC_VIEWER_URL: 'http://localhost:5174',
  PUBLIC_API_DOCS_URL: 'http://localhost:4322',
  PUBLIC_CMS_URL: 'http://localhost:8082',
};

describe('readLinks', () => {
  it('returns defaults for empty env', () => {
    expect(readLinks({})).toEqual(defaults);
  });

  it('treats empty and blank values as default', () => {
    expect(
      readLinks({ PUBLIC_DASHBOARD_URL: '', PUBLIC_VIEWER_URL: '  ', PUBLIC_API_DOCS_URL: '' }),
    ).toEqual(defaults);
  });

  it('keeps and trims custom URLs', () => {
    expect(readLinks({ PUBLIC_DASHBOARD_URL: ' http://example.test:1 ' }).dashboard).toBe('http://example.test:1');
    expect(readLinks({ PUBLIC_VIEWER_URL: 'https://v.example.test/x' }).viewer).toBe('https://v.example.test/x');
  });

  it('throws naming the variable for non-http URLs', () => {
    expect(() => readLinks({ PUBLIC_API_DOCS_URL: 'javascript:alert(1)' })).toThrow(/PUBLIC_API_DOCS_URL/);
    expect(() => readLinks({ PUBLIC_VIEWER_URL: 'localhost:5173' })).toThrow(/PUBLIC_VIEWER_URL/);
    expect(() => readLinks({ PUBLIC_DASHBOARD_URL: 'not a url' })).toThrow(/PUBLIC_DASHBOARD_URL/);
  });

  describe('production build', () => {
    it('fails on a localhost fallback, naming the unset variable', () => {
      expect(() => readLinks({}, true)).toThrow(/PUBLIC_DASHBOARD_URL/);
      expect(() => readLinks({ ...explicit, PUBLIC_VIEWER_URL: ' ' }, true)).toThrow(/PUBLIC_VIEWER_URL/);
      expect(() => readLinks({ ...explicit, PUBLIC_API_DOCS_URL: undefined }, true)).toThrow(/PUBLIC_API_DOCS_URL/);
      expect(() => readLinks({ ...explicit, PUBLIC_CMS_URL: undefined }, true)).toThrow(/PUBLIC_CMS_URL/);
    });

    it('accepts explicitly set URLs, local ones included', () => {
      expect(readLinks(explicit, true)).toEqual(defaults);
    });
  });
});

describe('readSite (decision 284)', () => {
  it('is the local address unless PUBLIC_WEB_URL is set', () => {
    for (const env of [{}, { PUBLIC_WEB_URL: ' ' }]) expect(readSite(env)).toBe('http://localhost:4321');
    for (const url of ['https://landing.example.test', 'http://localhost:4321/']) expect(readSite({ PUBLIC_WEB_URL: ` ${url} ` })).toBe(url);
  });

  it.each(['landing.example.test', 'ftp://landing.example.test', 'https://landing.example.test/sim', 'https://landing.example.test/?a=1'])(
    'refuses %s, naming the variable',
    (url) => expect(() => readSite({ PUBLIC_WEB_URL: url })).toThrow(/PUBLIC_WEB_URL/),
  );
});

describe('isLocal (decision 256)', () => {
  const hosted = {
    PUBLIC_DASHBOARD_URL: 'https://dashboard.example.test',
    PUBLIC_VIEWER_URL: 'https://viewer.example.test',
    PUBLIC_API_DOCS_URL: 'https://docs.example.test',
    PUBLIC_CMS_URL: 'https://cms.example.test/localhost',
  };

  it('is false only when every app has an address elsewhere', () => {
    expect(isLocal(readLinks(hosted))).toBe(false);
  });

  it.each(Object.keys(hosted))('is true when %s is unset or on this machine', (name) => {
    for (const value of [undefined, ' ', 'http://localhost:1', 'http://LOCALHOST', 'http://127.0.0.1:1', 'http://[::1]:1']) {
      expect(isLocal(readLinks({ ...hosted, [name]: value })), String(value)).toBe(true);
    }
  });
});

describe('linkAttrs', () => {
  it('takes the address of an app from the build and marks it to carry theme and language', () => {
    expect(linkAttrs({ app: 'cms' }, defaults, '/')).toEqual({ href: 'http://localhost:8082', 'data-app-link': 'http://localhost:8082' });
  });

  it('leads to a place on the landing page in the language of the link (WEB-13)', () => {
    expect(linkAttrs({ href: '/#why' }, defaults, '/')).toEqual({ href: '/#why' });
    expect(linkAttrs({ href: '/#why' }, defaults, '/en/')).toEqual({ href: '/en/#why' });
    expect(linkAttrs({ href: '/' }, defaults, '/en/')).toEqual({ href: '/en/' });
  });

  it('keeps the path of a file or of a page that names its language', () => {
    for (const href of ['/og.png', '/en/#why']) expect(linkAttrs({ href }, defaults, '/en/')).toEqual({ href });
  });

  it('keeps an https address', () => {
    expect(linkAttrs({ href: 'https://example.test/a' }, defaults, '/en/')).toEqual({ href: 'https://example.test/a' });
  });
});

describe('carryPrefs', () => {
  it('adds theme and lang, keeping the path and other parameters', () => {
    expect(carryPrefs('http://localhost:5174/?focus=esc-2', 'dark', 'en')).toBe('http://localhost:5174/?focus=esc-2&theme=dark&lang=en');
  });

  it('replaces values it carried before', () => {
    expect(carryPrefs('http://localhost:5173/?theme=light&lang=id', 'system', 'en')).toBe('http://localhost:5173/?theme=system&lang=en');
  });
});
