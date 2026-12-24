import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { STACK } from '../src/data/stack';
import { messages } from '../src/i18n/catalog';
import { LANGS } from '../src/i18n/lang';

/** First and last column of the table: the name, and whether the brand lets us draw its logo. */
const rules = [...readFileSync('src/data/stack-logos.md', 'utf8').matchAll(/^\| ([^|]+) \|.*\| (logo|name only) \|$/gm)].map(([, name, here]) => ({ name, here }));

it('says what each thing of the band does here, in both languages, and nothing about another one', () => {
  const keys = ['title', 'pause', ...STACK.map((s) => s.key)].map((key) => `stack.${key}`);
  for (const lang of LANGS) expect(Object.keys(messages[lang]).filter((key) => key.startsWith('stack.')).sort(), lang).toEqual(keys.sort());
});

it('draws the logos that stack-logos.md allows, and no other', () => {
  expect(rules).toEqual(STACK.map((s) => ({ name: s.name, here: 'shape' in s ? 'logo' : 'name only' })));
});

it('has nothing but path data as a shape', () => {
  for (const s of STACK) if ('shape' in s) expect(s.shape, s.name).toMatch(/^M[MLHVCSQTAZ\d\s,.-]+$/i);
});
