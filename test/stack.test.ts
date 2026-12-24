import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { STACK } from '../src/data/stack';
import { messages } from '../src/i18n/catalog';
import { LANGS } from '../src/i18n/lang';

/** First and last column of the table: the name, and whether the brand lets us draw its logo or an icon stands in its place. */
const rules = [...readFileSync('src/data/stack-logos.md', 'utf8').matchAll(/^\| ([^|]+) \|.*\| (logo|icon) \|$/gm)].map(([, name, here]) => ({ name, here }));

it('says what each thing of the band does here, in both languages, and nothing about another one', () => {
  const keys = ['title', 'pause', ...STACK.map((s) => s.key)].map((key) => `stack.${key}`);
  for (const lang of LANGS) expect(Object.keys(messages[lang]).filter((key) => key.startsWith('stack.')).sort(), lang).toEqual(keys.sort());
});

it('draws the logos that stack-logos.md allows, and for every other thing an icon', () => {
  expect(rules).toEqual(STACK.map((s) => ({ name: s.name, here: 'shape' in s ? 'logo' : 'icon' in s ? 'icon' : 'nothing' })));
});

/** The sha256 of the path in the file of each logo in Simple Icons 16.41.0. */
const SHA256 = {
  rust: 'c38c426dbe0bc0e892a276b0e16e181dea1f5bd87e47e8d1a28cc646d14e3753',
  three: '2007f8034709b265945b4cda59fbff21c3bb483e95bcd95593342ee648fc568e',
  typescript: '0495469640c3e57c65b6ed68dad9ae5d220e557b34bc1db84443d14c69f23ac9',
  leptos: 'a27cb289d4891bf764aa1b61cd2e6b56dbc7bed3980443bcc27a9dc2dc2af03d',
  openapi: '6ceb660578de047dab281e9bd27c4044b52df4cf01d09cf42c51b3ddba7af3bc',
  caddy: '70ca87a0ba9944764973170579852bb62a5df768a5bd4bdfba33f232b114509e',
};

it('has the shapes of Simple Icons unaltered, and nothing but path data', () => {
  const shapes = STACK.flatMap((s) => ('shape' in s ? [s] : []));
  for (const s of shapes) expect(s.shape, s.name).toMatch(/^M[MLHVCSQTAZ\d\s,.-]+$/i);
  expect(Object.fromEntries(shapes.map((s) => [s.key, createHash('sha256').update(s.shape).digest('hex')]))).toEqual(SHA256);
});
