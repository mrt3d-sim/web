import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/styles/tokens.css', 'utf8');
const darkStart = css.indexOf('prefers-color-scheme: dark');

const lightCss = darkStart === -1 ? css : css.slice(0, darkStart);
const darkCss = darkStart === -1 ? '' : css.slice(darkStart);

const declares = (source: string, name: string, value: string): boolean =>
  new RegExp(`${name}:\\s*${value.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\s*;`, 'i').test(source);

const astroFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return astroFiles(path);
    return path.endsWith('.astro') ? [path] : [];
  });

describe('design tokens', () => {
  it.each([
    ['--color-sign', '#111721'],
    ['--color-on-sign-muted', '#a9b4c4'],
    ['--color-queue-line', '#f5c662'],
    ['--color-primary', '#0055b8'],
    ['--color-bg', '#f4f6f8'],
    ['--color-text', '#1c252e'],
    ['--color-text-muted', '#637381'],
  ])('light %s is %s', (name, value) => {
    expect(declares(lightCss, name, value)).toBe(true);
  });

  it.each([
    ['--space-1', '4px'],
    ['--space-2', '8px'],
    ['--space-3', '12px'],
    ['--space-4', '16px'],
    ['--space-5', '24px'],
    ['--space-6', '32px'],
    ['--space-7', '48px'],
    ['--space-8', '64px'],
  ])('spacing %s is %s', (name, value) => {
    expect(declares(lightCss, name, value)).toBe(true);
  });

  it('display text is 48px/52px', () => {
    expect(declares(lightCss, '--text-display', '48px')).toBe(true);
    expect(declares(lightCss, '--text-display-line', '52px')).toBe(true);
  });

  it('has a dark block with the dark primary', () => {
    expect(darkStart).toBeGreaterThan(-1);
    expect(declares(darkCss, '--color-primary', '#84a9ff')).toBe(true);
  });

  it('zeroes motion under reduced motion', () => {
    expect(css).toContain('prefers-reduced-motion: reduce');
  });

  it('has no hex colors in components', () => {
    const offenders = astroFiles('src/components').filter((file) =>
      /#[0-9a-f]{3,6}\b/i.test(readFileSync(file, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});
