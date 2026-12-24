import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import bundle from '../src/content/bundle.json';
import type { TextBlock } from '../src/content/content';
import own from '../src/content/pages.json';
import en from '../src/i18n/en.json';
import id from '../src/i18n/id.json';
import { messages, t, type MessageKey } from '../src/i18n/catalog';
import { LANGS, type Lang } from '../src/i18n/lang';
import { broken, brokenRich, RULES, type Pair, type Part } from './content-rules';

type Rich = Record<Lang, TextBlock[]>;
// The rest of the bundle follows the same rules as its texts: every { id, en } in it, by its path.
const pairs = (value: unknown, path: string): [string, Pair | Rich][] => {
  if (typeof value !== 'object' || value === null) return [];
  if ('id' in value && 'en' in value) return [[path, value as Pair | Rich]];
  return Object.entries(value).flatMap(([k, v]) => pairs(v, `${path}.${k}`));
};
const ALL: [string, Pair | Rich][] = [
  ...Object.keys(messages.id).map((k): [string, Pair] => [k, { id: messages.id[k]!, en: messages.en[k]! }]),
  ...pairs({ ...bundle, texts: {} }, 'bundle'),
  // Ours too when the bundle has its own: they come back as soon as a release is without them.
  ...pairs(own, 'pages'),
];
const isRich = (text: Pair | Rich): text is Rich => typeof text.id !== 'string';
const partOf = (path: string): Part | undefined => {
  if (Object.hasOwn(id, path)) return 'catalog';
  if (/^bundle\.app_links\.\d+\.description$/.test(path)) return 'card description';
  const part = /\.facts\.\d+\.(label|value)$/.exec(path)?.[1] as 'label' | 'value' | undefined;
  return part && `fact ${part}`;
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
  // Only the two disclaimer texts of the catalogs speak about being official.
  it.each(RULES)('follow the rule %s of content-rules.json', (rule) => {
    const keys = ALL.filter(([key, text]) => (isRich(text) ? brokenRich(text) : broken(text, partOf(key))).includes(rule)).map(([key]) => key);
    expect(keys).toEqual(rule === 'official_claim' ? ['disclaimer.id', 'disclaimer.en'] : []);
  });

  it('carry the verbatim disclaimers in both catalogs', () => {
    for (const cat of [id, en]) {
      expect(cat['disclaimer.id']).toBe('Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.');
      expect(cat['disclaimer.en']).toBe('Concept/demo — not an official MRT Jakarta product; data simulated.');
    }
  });
});

it('the pages have formatted texts among those checked here', () => {
  expect(ALL.filter(([, text]) => isRich(text)).length).toBeGreaterThanOrEqual(12);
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
