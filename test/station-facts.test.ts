import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json';
import id from '../src/i18n/id.json';
import { FACT_GROUPS, formatAccessed, SOURCES } from '../src/data/station-facts';

const SEED = new URL('../../api/internal/refdata/seed/facilities.json', import.meta.url);
const BANNED = /metromini|depo|depot|elevated|layang|tentang stasiun/i;
const SUPERSEDED = /300 m|33[.,]8/;
const today = new Date().toISOString().slice(0, 10);
const FACTS = FACT_GROUPS.flatMap((g) => g.facts);
const byId = (factId: string) => FACTS.find((f) => f.id === factId)!;

const texts = (v: (typeof FACTS)[number]['value']): string[] => (typeof v === 'object' ? [v.id, v.en] : [v]);

describe('station facts', () => {
  it('has at least ten facts with unique ids', () => {
    expect(FACTS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(FACTS.map((f) => f.id)).size).toBe(FACTS.length);
  });

  it('cites public MRT Jakarta sources with a valid accessed date', () => {
    for (const f of FACTS) expect(SOURCES[f.source], f.id).toBeDefined();
    for (const s of Object.values(SOURCES)) {
      expect(s.url).toMatch(/^https:\/\/(www|bisnis)\.jakartamrt\.co\.id\//);
      expect(s.accessed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(s.accessed <= today, s.url).toBe(true);
    }
  });

  it('carries the box and depths of decisions 88 and 89 from the business site', () => {
    for (const [factId, value] of [
      ['dimensions', '400 m × 20 m'],
      ['concourse-depth', '10 m'],
      ['platform-depth', '18 m'],
    ] as const) {
      for (const text of texts(byId(factId).value)) expect(text, factId).toContain(value);
      expect(byId(factId).source, factId).toBe('business');
    }
  });

  it('links only public pages and says what the business page does not show and where the station page differs', () => {
    expect(SOURCES.business.url).toBe('https://bisnis.jakartamrt.co.id/location/details/12');
    expect(SOURCES.station.url).toBe('https://www.jakartamrt.co.id/layanan-pelanggan/stasiun/bundaran-hi-bank-jakarta');
    expect(id['facts.intro']).toContain('Halaman bisnis yang ditautkan tidak menampilkan angka itu maupun kedalaman sebagai teks');
    expect(en['facts.intro']).toContain('The linked business page does not show these numbers or the depths as text');
    expect(id['facts.intro']).toContain('Halaman stasiun menulis 300 × 33,8 m dan 8 eskalator');
    expect(en['facts.intro']).toContain('The station page says 300 × 33.8 m and 8 escalators');
  });

  it('labels the finished-floor reading of the depths as an assumption', () => {
    for (const factId of ['concourse-depth', 'platform-depth']) expect(byId(factId).noteKey).toBe('facts.note.floor');
    expect(id['facts.note.floor']).toMatch(/^Asumsi:/);
    expect(en['facts.note.floor']).toMatch(/^Assumption:/);
  });

  it('carries the stair, escalator and lift counts of decision 87', () => {
    expect(byId('street-concourse').value).toEqual({
      id: '4 tangga, 4 eskalator, 2 lift',
      en: '4 stairs, 4 escalators, 2 lifts',
    });
    expect(byId('concourse-platform').value).toEqual({
      id: '3 tangga, 2 eskalator, 1 lift',
      en: '3 stairs, 2 escalators, 1 lift',
    });
    for (const factId of ['street-concourse', 'concourse-platform']) expect(byId(factId).source).toBe('business');
  });

  it('excludes defective page content and superseded dimensions', () => {
    for (const f of FACTS) {
      for (const text of [...texts(f.value), id[f.labelKey], en[f.labelKey]]) {
        expect(text, f.id).not.toMatch(BANNED);
        expect(text, f.id).not.toMatch(SUPERSEDED);
      }
    }
  });

  it.skipIf(!existsSync(SEED))('names the facility counts the API reference data really lists', () => {
    const seed = JSON.parse(readFileSync(SEED, 'utf8')) as { type: string }[];
    const count = (type: string) => seed.filter((f) => f.type === type).length;
    const [escalators, lifts] = [count('escalator'), count('lift')];
    expect(id['facts.intro']).toContain(`Simulasi masih mencatat ${escalators} eskalator dan ${lifts} lift,`);
    expect(en['facts.intro']).toContain(`The simulation still lists ${escalators} escalators and ${lifts} lift,`);
    // Only what differs is named: the stairs add up to the same total as the table.
    const table = (word: string) =>
      ['street-concourse', 'concourse-platform'].reduce((n, f) => n + Number(texts(byId(f).value)[0]!.match(`(\\d+) ${word}`)![1]), 0);
    expect(table('tangga')).toBe(count('stair'));
    expect(table('eskalator')).not.toBe(escalators);
    expect(table('lift')).not.toBe(lifts);
  });

  it('writes times with a dot in Indonesian and a colon in English', () => {
    for (const f of FACTS) {
      if (typeof f.value !== 'object') continue;
      expect(f.value.id, f.id).not.toMatch(/\d:\d/);
      expect(f.value.en, f.id).not.toMatch(/\d\d\.\d\d/);
    }
  });

  it('formats the accessed date per language', () => {
    expect(formatAccessed('2026-11-19', 'id')).toBe('19 Nov 2026');
    expect(formatAccessed('2026-11-19', 'en')).toBe('19 Nov 2026');
    expect(formatAccessed('2026-08-05', 'id')).toBe('5 Agu 2026');
    expect(formatAccessed('2026-08-05', 'en')).toBe('5 Aug 2026');
  });
});
