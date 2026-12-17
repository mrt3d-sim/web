import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sha256 = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

// Drift against ../assets is checked by `sync:upstream --check` (test/sync-upstream.test.ts).
describe.each(['light', 'dark'])('brand mark, %s', (variant) => {
  const raw = readFileSync(`src/assets/brand/logo-${variant}.provenance.json`, 'utf8');
  const provenance = JSON.parse(raw) as Record<string, unknown>;

  it('is the original project mark, not a downloaded logo', () => {
    expect(provenance.name).toBe('MRT3D Sim project mark');
    expect(provenance.note).toBe('original project mark');
    expect(provenance.variant).toBe(variant);
    expect(provenance).not.toHaveProperty('url');
    expect(raw).not.toMatch(/jakartamrt/i);
  });

  it('provenance sha256 matches the PNG', () => {
    expect(sha256(`src/assets/brand/logo-${variant}.png`)).toBe(provenance.sha256);
  });
});

describe('brand', () => {
  it('has no logo download script', () => {
    expect(readdirSync('scripts').filter((f) => /logo/i.test(f))).toEqual([]);
  });

  it('alt text names the project mark in both catalogs', () => {
    for (const lang of ['id', 'en']) {
      const catalog = JSON.parse(readFileSync(`src/i18n/${lang}.json`, 'utf8')) as Record<string, string>;
      expect(catalog['brand.logo.alt']).toBe('MRT3D Sim');
    }
  });
});
