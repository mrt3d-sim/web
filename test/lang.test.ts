import { describe, expect, it } from 'vitest';
import { readLang } from '../src/i18n/lang';

describe('readLang', () => {
  it('returns en for stored en', () => {
    expect(readLang({ getItem: () => 'en' })).toBe('en');
  });
  it('falls back to id', () => {
    expect(readLang(null)).toBe('id');
    expect(readLang({ getItem: () => 'fr' })).toBe('id');
    expect(readLang({ getItem: () => null })).toBe('id');
    expect(
      readLang({
        getItem: () => {
          throw new Error('blocked');
        },
      }),
    ).toBe('id');
  });
});
