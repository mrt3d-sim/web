import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LOGOS } from '../src/data/logos';
import { STACK } from '../src/data/stack';
import { messages } from '../src/i18n/catalog';
import { LANGS } from '../src/i18n/lang';

const doc = readFileSync('src/data/stack-logos.md', 'utf8');
// Not the `.DS_Store` of the Finder.
const files = readdirSync('src/assets/stack').filter((file) => !file.startsWith('.'));

it('says what each thing of the band does here, in both languages, and nothing about another one', () => {
  const keys = ['title', 'pause', ...STACK.map((s) => s.key)].map((key) => `stack.${key}`);
  for (const lang of LANGS) expect(Object.keys(messages[lang]).filter((key) => key.startsWith('stack.')).sort(), lang).toEqual(keys.sort());
});

it('has in stack-logos.md the rule of each brand, and one line with the sha256 for every file of a logo', () => {
  const rules = [...doc.split('## Rules')[1]!.matchAll(/^\| ([^|]+) \|/gm)].map(([, name]) => name);
  expect(rules).toEqual(['Name', ...STACK.map((s) => s.name)]);
  const lines = Object.fromEntries([...doc.matchAll(/^\| `([^`]+)` \|.*\| `([\da-f]{64})` \|$/gm)].map(([, file, sha256]) => [file, sha256]));
  expect(lines).toEqual(Object.fromEntries(files.map((file) => [file, createHash('sha256').update(readFileSync(`src/assets/stack/${file}`)).digest('hex')])));
});

it('shows a logo for every file and needs nothing else for it: one for both pages, or a light and a dark one', () => {
  const keys: string[] = STACK.map((s) => s.key);
  expect(Object.values(LOGOS).flat()).toHaveLength(files.length);
  for (const [key, logos] of Object.entries(LOGOS)) {
    expect(keys).toContain(key);
    expect([[undefined], ['dark', 'light']], key).toContainEqual(logos.map((l) => l.ground).sort());
  }
});
