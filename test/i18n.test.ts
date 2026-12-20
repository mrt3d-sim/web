import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import bundle from '../src/content/bundle.json';
import en from '../src/i18n/en.json';
import id from '../src/i18n/id.json';
import { messages, t, type MessageKey } from '../src/i18n/catalog';
import { LANGS } from '../src/i18n/lang';

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

// The rest of the bundle follows the same rules as its texts: every { id, en } in it, by its path.
type Pair = { id: string; en: string };
const pairs = (value: unknown, path: string): [string, Pair][] => {
  if (typeof value !== 'object' || value === null) return [];
  if ('id' in value && 'en' in value) return [[path, value as Pair]];
  return Object.entries(value).flatMap(([k, v]) => pairs(v, `${path}.${k}`));
};
const ALL: [string, Pair][] = [
  ...Object.keys(messages.id).map((k): [string, Pair] => [k, { id: messages.id[k]!, en: messages.en[k]! }]),
  ...pairs({ ...bundle, texts: {} }, 'bundle'),
];
const each = (rule: (text: string, key: string) => void) => {
  for (const [key, pair] of ALL) for (const lang of LANGS) rule(pair[lang], `${key} ${lang}`);
};

describe('keys of the catalogs and the bundle', () => {
  it('are the same in both catalogs', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(id).sort());
  });

  it('are never in both the bundle and the catalogs', () => {
    expect(Object.keys(bundle.texts).filter((k) => Object.hasOwn(id, k))).toEqual([]);
  });

  it('of the bundle are exactly those of the contract type', () => {
    const type = /^ {8}SiteTexts: \{\n([\s\S]*?)\n {8}\};/m.exec(readFileSync('src/content/schema.d.ts', 'utf8'))![1]!;
    const contract = [...type.matchAll(/^ {12}"?([\w.]+)"?:/gm)].map((m) => m[1]!);
    expect(contract.length).toBeGreaterThan(0);
    expect(Object.keys(bundle.texts).sort()).toEqual(contract.sort());
  });

  it('used in the code all exist', () => {
    const used = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.(astro|ts)$/.test(f))
      .flatMap((f) => [...readFileSync(`src/${f}`, 'utf8').matchAll(/(?:\bk=|\bt\([^,()]+, |Key(?:: | = |=))["']([\w.]+)["']/g)])
      .map((m) => m[1]!);
    expect(used.length).toBeGreaterThan(50);
    expect(used.filter((k) => !Object.hasOwn(messages.id, k))).toEqual([]);
  });
});

describe('texts of the catalogs and the bundle', () => {
  it('have no empty values', () => {
    each((text, key) => expect(text.trim(), key).not.toBe(''));
  });

  it('keep placeholders equal per key', () => {
    for (const [key, pair] of ALL) expect(placeholders(pair.en), key).toEqual(placeholders(pair.id));
  });

  // Whole words, as in `cms/src/validate.rs`: "diresmikan" (inaugurated) claims nothing.
  const OFFICIAL = /\b(resmi|(un)?official(ly)?)\b/i;
  it('use official wording only in disclaimer keys', () => {
    each((text, key) => {
      if (!/^disclaimer\.(id|en) /.test(key)) expect(text, key).not.toMatch(OFFICIAL);
    });
  });

  it('make no live-data claims', () => {
    each((text, key) => expect(text, key).not.toMatch(/real-?time|data nyata|live data|data asli|operasional/i));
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
    each((text, key) => expect(text, key).not.toMatch(/\s[.,:;!?)…]/));
  });

  it('says "selang antar keberangkatan" for headway in Indonesian', () => {
    for (const [key, pair] of ALL) expect(pair.id, key).not.toMatch(/headway/i);
  });
});

describe('t', () => {
  it('returns the text per language', () => {
    expect(t('id', 'theme.dark')).toBe('Gelap');
    expect(t('en', 'theme.dark')).toBe('Dark');
  });

  it('reads content keys from the bundle', () => {
    for (const lang of LANGS) expect(t(lang, 'hero.title')).toBe(bundle.texts['hero.title'][lang]);
  });

  it('throws on unknown key', () => {
    expect(() => t('id', 'nope.nope' as never)).toThrow();
  });

  it('rejects inherited object keys', () => {
    expect(() => t('id', 'constructor' as MessageKey)).toThrow();
  });

  it('substitutes params', () => {
    expect(t('id', 'facts.accessed', { date: '1 Jan 2026' })).toBe('diakses 1 Jan 2026');
  });
});
