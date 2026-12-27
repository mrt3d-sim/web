import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { STACK } from '../src/data/stack';
import { messages } from '../src/i18n/catalog';
import { LANGS } from '../src/i18n/lang';

/** Of the path in the file of each one in Simple Icons 16.41.0: the logos are shown unaltered. */
const SHA256 = {
  go: 'c57431b778937ddf039562957ffd2f4443cc44973437713c71bd24fd15e2cfa5',
  rust: 'c38c426dbe0bc0e892a276b0e16e181dea1f5bd87e47e8d1a28cc646d14e3753',
  react: '7d6ad7ab75f95c858dc7ea6f9f85ffba7aea5fb853356755b6384a05ce78d83d',
  three: '2007f8034709b265945b4cda59fbff21c3bb483e95bcd95593342ee648fc568e',
  astro: '6942f00b6899fb2c9aa6fcd41697a75998c6243c7c12dba8cb7a59d176c6f0e0',
  typescript: '0495469640c3e57c65b6ed68dad9ae5d220e557b34bc1db84443d14c69f23ac9',
  leptos: 'a27cb289d4891bf764aa1b61cd2e6b56dbc7bed3980443bcc27a9dc2dc2af03d',
  postgresql: '4fb114eea0affcfeffb863041215b280d6c7478cdbe510d0cf60f381e5240717',
  rabbitmq: '021a5040bdbf9e0d0c2bb917677d24a951176b87cd5456c0a9d2be090d71f02a',
  openapi: '6ceb660578de047dab281e9bd27c4044b52df4cf01d09cf42c51b3ddba7af3bc',
  blender: '1ff527f5f796336e2e8ae9543d4b4b7f1c4ca90a696734056199aab512d162c1',
  docker: '1a48a0a0d404d1744486d1b5bc01045a134bbda57f0d74c50abd8248dc76b9cf',
  caddy: '70ca87a0ba9944764973170579852bb62a5df768a5bd4bdfba33f232b114509e',
  cloudflare: '4f9af9da05c9e489f71689bf7e1570237a1e97092309df86f6d7f9fedb8ef94a',
  github: 'd82e21f6c9bfbfd889fed4b8d8604121be1d364ef75b7fe42cc9c0b8737ae529',
  claudeCode: 'c9913d43151a184bb5a0e3413a9ebdaf42138a6706e17c7350db8b55f3033446',
};

it('says what each thing of the band does here, in both languages, and nothing about another one', () => {
  const keys = ['title', 'pause', ...STACK.map((s) => s.key)].map((key) => `stack.${key}`);
  for (const lang of LANGS) expect(Object.keys(messages[lang]).filter((key) => key.startsWith('stack.')).sort(), lang).toEqual(keys.sort());
});

it('has the shape of each logo as Simple Icons has it, not one byte changed', () => {
  expect(Object.fromEntries(STACK.map((s) => [s.key, createHash('sha256').update(s.shape).digest('hex')]))).toEqual(SHA256);
});

it('has in stack-logos.md the rule of each brand, when it was read, and whether we follow it', () => {
  const rows = [...readFileSync('src/data/stack-logos.md', 'utf8').matchAll(/^\| ([^|]+) \|.*\| \d{4}-\d{2}-\d{2} \| (?:followed|by decision) \|$/gm)];
  expect(rows.map(([, name]) => name)).toEqual(STACK.map((s) => s.name));
});
