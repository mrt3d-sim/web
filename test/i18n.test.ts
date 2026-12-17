import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json';
import id from '../src/i18n/id.json';
import { t, type MessageKey } from '../src/i18n/catalog';

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
const keys = Object.keys(id);

describe('catalogs', () => {
  it('have identical key sets', () => {
    expect(Object.keys(en).sort()).toEqual([...keys].sort());
  });

  it('have no empty values', () => {
    for (const cat of [id, en]) {
      for (const [k, v] of Object.entries(cat)) expect(v.trim(), k).not.toBe('');
    }
  });

  it('keep placeholders equal per key', () => {
    const enMap = en as Record<string, string>;
    for (const k of keys) {
      expect(placeholders(enMap[k]!), k).toEqual(placeholders((id as Record<string, string>)[k]!));
    }
  });

  it('use official wording only in disclaimer keys', () => {
    for (const cat of [id, en] as Record<string, string>[]) {
      for (const [k, v] of Object.entries(cat)) {
        if (k === 'disclaimer.id' || k === 'disclaimer.en') continue;
        expect(v, k).not.toMatch(/resmi|official/i);
      }
    }
  });

  it('make no live-data claims', () => {
    for (const cat of [id, en] as Record<string, string>[]) {
      for (const [k, v] of Object.entries(cat)) {
        expect(v, k).not.toMatch(/real-?time|data nyata|live data|data asli|operasional/i);
      }
    }
  });

  it('carry the verbatim disclaimers in both catalogs', () => {
    for (const cat of [id, en]) {
      expect(cat['disclaimer.id']).toBe('Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.');
      expect(cat['disclaimer.en']).toBe('Concept/demo — not an official MRT Jakarta product; data simulated.');
    }
  });
});

describe('typography and glossary (DESIGN "Typography", "Copy")', () => {
  it('never puts a space before punctuation', () => {
    for (const cat of [id, en] as Record<string, string>[]) {
      for (const [k, v] of Object.entries(cat)) expect(v, k).not.toMatch(/\s[.,:;!?)…]/);
    }
  });

  it('says "selang antar keberangkatan" for headway in Indonesian', () => {
    for (const [k, v] of Object.entries(id)) expect(v, k).not.toMatch(/headway/i);
  });
});

describe('t', () => {
  it('returns the title per language', () => {
    expect(t('id', 'app.title')).toBe('Simulasi Stasiun 3D');
    expect(t('en', 'app.title')).toBe('3D Station Simulation');
  });

  it('throws on unknown key', () => {
    expect(() => t('id', 'nope.nope' as never)).toThrow();
  });

  it('rejects inherited object keys', () => {
    expect(() => t('id', 'constructor' as MessageKey)).toThrow();
  });

  it('substitutes params', () => {
    expect(t('id', 'app.title', { x: 1 })).toBe('Simulasi Stasiun 3D');
  });
});
