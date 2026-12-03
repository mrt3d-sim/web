import { describe, expect, it } from 'vitest';
import { readLinks } from '../src/config/links';

const defaults = {
  dashboard: 'http://localhost:5173',
  viewer: 'http://localhost:5174',
  apiDocs: 'http://localhost:4322',
};
const explicit = {
  PUBLIC_DASHBOARD_URL: 'http://localhost:5173',
  PUBLIC_VIEWER_URL: 'http://localhost:5174',
  PUBLIC_API_DOCS_URL: 'http://localhost:4322',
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
    });

    it('accepts explicitly set URLs, local ones included', () => {
      expect(readLinks(explicit, true)).toEqual(defaults);
    });
  });
});
