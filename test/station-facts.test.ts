import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatAccessed, STATION } from '../src/data/station-facts';

const SEED = new URL('../../api/internal/refdata/seed/facilities.json', import.meta.url);
const BANNED = /metromini|depo|depot|elevated|layang|tentang stasiun/i;
const SUPERSEDED = /300 m|33[.,]8/;
// The date in Jakarta, as `cms` checks it.
const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const FACTS = STATION.groups.flatMap((g) => g.facts);
const byKey = (key: string) => {
  const fact = FACTS.find((f) => f.key === key);
  if (!fact) throw new Error(`the bundle has no fact "${key}", which a decision requires`);
  return fact;
};
const source = (key: string) => STATION.sources.find((s) => s.key === key);

// The facts are edited in `cms`. These tests hold what decisions and provenance require, not the wording of the day.
describe('station facts', () => {
  it('have unique keys', () => {
    expect(new Set(FACTS.map((f) => f.key)).size).toBe(FACTS.length);
  });

  it('cite public MRT Jakarta sources with a valid accessed date', () => {
    for (const f of FACTS) expect(source(f.source), f.key).toBeDefined();
    for (const s of STATION.sources) {
      expect(s.url).toMatch(/^https:\/\/(www|bisnis)\.jakartamrt\.co\.id\//);
      expect(s.accessed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(s.accessed <= today, s.url).toBe(true);
    }
  });

  it('carry the box and depths of decisions 88 and 89 from the business site', () => {
    for (const [key, value] of [
      ['dimensions', '400 m × 20 m'],
      ['concourse-depth', '10 m'],
      ['platform-depth', '18 m'],
    ] as const) {
      const fact = byKey(key);
      for (const text of [fact.value.id, fact.value.en]) expect(text, key).toContain(value);
      expect(source(fact.source)!.url, key).toMatch(/^https:\/\/bisnis\./);
    }
  });

  it('carry the stair, escalator and lift counts of decision 87 from the business site', () => {
    for (const [key, id, en] of [
      ['street-concourse', /\b4 tangga\b.*\b4 eskalator\b.*\b2 lift\b/, /\b4 stairs\b.*\b4 escalators\b.*\b2 lifts\b/],
      ['concourse-platform', /\b3 tangga\b.*\b2 eskalator\b.*\b1 lift\b/, /\b3 stairs\b.*\b2 escalators\b.*\b1 lift\b/],
    ] as const) {
      const fact = byKey(key);
      expect(fact.value.id).toMatch(id);
      expect(fact.value.en).toMatch(en);
      expect(source(fact.source)!.url, key).toMatch(/^https:\/\/bisnis\./);
    }
  });

  it('label the figures the business page does not show as assumptions', () => {
    for (const key of ['dimensions', 'concourse-depth', 'platform-depth', 'street-concourse', 'concourse-platform']) {
      expect(byKey(key).note?.id, key).toMatch(/^Asumsi:/);
      expect(byKey(key).note?.en, key).toMatch(/^Assumption:/);
    }
  });

  it('say where the station page differs', () => {
    expect(byKey('dimensions').note!.id).toContain('300 × 33,8 m');
    expect(byKey('dimensions').note!.en).toContain('300 × 33.8 m');
    expect(byKey('street-concourse').note!.id).toContain('8 eskalator');
    expect(byKey('street-concourse').note!.en).toContain('8 escalators');
  });

  it('say that the depths are read as measured to the finished floor', () => {
    for (const key of ['concourse-depth', 'platform-depth']) {
      expect(byKey(key).note!.id, key).toContain('lantai jadi');
      expect(byKey(key).note!.en, key).toContain('finished floor');
    }
  });

  it('exclude defective page content and superseded dimensions', () => {
    for (const { title } of STATION.groups) for (const text of [title.id, title.en]) expect(text).not.toMatch(BANNED);
    for (const f of FACTS) {
      for (const text of [f.value.id, f.value.en, f.label.id, f.label.en]) {
        expect(text, f.key).not.toMatch(BANNED);
        expect(text, f.key).not.toMatch(SUPERSEDED);
      }
      for (const text of [f.note?.id ?? '', f.note?.en ?? '']) expect(text, f.key).not.toMatch(BANNED);
    }
  });

  it.skipIf(!existsSync(SEED))('give the same stair, escalator and lift counts per level as the API reference data', () => {
    const seed = JSON.parse(readFileSync(SEED, 'utf8')) as { type: string; level: string }[];
    for (const [key, level] of [
      ['street-concourse', 'concourse'],
      ['concourse-platform', 'platform'],
    ] as const) {
      const counts = ['stair', 'escalator', 'lift'].map((type) => seed.filter((f) => f.type === type && f.level === level).length);
      const { value } = byKey(key);
      for (const text of [value.id, value.en]) expect(text.match(/\d+/g)!.map(Number), `${key}: ${text}`).toEqual(counts);
    }
  });

  it('write times with a dot in Indonesian and a colon in English', () => {
    for (const f of FACTS) {
      expect(f.value.id, f.key).not.toMatch(/\d:\d/);
      expect(f.value.en, f.key).not.toMatch(/\d\d\.\d\d/);
    }
  });

  it('format the accessed date per language', () => {
    expect(formatAccessed('2026-11-19', 'id')).toBe('19 Nov 2026');
    expect(formatAccessed('2026-11-19', 'en')).toBe('19 Nov 2026');
    expect(formatAccessed('2026-08-05', 'id')).toBe('5 Agu 2026');
    expect(formatAccessed('2026-08-05', 'en')).toBe('5 Aug 2026');
  });
});
