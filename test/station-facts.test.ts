import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json';
import id from '../src/i18n/id.json';
import { formatAccessed, STATION_FACTS } from '../src/data/station-facts';

const BANNED = /metromini|depo|depot|elevated|layang|tentang stasiun/i;
const today = new Date().toISOString().slice(0, 10);

const valueTexts = (v: (typeof STATION_FACTS)[number]['value']): string[] =>
  typeof v === 'object' ? [v.id, v.en] : [String(v)];

describe('station facts', () => {
  it('has at least ten facts with unique ids', () => {
    expect(STATION_FACTS.length).toBeGreaterThanOrEqual(10);
    const ids = STATION_FACTS.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('cites a public MRT Jakarta source for every fact', () => {
    for (const f of STATION_FACTS) expect(f.source, f.id).toMatch(/^https:\/\/www\.jakartamrt\.co\.id\//);
  });

  it('has valid accessed dates not after the build date', () => {
    for (const f of STATION_FACTS) {
      expect(f.accessed, f.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(f.accessed <= today, f.id).toBe(true);
    }
  });

  it('shares one accessed date, shown once on the page', () => {
    expect(new Set(STATION_FACTS.map((f) => f.accessed)).size).toBe(1);
  });

  it('marks every fact as an owner capture', () => {
    for (const f of STATION_FACTS) expect(f.note, f.id).toBe('owner-capture');
  });

  it('excludes defective page content and non-official-page facts', () => {
    for (const f of STATION_FACTS) {
      for (const text of valueTexts(f.value)) expect(text, f.id).not.toMatch(BANNED);
      for (const cat of [id, en] as Record<string, string>[]) expect(cat[f.labelKey]!, f.id).not.toMatch(BANNED);
    }
  });

  it('has label keys in both catalogs', () => {
    for (const f of STATION_FACTS) {
      expect(Object.hasOwn(id, f.labelKey), `id ${f.labelKey}`).toBe(true);
      expect(Object.hasOwn(en, f.labelKey), `en ${f.labelKey}`).toBe(true);
    }
  });

  it('carries the station dimensions', () => {
    const dims = STATION_FACTS.find((f) => f.id === 'dimensions')!;
    expect(String(dims.value)).toContain('300');
    expect(String(dims.value)).toContain('33.8');
  });

  it('formats the accessed date per language', () => {
    expect(formatAccessed('2026-11-19', 'id')).toBe('19 Nov 2026');
    expect(formatAccessed('2026-11-19', 'en')).toBe('19 Nov 2026');
    expect(formatAccessed('2026-08-05', 'id')).toBe('5 Agu 2026');
    expect(formatAccessed('2026-08-05', 'en')).toBe('5 Aug 2026');
  });

  it('shows the accessed date in the row note template', () => {
    for (const cat of [id, en] as Record<string, string>[]) expect(cat['facts.accessed']).toContain('{date}');
  });
});
