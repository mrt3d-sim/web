import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { facts } from '../src/content/content';
import { formatAccessed, STATION } from '../src/data/station-facts';
import { LANGS, type Lang } from '../src/i18n/lang';
import { pinned_facts } from './content-rules.json' with { type: 'json' };

type Pair<T> = Record<Lang, T>;

const SEED = new URL('../../api/internal/refdata/seed/facilities.json', import.meta.url);
/**
 * What the owner's decisions pin, for each entry of `pinned_facts` in content-rules.json. Changing one of these facts in
 * `cms` needs a new decision and a change of this table in the same step.
 */
const PINNED: Record<string, { value: Pair<RegExp>; note: Pair<string> }> = {
  'street-concourse': {
    value: { id: /\b4 tangga\b.*\b4 eskalator\b.*\b2 lift\b/, en: /\b4 stairs\b.*\b4 escalators\b.*\b2 lifts\b/ },
    note: { id: '8 eskalator', en: '8 escalators' },
  },
  'concourse-platform': {
    value: { id: /\b3 tangga\b.*\b2 eskalator\b.*\b1 lift\b/, en: /\b3 stairs\b.*\b2 escalators\b.*\b1 lift\b/ },
    note: { id: '', en: '' },
  },
  dimensions: { value: { id: /400 m × 20 m/, en: /400 m × 20 m/ }, note: { id: '300 × 33,8 m', en: '300 × 33.8 m' } },
  'concourse-depth': { value: { id: /\b10 m\b/, en: /\b10 m\b/ }, note: { id: 'lantai jadi', en: 'finished floor' } },
  'platform-depth': { value: { id: /\b18 m\b/, en: /\b18 m\b/ }, note: { id: 'lantai jadi', en: 'finished floor' } },
};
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

  it('are pinned here exactly where the shared rules say so', () => {
    expect(pinned_facts.facts.map((f) => f.key).sort()).toEqual(Object.keys(PINNED).sort());
  });

  it.each(pinned_facts.facts)('keep $key of $station as decision $decision pins it', ({ station: id, key, decision }) => {
    const why = `decision ${decision} pins "${key}" of ${id}; to change it, take a new decision and change PINNED in this test in the same step`;
    const station = facts.find((s) => s.station_id === id);
    const fact = station?.groups.flatMap((g) => g.facts).find((f) => f.key === key);
    expect(fact, why).toBeDefined();
    const { value, note } = PINNED[key]!;
    for (const lang of LANGS) {
      expect(fact!.value[lang], why).toMatch(value[lang]);
      // The business page does not show these figures, so the note calls them an assumption.
      expect(fact!.note?.[lang] ?? '', why).toMatch({ id: /^Asumsi:/, en: /^Assumption:/ }[lang]);
      expect(fact!.note![lang], why).toContain(note[lang]);
    }
    expect(station!.sources.find((s) => s.key === fact!.source)?.url, why).toMatch(/^https:\/\/bisnis\./);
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

  it('format the accessed date per language', () => {
    expect(formatAccessed('2026-11-19', 'id')).toBe('19 Nov 2026');
    expect(formatAccessed('2026-11-19', 'en')).toBe('19 Nov 2026');
    expect(formatAccessed('2026-08-05', 'id')).toBe('5 Agu 2026');
    expect(formatAccessed('2026-08-05', 'en')).toBe('5 Aug 2026');
  });
});
