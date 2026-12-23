import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const tokens = readFileSync('src/styles/tokens.css', 'utf8');
const globalCss = readFileSync('src/styles/global.css', 'utf8');
const sources = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(astro|css|ts)$/.test(f) && !['styles/tokens.css', 'styles/a11y.css'].includes(f))
  .map((f) => ({ f, text: readFileSync(`src/${f}`, 'utf8') }));

// The copies themselves are compared with ../platform by `sync:upstream --check` (sha256).
describe('design tokens', () => {
  it('uses only custom properties that exist', () => {
    const missing = sources.flatMap(({ f, text }) =>
      [...text.matchAll(/var\((--[\w-]+)/g)]
        .map((m) => m[1]!)
        .filter((name) => !tokens.includes(`${name}:`) && !globalCss.includes(`${name}:`))
        .map((name) => `${f}: ${name}`),
    );
    expect(missing).toEqual([]);
  });

  it('redefines no token', () => {
    const names = new Set([...tokens.matchAll(/(--[\w-]+):/g)].map((m) => m[1]!));
    const redefined = sources.flatMap(({ f, text }) =>
      [...text.matchAll(/(--[\w-]+):/g)].filter((m) => names.has(m[1]!)).map((m) => `${f}: ${m[1]}`),
    );
    expect(redefined).toEqual([]);
  });

  it('has no hard-coded colour outside the flags', () => {
    const offenders = sources.filter(
      ({ f, text }) => f !== 'components/Flag.astro' && /#[0-9a-f]{3,8}\b(?=["';\s)])|rgb\(|hsl\(/i.test(text),
    );
    expect(offenders.map((s) => s.f)).toEqual([]);
  });
});
